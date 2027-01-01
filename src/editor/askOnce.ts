// The questions a fill could not answer, asked in one place instead of all over the page. Pure.
import type { FieldReport } from '../engine/types';
import { askKey, asksForSecret } from '../library/askKey';
import { rowsToRead, type TypedValue } from './typed';

export interface OpenQuestion {
  id: string;
  field: FieldReport;
  label: string;
  takes: 'line' | 'long' | 'day' | 'month' | 'list';
  options: readonly string[];
  /** Which of the boxes of this name it is, from 1. Null when the name is on the page once. */
  nth: number | null;
}

const idOf = (f: { frameId?: number; fieldId: string }): string => `${f.frameId ?? 0}:${f.fieldId}`;

/** What the fill had nothing for. A box with a suggestion or a warning of its own is dealt with in the list below. */
export const rowsToAsk = (fields: readonly FieldReport[]): FieldReport[] =>
  rowsToRead(fields).filter((f) => (f.outcome === 'no_data' || f.outcome === 'unmatched') && !f.note && !asksForSecret(f.label));

/**
 * The ones still empty that can be answered here, in the order of the page; `elsewhere` counts those best answered there.
 * Two boxes of one name stay two questions: they may be about two people.
 */
export function openQuestions(fields: readonly FieldReport[], values: readonly TypedValue[]): { questions: OpenQuestion[]; elsewhere: number } {
  const now = new Map(values.map((v) => [idOf(v), v]));
  const named = new Map<string, number>();
  for (const f of fields) named.set(askKey(f.label), (named.get(askKey(f.label)) ?? 0) + 1);
  const seen = new Map<string, number>();
  const nth = new Map<string, number>();
  for (const f of fields) {
    const key = askKey(f.label);
    seen.set(key, (seen.get(key) ?? 0) + 1);
    nth.set(idOf(f), seen.get(key)!);
  }
  const questions: OpenQuestion[] = [];
  let elsewhere = 0;
  for (const field of rowsToAsk(fields)) {
    const id = idOf(field);
    const box = now.get(id);
    // Answered by hand meanwhile, or gone from the page.
    if (!box || box.value) continue;
    const { takes = 'other', options = [] } = box;
    if (takes === 'other' || (takes === 'list' && options.length === 0)) {
      elsewhere += 1;
      continue;
    }
    const label = field.label.replace(/\s+/g, ' ').replace(/^[*＊\s]+|[*＊:：\s]+$/g, '').trim();
    questions.push({ id, field, label: label || field.label, takes, options, nth: (named.get(askKey(field.label)) ?? 0) > 1 ? nth.get(id)! : null });
  }
  return { questions, elsewhere };
}
