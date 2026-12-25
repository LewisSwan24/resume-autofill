// Reads the form as it stands for the check before sending. It changes nothing on the page and is run only when the
// applicant asks for it.
import type { CheckedBox } from '../answers/pageCheck';
import { isNeverFill } from '../dictionary/fields';
import { isPlaceholderOption } from '../dictionary/options';
import { registerAllDrivers } from '../drivers';
import { getDriver } from '../drivers/registry';
import { FILL_THRESHOLD } from '../engine/classify';
import { baseReport } from '../engine/plan';
import { groupInputs } from '../engine/discover';
import { scanDocument } from '../engine/scan';
import type { Control } from '../engine/types';
import { isVisible } from '../engine/visibility';
import { focusField } from '../fill/highlight';
import { isSensitiveFieldKey } from '../schema/sensitive';

const BOXES_MAX = 300;
const LONG = 40;
const COMPARED: ReadonlySet<string> = new Set(['contact.email', 'contact.phone', 'contact.phoneFull']);

export interface PageChecker {
  check(): CheckedBox[];
  focus(id: string): boolean;
}

function valueOf(control: Control): string {
  if (control.kind === 'file') {
    const input = control.el.matches('input[type=file]') ? control.el : control.el.querySelector('input[type=file]');
    return (input as HTMLInputElement | null)?.files?.length ? 'file' : '';
  }
  const value = getDriver(control)?.read(control)?.trim() ?? '';
  // A ticked box whose own label is empty reads as nothing.
  if (!value && (control.kind === 'checkbox' || control.kind === 'radio')) return groupInputs(control).some((i) => i.checked) ? 'on' : '';
  if (control.kind === 'select' && isPlaceholderOption({ label: value, value })) return '';
  return value;
}

/** What the browser, or the page beside the box, says is wrong with what it holds. */
function refusal(el: HTMLElement): string | null {
  const native = el as HTMLInputElement;
  const v = native.validity as ValidityState | undefined;
  if (v && !v.valid && !v.valueMissing) return (native.validationMessage ?? '').slice(0, 200);
  const marked = el.getAttribute('aria-invalid') === 'true' ? el : el.querySelector('[aria-invalid="true"]');
  if (!marked) return null;
  const ids = `${marked.getAttribute('aria-errormessage') ?? ''} ${marked.getAttribute('aria-describedby') ?? ''}`.split(/\s+/).filter(Boolean);
  const root = marked.getRootNode() as Document | ShadowRoot;
  const words = ids.map((id) => root.getElementById(id)?.textContent?.replace(/\s+/g, ' ').trim() ?? '').find(Boolean);
  return (words ?? '').slice(0, 200);
}

export function createPageChecker(doc: Document, idFor: (el: HTMLElement) => string): PageChecker {
  let seen = new Map<string, HTMLElement>();
  return {
    check() {
      registerAllDrivers();
      const { contexts, classifications } = scanDocument(doc, idFor);
      seen = new Map();
      return contexts.slice(0, BOXES_MAX).flatMap((ctx, i): CheckedBox[] => {
        const { control } = ctx;
        const { el } = control;
        const cls = classifications[i]!;
        // An upload's own input is hidden behind its button more often than not.
        if (!el.isConnected || (control.kind !== 'file' && !isVisible(el)) || (el as HTMLInputElement).disabled) return [];
        let value: string;
        try {
          value = valueOf(control);
        } catch {
          return [];
        }
        const label = baseReport(ctx, cls, 'zh-CN').label;
        const box = { id: control.id, label: ctx.evidence.length > 0 ? label : '' };
        const found = (more: Omit<CheckedBox, 'id' | 'label'>): CheckedBox[] => {
          seen.set(control.id, el);
          return [{ ...box, ...more }];
        };
        if (!value) return ctx.required ? found({ state: 'empty' }) : [];
        const said = refusal(el);
        const state = said !== null ? 'refused' : 'ok';
        const secret = control.inputType === 'password' || control.kind === 'file' || isNeverFill(label) || isSensitiveFieldKey(cls.fieldKey);
        const compared = cls.fieldKey !== null && COMPARED.has(cls.fieldKey) && cls.confidence >= FILL_THRESHOLD - 1e-9 && cls.section !== 'family';
        const long = (control.kind === 'textarea' || control.kind === 'richtext') && value.length >= LONG;
        if (state === 'ok' && (secret || (!compared && !long))) return [];
        return found({
          state,
          ...(said ? { said } : {}),
          ...(!secret && (compared || long) ? { value: value.slice(0, 8000) } : {}),
          ...(compared && !secret && cls.fieldKey ? { fieldKey: cls.fieldKey } : {}),
          ...(long && !secret ? { long: true } : {}),
        });
      });
    },
    focus(id) {
      const el = seen.get(id);
      if (!el?.isConnected) return false;
      focusField(el);
      const target = el.matches('input, textarea, select, [contenteditable]') ? el : el.querySelector<HTMLElement>('input, textarea, select, button, [tabindex]');
      target?.focus({ preventScroll: true });
      return true;
    },
  };
}
