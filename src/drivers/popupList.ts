// Lists and date boxes of the libraries in popupSpecs.ts. Every value is found first and chosen after, so a miss or a
// tie changes nothing on the page, and what the box shows at the end is what decides whether it was filled.
import { isPlaceholderOption } from '../dictionary/options';
import type { Control } from '../engine/types';
import { formatByPattern, readDateHint } from '../engine/dateFormat';
import { isVisible } from '../engine/visibility';
import { clickWithoutSubmit, sameChoice } from './aria';
import { dayMissing, NO_DAY } from './day';
import { isRetired, shutDropdown, visibleOptions, type DropdownOption } from './dropdown';
import { valuesEquivalent } from './equivalence';
import { fireBlur, fireChange, fireInput, focusElement, makeEvent, pressKey, setNativeValue } from './events';
import { failed, matchersOf, pickOptions, squash } from './native/shared';
import { backingSelect, popupDateOf, popupListOf, type PopupListSpec } from './popupSpecs';
import type { DatePart, Driver, DriverContext, FillIntent, FillResult, OptionMatch, OptionMatcher } from './types';
import { scrollVirtualDropdown } from './virtualScroll';
import { waitFor } from './wait';

const OPEN_MS = 1200;
const SEARCH_MS = 1800;
const SETTLE_MS = 900;
const CLOSE_MS = 500;

// ---- reading ---------------------------------------------------------------------------------------------------------

function valuesShown(root: HTMLElement, spec: PopupListSpec): string[] {
  const tags = Array.from(root.querySelectorAll(spec.tags)).map((t) => squash(t.getAttribute('title') || t.textContent).replace(/^[×✕]\s*/, ''));
  if (tags.some(Boolean)) return tags.filter(Boolean);
  if (spec.value) {
    for (const el of Array.from(root.querySelectorAll<HTMLElement>(spec.value))) {
      const copy = el.cloneNode(true) as HTMLElement;
      copy.querySelectorAll('[class*="placeholder"], [class*="clear"]').forEach((n) => n.remove());
      const text = squash(copy.textContent).replace(/^[×✕]\s*/, '');
      if (text && isVisible(el)) return [text];
    }
  }
  if (spec.valueInput) {
    const text = squash(root.querySelector<HTMLInputElement>(spec.valueInput)?.value);
    if (text) return [text];
  }
  return [];
}

function selectedLabels(select: HTMLSelectElement): string[] {
  return Array.from(select.selectedOptions)
    .map((o) => ({ label: squash(o.label || o.textContent), value: o.value }))
    .filter((o) => !isPlaceholderOption(o))
    .map((o) => o.label);
}

export function readPopupList(root: HTMLElement): string | null {
  const spec = popupListOf(root);
  if (!spec) return null;
  const select = backingSelect(root);
  // The <select> is what the form sends, so where there is one it has the last word.
  const labels = select ? selectedLabels(select) : valuesShown(root, spec).filter((label) => !isPlaceholderOption({ label }));
  return labels.length > 0 ? labels.join(', ') : null;
}

// ---- a <select> behind the box -----------------------------------------------------------------------------------------

/**
 * The answer goes into the <select> itself. Select2 and bootstrap-select redraw on its change event, Chosen on one of
 * its own. Null when the answer is not among its options: a list that asks the server has none until something is typed.
 */
