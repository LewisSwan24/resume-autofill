// The class of a degree: First, 2:1, Distinction. A resume writes it with the honours or beside the grade, a form asks
// for it in a box or from a list, and each writes it its own way.
import type { OptionMatcher } from '../drivers/types';

const CLASSES: readonly [string, RegExp][] = [
  // "Upper second" before "first": 2:1 is called 2.1, 2i and "second class, division one".
  ['2:1', /2\s*[:.]\s*1|\b2\s*i\b(?!i)|upper[- ]second|second(?: class)?(?: honours)?[ ,(]*(?:upper|division (?:1|one|a|i\b))|\b(?:class )?(?:2|ii)a\b/i],
  ['2:2', /2\s*[:.]\s*2|\b2\s*ii\b|lower[- ]second|second(?: class)?(?: honours)?[ ,(]*(?:lower|division (?:2|two|b|ii\b))|\b(?:class )?(?:2|ii)b\b/i],
  ['1', /\bfirst\b|\b1st\b|一等/i],
  ['3', /\bthird\b|\b3rd\b/i],
  ['distinction', /\bdistinction\b/i],
  ['merit', /\bmerit\b/i],
  ['pass', /^\s*(?:ordinary|pass)(?: degree)?\s*$/i],
];

const classIn = (text: string): string | null => CLASSES.find(([, re]) => re.test(text.normalize('NFKC')))?.[0] ?? null;

/** The words of the resume that name the class: one part of "First Class Honours; Dean's list". */
export function degreeClassOf(entry: { honors?: unknown; gpa?: unknown }): { raw: string; field: 'honors' | 'gpa' } | null {
  for (const field of ['honors', 'gpa'] as const) {
    const said = String(entry[field] ?? '').split(/[;；,，、|\n]/).map((p) => p.trim()).filter((p) => p && !/scholar|prize|award|奖/i.test(p) && classIn(p) !== null);
    if (said.length === 1) return { raw: said[0]!, field };
  }
  return null;
}

/** The option that names the same class. "2:1 or above" says more than the resume does and is left for the applicant. */
export function degreeClassMatcher(raw: string): OptionMatcher {
  const own = classIn(raw);
  return (options) => {
    const hits = options.flatMap((o, i) => (!o.disabled && own !== null && classIn(o.label) === own && !/above|below|higher|lower than|以上|以下|\bor\b/i.test(o.label) ? [i] : []));
    return hits.length === 1 ? { status: 'matched', index: hits[0]!, confidence: 0.95 } : hits.length > 1 ? { status: 'ambiguous', candidates: hits } : { status: 'none' };
  };
}
