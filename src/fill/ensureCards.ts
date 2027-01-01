// Grow repeated sections (education, internship, ...) until the page has one card per resume entry,
// by clicking the section's "add" button. Never clicks anything that is not an add button.
import { isAddButtonText, isDeleteText, matchSection } from '../dictionary';
import { ADD_BUTTON_SELECTOR, plainAddButtons } from '../engine/addButtons';
import { discover } from '../engine/discover';
import { cleanEvidenceText } from '../engine/evidence';
import { findSection } from '../engine/grouping';
import { planFill } from '../engine/plan';
import { scanDocument } from '../engine/scan';
import type { SectionKey } from '../engine/types';
import { entryCount } from '../engine/values';
import { isVisible } from '../engine/visibility';
import { breathe, waitFor } from '../drivers/wait';
import { simulateClick } from '../drivers/events';
import type { Resume } from '../schema';
import { heldEntries } from './heldEntries';

export interface SectionGrowth {
  section: SectionKey;
  /** Cards on the page at the end. */
  have: number;
  /** Resume entries for the section. */
  need: number;
  /** Cards this run added. */
  added: number;
  /**
   * ok: enough cards. no_button: the page offers no add button for the section (nothing to report).
   * action_failed: an add button was clicked but no card appeared, or the `maxAdds` cap was hit before `need`.
   */
  status: 'ok' | 'no_button' | 'action_failed';
  /** Text of the add button (when one was used). */
  label?: string;
  /** Stopped by the `maxAdds` cap before every entry had a card. */
  capped?: boolean;
}

export interface EnsureCardsOptions {
  idFor?: (el: HTMLElement) => string;
  /** How long to wait for a card to appear after a click. Default 2000. */
  timeoutMs?: number;
  /** Safety cap on clicks per section. Default 12. */
  maxAdds?: number;
  /** Sections something else looks after. */
  skip?: ReadonlySet<SectionKey>;
  /** Called for each card added: the fill is still at work. */
  onProgress?: () => void;
}

const FIELD_SELECTOR = 'input, select, textarea, [contenteditable=""], [contenteditable="true"]';
const ADD_WORDS = /^[\s+＋]*(?:继续添加|再添加|再增加|添加更多|添加|新增|增加|add\s+(?:another|more|new)|add)\s*/i;
const SECTION_FROM_TEXT_MIN = 0.8;

export const REPEATED: ReadonlySet<SectionKey> = new Set<SectionKey>([
  'education', 'work', 'internship', 'projects', 'works', 'papers', 'training', 'campus', 'awards', 'languages', 'certificates', 'skills',
  'family', 'referees',
]);

interface AddButton {
  el: HTMLElement;
  text: string;
  section: SectionKey | null;
  /** True when the button's own text names the section ("添加实习经历"). */
  named: boolean;
}

const buttonText = (el: Element): string =>
  cleanEvidenceText(el instanceof HTMLInputElement ? el.value : (el.textContent ?? ''));

/** `javascript:void(0)`, `javascript:;` and the like: a link that only runs script, never navigates. */
const INERT_JS_HREF = /^javascript:\s*(?:void\s*\(?\s*0?\s*\)?|undefined)?\s*;?\s*$/i;

/** True for `<a href>` that leads somewhere: anything except empty, `#...` and an inert `javascript:` URL. */
function navigates(el: HTMLElement): boolean {
  if (el.tagName !== 'A') return false;
  const href = el.getAttribute('href');
  if (href === null) return false;
  const h = href.trim();
  return !(h === '' || h.startsWith('#') || INERT_JS_HREF.test(h));
}

/** A button that explicitly submits (type=submit / image). An untyped `<button>` is only *implicitly* one. */
const isExplicitSubmit = (el: HTMLElement): boolean => /^(?:submit|image)$/i.test(el.getAttribute('type') ?? '');

function isDisabled(el: HTMLElement): boolean {
  return (
    (el as HTMLButtonElement).disabled === true ||
    el.getAttribute('aria-disabled') === 'true' ||
    /(?:^|\s)(?:is-disabled|ant-btn-disabled|disabled)(?:\s|$)/.test(el.getAttribute('class') ?? '')
  );
}