async function fillBacking(root: HTMLElement, spec: PopupListSpec, select: HTMLSelectElement, intent: FillIntent, ctx: DriverContext): Promise<FillResult | null> {
  const matchers = matchersOf(intent);
  if (!matchers || matchers.length === 0) return failed(`unsupported intent for a list: ${intent.kind}`);
  if (!select.multiple && matchers.length > 1) return failed('several values for a single-select');
  const options = Array.from(select.options).map((o) => ({ label: squash(o.label || o.textContent), value: o.value, disabled: o.disabled }));
  const picked = pickOptions(matchers, options);
  if ('result' in picked) return picked.result.outcome === 'no_option' ? null : { ...picked.result, observed: readPopupList(root) };

  const want = [...picked.indexes].sort((a, b) => a - b);
  Array.from(select.options).forEach((o, i) => {
    if (select.multiple) o.selected = want.includes(i);
    else if (i === want[0]) o.selected = true;
  });
  select.dispatchEvent(makeEvent(select, ['Event'], 'chosen:updated'));
  select.dispatchEvent(makeEvent(select, ['Event'], 'input'));
  fireChange(select);
  const labels = want.map((i) => options[i]!.label);
  const held = (): boolean => Array.from(select.options).flatMap((o, i) => (o.selected ? [i] : [])).join() === want.join();
  const drawn = (): boolean => {
    const shown = valuesShown(root, spec).join(', ');
    return labels.every((l) => sameChoice(shown, l));
  };
  const ok = await waitFor(() => (held() && drawn()) || null, { timeout: Math.min(ctx.timeoutMs, SETTLE_MS), root: ctx.doc, signal: ctx.signal });
  if (ok) return { ok: true, observed: labels.join(', ') };
  // The form sends the right answer, but someone looking at the box could not tell.
  return held() ? { ok: false, observed: labels.join(', '), outcome: 'needs_review', candidates: labels, detail: 'the box does not show the choice' } : failed('selection did not stick', readPopupList(root));
}

// ---- the panel -------------------------------------------------------------------------------------------------------

class Panel {
  /** Panels that were up already belong to something else. */
  private readonly before: Set<Element>;

  constructor(
    readonly root: HTMLElement,
    readonly spec: PopupListSpec,
    readonly ctx: DriverContext,
  ) {
    this.before = new Set(this.onScreen().filter((p) => !root.contains(p)));
  }

  private onScreen(): HTMLElement[] {
    return Array.from(this.ctx.doc.querySelectorAll<HTMLElement>(this.spec.panel)).filter((p) => !isRetired(p) && isVisible(p) && (p.getClientRects().length === 0 || p.getBoundingClientRect().height > 0));
  }

  find(): HTMLElement | null {
    const own = this.onScreen().filter((p) => this.root.contains(p) || !this.before.has(p));
    const inside = own.find((p) => this.root.contains(p));
    if (inside) return inside;
    const at = this.root.getBoundingClientRect();
    const away = (p: HTMLElement): number => {
      const r = p.getBoundingClientRect();
      return Math.abs(r.left - at.left) + Math.min(Math.abs(r.top - at.bottom), Math.abs(r.bottom - at.top));
    };
    return own.sort((a, b) => away(a) - away(b))[0] ?? null;
  }

  trigger(): HTMLElement {
    return this.root.querySelector<HTMLElement>(this.spec.trigger) ?? this.root;
  }

  private named(o: DropdownOption): DropdownOption {
    const words = this.spec.optionText ? squash(o.el.querySelector(this.spec.optionText)?.textContent) : '';
    return words ? { el: o.el, info: { ...o.info, label: words } } : o;
  }

  options(): DropdownOption[] {
    const panel = this.find();
    return panel ? visibleOptions(panel, this.spec.option).map((o) => this.named(o)).filter((o) => o.info.label) : [];
  }

  /** The box a search is typed into, when there is one that takes typing. */
  search(): HTMLInputElement | null {
    if (!this.spec.search) return null;
    const places = [this.find(), this.root].filter((p): p is HTMLElement => p !== null);
    for (const place of places) {
      const input = Array.from(place.querySelectorAll<HTMLInputElement>(this.spec.search)).find((i) => !i.readOnly && !i.disabled && isVisible(i));
      if (input) return input;
    }
    return null;
  }

  async open(): Promise<boolean> {
    if (this.find()) return true;
    const trigger = this.trigger();
    trigger.scrollIntoView?.({ block: 'center' });
    if (this.ctx.attempt === 1) clickWithoutSubmit(trigger);
    else {
      const input = this.root.querySelector<HTMLElement>('input') ?? trigger;
      focusElement(input);
      pressKey(input, 'ArrowDown');
      if (!(await waitFor(() => this.find(), { timeout: 250, root: this.ctx.doc, signal: this.ctx.signal }))) clickWithoutSubmit(input);
    }
    return (await waitFor(() => this.find(), { timeout: Math.min(this.ctx.timeoutMs, OPEN_MS), root: this.ctx.doc, signal: this.ctx.signal })) !== null;
  }

