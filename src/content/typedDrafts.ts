// Watches the long boxes the applicant types in and says what they hold, a moment after they stop. Only their own typing
// starts it, and only while they have the setting on. Puts a kept answer back when its box is empty and its question is
// on the page once.
import { browser } from 'wxt/browser';
import { fireChange, fireInput, setNativeValue } from '../drivers/events';
import { isVisible } from '../engine/visibility';
import { askKey } from '../library/askKey';
import { TYPED_DRAFT_MAX, TYPED_DRAFT_MIN, mayKeepDraft } from '../library/draftLimits';
import { inspectDomTarget } from './inspector';

const STILL_MS = 1_500;
const ON_KEY = 'typedDraftsOn';

type LongBox = HTMLTextAreaElement | HTMLElement;
const isArea = (el: LongBox): el is HTMLTextAreaElement => el.tagName === 'TEXTAREA';

function longBox(target: EventTarget | null | undefined): LongBox | null {
  const el = target as HTMLElement | null;
  if (!el || typeof el.tagName !== 'string') return null;
  if (el.tagName === 'TEXTAREA') return el;
  if (!el.isContentEditable) return null;
  // The whole editor, not the paragraph the cursor is in.
  let top = el;
  while (top.parentElement?.isContentEditable) top = top.parentElement;
  return top;
}

const textOf = (el: LongBox): string => (isArea(el) ? el.value : (el.innerText ?? el.textContent ?? '')).trim();

function labelOf(el: LongBox): string {
  try {
    const label = (inspectDomTarget(el)?.label ?? '').trim();
    return mayKeepDraft(label) ? label.slice(0, 300) : '';
  } catch {
    return '';
  }
}

function boxes(root: Document | ShadowRoot, out: LongBox[] = []): LongBox[] {
  for (const el of root.querySelectorAll<HTMLElement>('textarea, [contenteditable]')) {
    const box = longBox(el);
    if (box && !out.includes(box)) out.push(box);
  }
  for (const el of root.querySelectorAll('*')) if (el.shadowRoot) boxes(el.shadowRoot, out);
  return out;
}

export interface TypedDraftWatcher {
  /** Labels of the boxes that got their answer back. */
  restore(drafts: readonly { label: string; text: string }[]): string[];
  stop(): void;
}

export function watchTypedDrafts(doc: Document, onDraft: (draft: { label: string; text: string }) => void): TypedDraftWatcher {
  let on = false;
  const waiting = new Map<LongBox, ReturnType<typeof setTimeout>>();
  const sent = new WeakMap<LongBox, string>();
  void browser.storage.local
    .get(ON_KEY)
    .then((stored) => (on = stored[ON_KEY] === true))
    .catch(() => undefined);
  const onSetting = (changes: Record<string, { newValue?: unknown }>, areaName: string) => {
    if (areaName === 'local' && changes[ON_KEY]) on = changes[ON_KEY].newValue === true;
  };
  browser.storage.onChanged.addListener(onSetting);

  const keep = (el: LongBox) => {
    clearTimeout(waiting.get(el));
    waiting.delete(el);
    if (!on) return;
    const text = textOf(el).slice(0, TYPED_DRAFT_MAX);
    if (text.length < TYPED_DRAFT_MIN || sent.get(el) === text) return;
    const label = labelOf(el);
    if (!label) return;
    sent.set(el, text);
    onDraft({ label, text });
  };
  const onInput = (e: Event) => {
    if (!on || !e.isTrusted) return;
    const el = longBox(e.composedPath()[0]);
    if (!el) return;
    clearTimeout(waiting.get(el));
    waiting.set(el, setTimeout(() => keep(el), STILL_MS));
  };
  const flush = () => [...waiting.keys()].forEach(keep);
  doc.addEventListener('input', onInput, true);
  doc.defaultView?.addEventListener('pagehide', flush);

  return {
    restore(drafts) {
      const byKey = new Map<string, LongBox[]>();
      for (const el of boxes(doc)) {
        const key = isVisible(el) ? askKey(labelOf(el)) : '';
        if (key) byKey.set(key, [...(byKey.get(key) ?? []), el]);
      }
      const done: string[] = [];
      for (const { label, text } of drafts) {
        const here = byKey.get(askKey(label)) ?? [];
        const el = here[0];
        if (!el || here.length !== 1 || textOf(el) !== '') continue;
        if (isArea(el)) {
          if (el.disabled || el.readOnly || (el.maxLength >= 0 && text.length > el.maxLength)) continue;
          setNativeValue(el, text);
          fireInput(el, text);
          fireChange(el);
        } else {
          el.focus();
          doc.execCommand('insertText', false, text);
        }
        if (textOf(el) !== '') {
          sent.set(el, textOf(el));
          done.push(label);
        }
      }
      return done;
    },
    stop() {
      waiting.forEach((timer) => clearTimeout(timer));
      waiting.clear();
      browser.storage.onChanged.removeListener(onSetting);
      doc.removeEventListener('input', onInput, true);
      doc.defaultView?.removeEventListener('pagehide', flush);
    },
  };
}
