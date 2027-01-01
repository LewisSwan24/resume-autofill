// What to keep of a filled form with the application: every answer as it was saved, except what is never kept.
import { SENT_LABEL_MAX, SENT_ROWS_MAX, SENT_VALUE_MAX, type SentRow } from '../tracker/schema';
import { isKept, isReachable } from '../tracker/sent';
import type { BoxAnswer } from './values';

/** Numbers of papers and accounts. A form file has them under words the dictionary may not know. */
const PAPERS = new RegExp(
  [
    '证件|身份证|护照|通行证|居住证|军官证|士兵证|驾驶证|驾照号|户口(?:簿|本)?号|社保|医保|公积金|银行|开户|卡号|账号|帐号|账户|帐户|工资卡|税号',
    String.raw`\bpassports?\b|\b(?:identity|identification|id|national id|document) (?:card|no|number|document)\b|\bnational id\b|\bh?kid\b|\bnric\b|\blicen[cs]e (?:no|number)\b|\bvisa (?:grant )?(?:no|number)\b`,
    String.raw`\btfn\b|\btax (?:file|id|number)\b|\bssn\b|\bsocial (?:security|insurance)\b|\bnational insurance\b|\bni number\b|\bmedicare\b|\bmedical card\b|\bnhs\b`,
    String.raw`\bbsb\b|\biban\b|\bswift\b|\bbic\b|\bsort code\b|\brouting\b|\bbank\b|\baccount\b|\bcard (?:no|number)\b|\bsuper(?:annuation)?\b`,
  ].join('|'),
  'i',
);
/** Equal-opportunity questions, by the part they stand in or by their own words. */
const EQUAL = /\bequal (?:employment )?opportunit|\bdiversity\b|\bdemographic|\bself[ -]?identif|\bethnic|\brace\b|\bdisabilit|\bveteran\b|\bsexual\b|\bgender identity\b|\bpronouns?\b|\breligio|\baboriginal\b|\bindigenous\b/i;
/** "I.D. No.", "S.S.N.", "Licence-No": the same words with other marks. */
const plainWords = (text: string): string => text.normalize('NFKC').replace(/\b([A-Za-z])\.(?=[A-Za-z]\b)/g, '$1').replace(/[.,:#()/*_-]+/g, ' ').replace(/\s+/g, ' ');

/**
 * Fifteen digits and more, however they are spaced: an identity number or a card, with what may stand after it. Two phone
 * numbers side by side go too; a row too few in a copy is the smaller harm. Two dates are the only exception.
 */
function hasNumber(value: string): boolean {
  const text = value.normalize('NFKC').replace(/[\u2010-\u2015\u00a0]/g, '-').trim();
  if (/^\d{4}-\d{1,2}(?:-\d{1,2})?\s*-+\s*\d{4}-\d{1,2}(?:-\d{1,2})?$/.test(text)) return false;
  return /\d(?:[\s-]*\d){14}/.test(text) || /(?<!\d)\d{3}-\d{2}-\d{4}(?!\d)|\b[A-Z]{2}\d{2}(?: ?[A-Z\d]{4}){3,7}/.test(text);
}

/** With `reach`, kept only when the person ticks it. */
export type FormRow = SentRow;

export function formRows(answers: readonly BoxAnswer[], valueOf: (a: BoxAnswer) => string, rowLabel: (n: number, label: string) => string): FormRow[] {
  const named = answers.map((a) => (a.row ? rowLabel(a.row, a.label) : a.label).trim());
  const times = new Map<string, number>();
  for (const n of named) times.set(n, (times.get(n) ?? 0) + 1);
  return answers
    .flatMap((a, i) => {
      const value = valueOf(a).trim();
      const asked = plainWords(`${a.part ?? ''} ${a.label}`);
      if (!value || !isKept(a.label, a.fieldKey) || PAPERS.test(asked) || EQUAL.test(asked) || hasNumber(value)) return [];
      // 姓名 of a parent and 姓名 of a referee need the heading to tell them apart.
      const label = a.part && times.get(named[i]!)! > 1 ? `${a.part} · ${named[i]}` : named[i]!;
      return [{ label: label.slice(0, SENT_LABEL_MAX), value: value.slice(0, SENT_VALUE_MAX), ...(isReachable(a, value) ? { reach: true as const } : {}) }];
    })
    .slice(0, SENT_ROWS_MAX);
}
