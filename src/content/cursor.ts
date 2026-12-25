// The box the applicant was last in, so that something chosen in the side panel can be put there. A box counts only when
// they went to it themselves, by a click on it or the Tab key: a page or an ad that focuses its own box gets nothing.
import { fireChange, fireInput, setNativeValue } from '../drivers/events';
import { isFarAway, isOutOfSight, isVisible } from '../engine/visibility';
import { inspectDomTarget } from './inspector';

export interface CursorBox {
  label: string;
  /** When it was entered; the newest of a tab's frames is the one meant. */
  at: number;
}

/** What came of putting a text at the cursor. */
export type InsertResult =
  | { status: 'done'; label: string }
  /** The box is in a frame of another site. Nothing was sent. */
  | { status: 'ask'; label: string; origin: string }
  | { status: 'none' };

export interface CursorTracker {
  box(): CursorBox | null;
  /** Put text where the cursor is; false when there is no box, or it takes no such text. */
  insert(text: string): boolean;
  stop(): void;
}

const TEXT_TYPES = new Set(['text', 'search', 'email', 'tel', 'url', 'number', '']);
/** The focus moves at once when Tab is pressed. */
const AFTER_TAB_MS = 150;

type Box = HTMLInputElement | HTMLTextAreaElement | HTMLElement;

function boxOf(target: EventTarget | null | undefined): Box | null {
  const el = target as Element | null;
  if (!el || typeof el.tagName !== 'string') return null;
  if (el.tagName === 'TEXTAREA') return el as HTMLTextAreaElement;
  if (el.tagName === 'INPUT') return TEXT_TYPES.has((el as HTMLInputElement).type) ? (el as HTMLInputElement) : null;
  return (el as HTMLElement).isContentEditable ? (el as HTMLElement) : null;
}

const isInput = (el: Box): el is HTMLInputElement | HTMLTextAreaElement => el.tagName === 'INPUT' || el.tagName === 'TEXTAREA';

function usable(el: Box): boolean {
  if (!el.isConnected) return false;
  if (isInput(el) && (el.disabled || el.readOnly)) return false;
  const rect = el.getBoundingClientRect();
  if (rect.width < 8 || rect.height < 8 || !isVisible(el) || isFarAway(el) || isOutOfSight(el)) return false;
  // A box made see-through, on itself or around it, is not one the applicant can have meant.
  for (let node: Element | null = el; node; node = node.parentElement) {
    if (Number(el.ownerDocument.defaultView?.getComputedStyle(node).opacity ?? 1) < 0.1) return false;
  }
  return true;
}

/** The box a click was on: the one under the pointer, or the one its label is for. */
function clicked(e: Event): Box | null {
  for (const node of e.composedPath()) {
    const el = node as Element;
    if (typeof el.tagName !== 'string') continue;
    const box = boxOf(el);
    if (box) return box;
    if (el.tagName === 'LABEL') return boxOf((el as HTMLLabelElement).control);
  }
  return null;
}

export function trackCursor(doc: Document): CursorTracker {
  let last: { el: Box; at: number } | null = null;
  let tabAt = 0;
  const onHand = (e: Event) => {
    if (!e.isTrusted) return;
    if (e.type === 'keydown') {
      if ((e as KeyboardEvent).key === 'Tab') tabAt = Date.now();
      return;
    }
    const el = clicked(e);
    if (el) last = { el, at: Date.now() };
  };
  // By keyboard: only the box the Tab key itself led to. Any other focus is the page's own doing.
  const onFocus = (e: FocusEvent) => {
    if (!e.isTrusted || Date.now() - tabAt > AFTER_TAB_MS) return;
    tabAt = 0;
    const el = boxOf(e.composedPath()[0]);
    if (el) last = { el, at: Date.now() };
  };
  const events = ['pointerup', 'keydown'] as const;
  for (const type of events) doc.addEventListener(type, onHand, true);
  doc.addEventListener('focusin', onFocus, true);

  return {
    box() {
      if (!last || !usable(last.el)) return null;
      return { label: (inspectDomTarget(last.el)?.label ?? '').slice(0, 80), at: last.at };
    },
    insert(text) {
      if (!last || !usable(last.el) || text === '') return false;
      const { el } = last;
      if (!isInput(el)) {
        el.focus();
        // The one way that keeps an editor's own idea of its text right; it goes where the selection is.
        return doc.execCommand('insertText', false, text);
      }
      const oneLine = el.tagName === 'INPUT' ? text.replace(/\s*\n\s*/g, ' ') : text;
      let [from, to] = [el.value.length, el.value.length];
      try {
        from = el.selectionStart ?? from;
        to = el.selectionEnd ?? to;
      } catch {
        /* email and number boxes have no selection: the end */
      }
      const next = el.value.slice(0, from) + oneLine + el.value.slice(to);
      if (el.maxLength >= 0 && next.length > el.maxLength) return false;
      el.focus();
      setNativeValue(el, next);
      if (el.value !== next) return false;
      fireInput(el, oneLine);
      fireChange(el);
      try {
        el.setSelectionRange(from + oneLine.length, from + oneLine.length);
      } catch {
        /* as above */
      }
      return true;
    },
    stop() {
      for (const type of events) doc.removeEventListener(type, onHand, true);
      doc.removeEventListener('focusin', onFocus, true);
    },
  };
}