  type(text: string): void {
    const input = this.search();
    if (!input) return;
    focusElement(input);
    setNativeValue(input, text);
    fireInput(input, text);
    // Select2 and Chosen search on the key coming up, not on the input event alone.
    input.dispatchEvent(makeEvent(input, ['KeyboardEvent'], 'keyup', { key: 'Unidentified' }));
  }

  async scrollFor(match: OptionMatcher): Promise<DropdownOption[]> {
    const panel = this.find();
    if (!panel) return [];
    const found = await scrollVirtualDropdown(panel, match, {
      optionSelector: this.spec.option,
      mapOption: (o) => this.named(o),
      ...(this.spec.scroller ? { scrollContainerSelector: this.spec.scroller } : {}),
      ...(this.ctx.signal ? { signal: this.ctx.signal } : {}),
    });
    return found.options;
  }

  async close(): Promise<void> {
    if (!this.find()) return;
    pressKey(this.search() ?? this.trigger(), 'Escape');
    const gone = await waitFor(() => (this.find() ? null : true), { timeout: 200, root: this.ctx.doc });
    if (!gone) {
      shutDropdown(this.ctx.doc, () => this.find() !== null);
      await waitFor(() => (this.find() ? null : true), { timeout: CLOSE_MS, root: this.ctx.doc });
    }
  }
}

interface Wanted {
  query: string;
  match: OptionMatcher;
}
type Found = { label: string; query: string | null } | { fail: FillResult };

function decide(m: OptionMatch, options: DropdownOption[], query: string | null): Found {
  if (m.status === 'matched') {
    const hit = options[m.index];
    if (hit && !isPlaceholderOption(hit.info)) return { label: hit.info.label, query };
  }
  if (m.status === 'ambiguous') {
    const candidates = [...new Set(m.candidates.map((i) => options[i]?.info.label).filter((l): l is string => !!l))];
    return { fail: { ok: false, observed: null, outcome: 'needs_review', candidates } };
  }
  return { fail: { ok: false, observed: null, outcome: 'no_option', detail: 'no matching option' } };
}

/** Which row answers, found without choosing it: the rows in sight, then a search, then the rest of a long list. */
async function find(p: Panel, w: Wanted): Promise<Found> {
  const look = (options: DropdownOption[]): OptionMatch => w.match(options.map((o) => o.info));
  let options = p.options();
  let m = look(options);
  if (m.status !== 'none') return decide(m, options, null);
  if (p.search() && w.query.trim()) {
    p.type(w.query);
    const hit = await waitFor(
      () => {
        const now = p.options();
        return look(now).status !== 'none' ? now : null;
      },
      { timeout: Math.min(p.ctx.timeoutMs, SEARCH_MS), root: p.ctx.doc, signal: p.ctx.signal },
    );
    options = hit ?? p.options();
    m = look(options);
    if (m.status !== 'none') return decide(m, options, w.query);
    p.type('');
  }
  options = await p.scrollFor(w.match);
  return decide(look(options), options, null);
}

async function choose(p: Panel, pick: { label: string; query: string | null }): Promise<boolean> {
  const row = (): HTMLElement | null => p.options().find((o) => o.info.label === pick.label)?.el ?? null;
  if (!(await p.open())) return false;
  let el = await waitFor(row, { timeout: 250, root: p.ctx.doc, signal: p.ctx.signal });
  if (!el && pick.query !== null) {
    p.type(pick.query);
    el = await waitFor(row, { timeout: SEARCH_MS, root: p.ctx.doc, signal: p.ctx.signal });
  }
  if (!el) {
    await p.scrollFor((options) => {
      const index = options.findIndex((o) => o.label === pick.label);
      return index < 0 ? { status: 'none' } : { status: 'matched', index, confidence: 1 };
    });
    el = row();
  }
  if (!el) return false;
  clickWithoutSubmit(el);
  return true;
}