/** How far above an add button its section's name may sit beside it: NIO's phone form puts it three wrappers up. */
const MAX_TITLE_LEVELS = 4;
const MAX_TITLE_WORDS = 20;

/**
 * The section named right beside an add button: a collapsed section (Feishu's mobile form) is only a title row
 * holding its name and "+ 添加", with no fields under it yet, so no heading rule that wants a group of fields can see
 * it. Siblings of the button and of its first few wrappers are read; one counts only when it holds no control and its
 * few words name a part of a resume.
 */
function titleBeside(el: HTMLElement): SectionKey | null {
  let node: Element | null = el;
  for (let level = 0; node && level < MAX_TITLE_LEVELS; level++, node = node.parentElement) {
    const parent: Element | null = node.parentElement;
    if (!parent) break;
    for (const s of Array.from(parent.children)) {
      if (s === node || s.querySelector(FIELD_SELECTOR) || s.matches(FIELD_SELECTOR)) continue;
      const words = cleanEvidenceText(s.textContent ?? '');
      if (!words || words.length > MAX_TITLE_WORDS || isAddButtonText(words) || isDeleteText(words)) continue;
      const hit = matchSection(words);
      if (hit && hit.confidence >= SECTION_FROM_TEXT_MIN) return hit.section;
    }
  }
  return null;
}

/** Add buttons on the page with the section each one belongs to. */
export function findAddButtons(doc: Document): AddButton[] {
  const out: AddButton[] = [];
  const plain = new Set(plainAddButtons(doc));
  for (const el of [...Array.from(doc.querySelectorAll<HTMLElement>(ADD_BUTTON_SELECTOR)), ...plain]) {
    const text = buttonText(el);
    if (!text || !isAddButtonText(text) || isDeleteText(text)) continue;
    if (!isVisible(el) || isDisabled(el)) continue;
    // Submit buttons and links that navigate away are never add buttons. (A button with no `type` that sits
    // in a form is an implicit submit button, but also the most common shape of a genuine add button:
    // it is kept and `clickAdd` cancels the submit it would trigger.)
    if (isExplicitSubmit(el) || navigates(el)) continue;
    // A button that is merely the label wrapper of an inner button counts once (the inner one).
    if (!plain.has(el) && (el !== el.closest(ADD_BUTTON_SELECTOR) || el.querySelector(ADD_BUTTON_SELECTOR))) continue;
    const rest = text.replace(ADD_WORDS, '');
    const own = rest ? matchSection(rest) : null;
    if (own && own.confidence >= SECTION_FROM_TEXT_MIN) {
      out.push({ el, text, section: own.section, named: true });
      continue;
    }
    const heading = findSection(el);
    const fromHeading = heading ? matchSection(heading.title) : null;
    const section = fromHeading?.section ?? titleBeside(el);
    out.push({ el, text, section, named: false });
  }
  return out;
}

interface SectionState {
  section: SectionKey;
  have: number;
  need: number;
}

/** Cards vs. resume entries per repeated section, including sections that have no card at all yet. */
function sectionStates(doc: Document, resume: Resume, idFor?: (el: HTMLElement) => string): SectionState[] {
  const scan = scanDocument(doc, idFor);
  const demand = planFill(scan.contexts, scan.classifications, resume).cardDemand;
  // A card holding an entry the resume does not have takes none of the resume's.
  const foreign = heldEntries(scan.contexts, scan.classifications, resume).foreign;
  const have = new Map<SectionKey, number>();
  for (const d of demand) have.set(d.section, Math.max(have.get(d.section) ?? 0, d.have - (foreign.get(d.section) ?? 0)));
  for (const b of findAddButtons(doc)) {
    if (b.section && REPEATED.has(b.section) && !have.has(b.section)) have.set(b.section, 0);
  }
  const hasInternship = have.has('internship');
  return [...have].map(([section, n]) => ({ section, have: n, need: entryCount(resume, section, hasInternship) }));
}

/**
 * Click without ever letting a stray form submit through: for the duration of the click a capture-phase
 * `submit` listener on the window cancels the event and keeps every page listener from seeing it.
 */
