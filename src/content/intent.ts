// Intent builder for `frame:apply`: a manual correction from the side panel.
import { normalizeLabel } from '../dictionary';
import type { FillIntent, OptionMatcher } from '../drivers/types';
import type { Control } from '../engine/types';

/**
 * Matcher that picks the (enabled) option whose normalized label equals the normalized wanted label.
 * Exactly one → matched; several → ambiguous (never pick); none → none.
 */
export function exactLabelMatcher(optionLabel: string): OptionMatcher {
  const wanted = normalizeLabel(optionLabel);
  return (options) => {
    if (!wanted) return { status: 'none' };
    const hits: number[] = [];
    options.forEach((o, i) => {
      if (!o.disabled && normalizeLabel(o.label) === wanted) hits.push(i);
    });
    if (hits.length === 1) return { status: 'matched', index: hits[0]!, confidence: 1 };
    if (hits.length > 1) return { status: 'ambiguous', candidates: hits };
    return { status: 'none' };
  };
}

/** An answer typed for a box outside the page: one of its list, a day for a date box, or plain text. */
export function intentForBox(control: Pick<Control, 'kind' | 'options' | 'dateRange'>, text: string): FillIntent {
  if (control.kind === 'date' && !control.dateRange) {
    const [, year, month, day] = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(text.trim()) ?? [];
    if (year) return { kind: 'date', display: text.trim(), year: Number(year), month: Number(month), ...(day ? { day: Number(day) } : {}) };
  }
  if ((control.kind === 'select' || control.kind === 'radio') && control.options?.some((o) => normalizeLabel(o.label) === normalizeLabel(text))) return buildApplyIntent({ optionLabel: text })!;
  return { kind: 'text', text };
}

/**
 * `optionLabel` → choice intent (exact normalized label); otherwise `text` → text intent.
 * `null` when neither is given. The side panel sends exactly one of them.
 */
export function buildApplyIntent(input: { text?: string; optionLabel?: string }): FillIntent | null {
  if (typeof input.optionLabel === 'string') {
    return {
      kind: 'choice',
      display: input.optionLabel,
      query: input.optionLabel,
      match: exactLabelMatcher(input.optionLabel),
    };
  }
  if (typeof input.text === 'string') return { kind: 'text', text: input.text };
  return null;
}