async function fillFromPanel(control: Control, spec: PopupListSpec, wanted: Wanted[], ctx: DriverContext): Promise<FillResult> {
  const root = control.el;
  const now = valuesShown(root, spec).map((label) => ({ label }));
  const missing = wanted.filter((w) => w.match(now).status !== 'matched');
  if (missing.length === 0) return { ok: true, observed: readPopupList(root) };

  const p = new Panel(root, spec, ctx);
  try {
    if (!(await p.open())) return failed('the list did not open', readPopupList(root));
    const picks: { label: string; query: string | null }[] = [];
    for (const w of missing) {
      if (ctx.signal?.aborted) return failed('aborted', readPopupList(root));
      const found = await find(p, w);
      if ('fail' in found) return { ...found.fail, observed: readPopupList(root) };
      if (!picks.some((x) => x.label === found.label)) picks.push(found);
    }
    for (const pick of picks) {
      if (ctx.signal?.aborted) return failed('aborted', readPopupList(root));
      if (!(await choose(p, pick))) return failed(`option "${pick.label}" not clickable`, readPopupList(root));
      const taken = await waitFor(() => valuesShown(root, spec).some((v) => sameChoice(v, pick.label)) || null, {
        timeout: Math.min(ctx.timeoutMs, SETTLE_MS),
        root: ctx.doc,
        signal: ctx.signal,
      });
      if (!taken) return failed(`selection of "${pick.label}" did not show in the box`, readPopupList(root));
    }
  } finally {
    await p.close();
  }
  const kept = valuesShown(root, spec);
  return kept.length > 0 ? { ok: true, observed: kept.join(', ') } : failed('the choice did not stay', null);
}

async function fillList(control: Control, intent: FillIntent, ctx: DriverContext): Promise<FillResult> {
  const root = control.el;
  const spec = popupListOf(root);
  if (!spec) return failed('not a list of a known library');
  const select = backingSelect(root);
  if (select) {
    const direct = await fillBacking(root, spec, select, intent, ctx);
    if (direct) return direct;
  }
  const wanted: Wanted[] | null = intent.kind === 'choice' ? [{ query: intent.query, match: intent.match }] : intent.kind === 'multi' ? intent.items : null;
  if (!wanted || wanted.length === 0) return failed(`unsupported intent for a list: ${intent.kind}`);
  if (!control.multiple && wanted.length > 1) return failed('several values for a single-select');
  const first = await fillFromPanel(control, spec, wanted, ctx);
  if (first.ok || first.outcome !== 'no_option' || intent.kind !== 'choice') return first;
  // A district the list does not have may be on it as its city; another city wanted is as true as the first.
  for (const next of [...(intent.wider ?? []), ...(intent.fallbacks ?? [])]) {
    if (ctx.signal?.aborted) break;
    const r = await fillFromPanel(control, spec, [next], ctx);
    if (r.ok || r.outcome !== 'no_option') return r;
  }
  return first;
}

// ---- date boxes ------------------------------------------------------------------------------------------------------

const dateInputs = (root: Element): HTMLInputElement[] => {
  const spec = popupDateOf(root);
  return spec ? Array.from(root.querySelectorAll<HTMLInputElement>(spec.input)) : [];
};

const readDate = (root: Element): string | null => {
  const values = dateInputs(root).map((i) => i.value.trim());
  return values.some(Boolean) ? values.join(' ~ ') : null;
};

const PLAIN = { day: 'YYYY-MM-DD', month: 'YYYY-MM', year: 'YYYY' } as const;
/** Tried in turn: the box shows a format it does not know as nothing, or puts back what it had. */
const OTHER_MARKS = [(p: string) => p, (p: string) => p.replace(/-/g, '/'), (p: string) => p.replace('YYYY-', 'YYYY年').replace(/MM(?=-|$)-?/, 'MM月').replace('DD', 'DD日')];

/** How to write the date: as the box says, else in its granularity with each of the usual marks. */
function patternsFor(input: HTMLInputElement, granularity: 'day' | 'month' | 'year'): string[] {
  const hint = readDateHint(input.placeholder);
  const usual = OTHER_MARKS.map((mark) => mark(PLAIN[granularity]));
  return [...new Set(hint && hint.asksDay === (granularity === 'day') ? [hint.pattern, ...usual] : usual)];
}