export function clickAdd(el: HTMLElement): void {
  const target: EventTarget = el.ownerDocument.defaultView ?? el.ownerDocument;
  const block = (e: Event): void => {
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  target.addEventListener('submit', block, true);
  try {
    simulateClick(el);
  } finally {
    // Submit events fire synchronously during the click, so the guard can go right away.
    target.removeEventListener('submit', block, true);
  }
}

function pickButton(buttons: AddButton[], section: SectionKey): AddButton | undefined {
  const named = buttons.filter((b) => b.section === section && b.named);
  const inside = buttons.filter((b) => b.section === section && !b.named);
  // Several candidates: the last one in document order follows the cards.
  return named[named.length - 1] ?? inside[inside.length - 1];
}

/**
 * For every repeated section with fewer cards than resume entries, click its add button until the
 * count is reached or clicking stops helping. Returns one entry per section that needed cards.
 *
 * A read of the page (scan, classify, count cards) takes most of a second on a long form, so it is done at most three
 * times: before, after one click in each section (does its button make a card?), and after the remaining clicks of
 * the sections whose button does. A click that adds no fields at all is seen at once, without a read.
 */
export async function ensureCards(
  doc: Document,
  resume: Resume,
  opts: EnsureCardsOptions = {},
): Promise<SectionGrowth[]> {
  const timeout = opts.timeoutMs ?? 2000;
  const maxAdds = opts.maxAdds ?? 12;
  // Every control the engine sees: a card on a phone can be pickers alone, with no input behind any of them.
  const fieldCount = () => discover(doc).length;
  const read = async () => {
    await breathe();
    return sectionStates(doc, resume, opts.idFor);
  };

  const results: SectionGrowth[] = (await read())
    .filter((s) => s.need > s.have && !opts.skip?.has(s.section))
    .map((s) => ({ section: s.section, have: s.have, need: s.need, added: 0, status: 'ok' as const }));

  /** One click on the section's add button. False when there is none, or nothing grew. */
  const addOne = async (result: SectionGrowth): Promise<boolean> => {
    const button = pickButton(findAddButtons(doc), result.section);
    if (!button) {
      result.status = 'no_button';
      return false;
    }
    result.label = button.text;
    const before = fieldCount();
    clickAdd(button.el);
    const grown = await waitFor(() => fieldCount() > before, { timeout, root: doc });
    if (!grown) {
      result.status = 'action_failed';
      return false;
    }
    result.added += 1;
    opts.onProgress?.();
    return true;
  };
  /** The counts as the page now has them; false when the section is gone from it. */
  const update = (result: SectionGrowth, states: SectionState[]): boolean => {
    const state = states.find((s) => s.section === result.section);
    if (!state) return false;
    result.have = state.have;
    result.need = state.need;
    return true;
  };

  // One click per section: whether its button makes a card at all.
  const tried: { result: SectionGrowth; had: number }[] = [];
  for (const result of results) {
    const had = result.have;
    if (maxAdds > 0 && (await addOne(result))) tried.push({ result, had });
  }
  if (tried.length === 0) return capCheck(results, maxAdds);

  // The rest of the cards of each section whose button made one, without reading the page between clicks.
  const states = await read();
  const more: SectionGrowth[] = [];
  for (const { result, had } of tried) {
    if (!update(result, states)) continue;
    if (result.have <= had) {
      // The click added fields but no recognisable card: stop instead of piling up blocks.
      result.status = 'action_failed';
      continue;
    }
    let expected = result.have;
    while (expected < result.need && result.added < maxAdds && (await addOne(result))) expected += 1;
    if (result.added > 1) more.push(result);
  }
  if (more.length > 0) {
    const last = await read();
    for (const result of more) update(result, last);
  }
  return capCheck(results, maxAdds);
}

/** A section still short of cards after clicks that all worked was stopped by the cap, or its cards stopped coming. */
function capCheck(results: SectionGrowth[], maxAdds: number): SectionGrowth[] {
  for (const result of results) {
    if (result.status !== 'ok' || result.have >= result.need) continue;
    result.status = 'action_failed';
    if (result.added >= maxAdds) result.capped = true;
  }
  return results;
}