function sameDate(input: HTMLInputElement, text: string, part: DatePart, granularity: 'day' | 'month' | 'year'): boolean {
  if (valuesEquivalent(text, input.value)) return true;
  if (granularity === 'year') return input.value.trim() === String(part.year);
  const plain = formatByPattern(PLAIN[granularity], part);
  return valuesEquivalent(plain, input.value);
}

async function typeDate(root: HTMLElement, input: HTMLInputElement, part: DatePart, granularity: 'day' | 'month' | 'year', ctx: DriverContext): Promise<boolean> {
  const spec = popupDateOf(root)!;
  const open = (): boolean => Array.from(ctx.doc.querySelectorAll<HTMLElement>(spec.panel)).some((p) => !isRetired(p) && isVisible(p));
  for (const pattern of patternsFor(input, granularity)) {
    if (ctx.signal?.aborted) return false;
    const text = formatByPattern(pattern, part);
    focusElement(input);
    clickWithoutSubmit(input);
    setNativeValue(input, text);
    fireInput(input, text);
    fireChange(input);
    pressKey(input, 'Enter');
    // Left alone the box puts a date it could not read back to what it was: only what stays after leaving counts.
    fireBlur(input);
    await waitFor(() => (open() ? null : true), { timeout: 350, root: ctx.doc, signal: ctx.signal });
    shutDropdown(ctx.doc, open);
    const kept = await waitFor(() => sameDate(input, text, part, granularity) || null, { timeout: 350, root: ctx.doc, signal: ctx.signal });
    if (kept) return true;
  }
  return false;
}

async function fillDate(control: Control, intent: FillIntent, ctx: DriverContext): Promise<FillResult> {
  const root = control.el;
  const granularity = control.dateGranularity ?? 'day';
  const inputs = dateInputs(root);
  const parts: DatePart[] | null = intent.kind === 'date' ? [intent] : intent.kind === 'dateRange' ? [intent.start, intent.end] : null;
  if (!parts || inputs.length === 0) return failed(`unsupported intent for a date box: ${intent.kind}`, readDate(root));
  if (parts.length === 2 && inputs.length === 1) return failed('one box holds both ends of the span', readDate(root));
  if (inputs.some((i) => i.readOnly)) return failed('the date can only be picked from its calendar', readDate(root));
  if (granularity === 'day' && parts.some((p) => p.day === undefined)) {
    return dayMissing(readDate(root), NO_DAY);
  }
  for (const [i, part] of parts.entries()) {
    if (!(await typeDate(root, inputs[i]!, part, granularity, ctx))) return failed('the typed date was not accepted', readDate(root));
  }
  // The second end can push the first one out.
  const all = parts.every((part, i) => sameDate(inputs[i]!, formatByPattern(PLAIN[granularity], part), part, granularity));
  return all ? { ok: true, observed: readDate(root) } : failed('the span did not stay', readDate(root));
}

// ---- drivers ---------------------------------------------------------------------------------------------------------

const guarded = (fill: (c: Control, i: FillIntent, ctx: DriverContext) => Promise<FillResult>, read: (el: HTMLElement) => string | null): Driver['fill'] =>
  async (control, intent, ctx) => {
    try {
      return await fill(control, intent, ctx);
    } catch (error) {
      return failed(error instanceof Error ? error.message : String(error), read(control.el));
    }
  };

export const popupDrivers: Driver[] = [
  {
    id: 'popup-list',
    lib: 'popup',
    kinds: ['select'],
    match: (c) => popupListOf(c.el) !== null,
    fill: guarded(fillList, readPopupList),
    read: (c) => readPopupList(c.el),
  },
  {
    id: 'popup-date',
    lib: 'popup',
    kinds: ['date'],
    match: (c) => popupDateOf(c.el) !== null,
    fill: guarded(fillDate, readDate),
    read: (c) => readDate(c.el),
  },
];
