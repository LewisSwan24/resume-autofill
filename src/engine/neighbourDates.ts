// A form with no headings: School, Degree, Discipline, "End date year". The date could be a job's or a project's, and the
// boxes right before it say it is the degree's. Only for an end date, or a start date with an end date after it: alone,
// "Start date" is just as often the first day at work. Pure.
import { getFieldKeyDef } from '../schema';
import type { FieldScores, ScoredCandidate, SectionResult } from './classify';
import type { FieldContext } from './types';

/** Clear enough to fill, below a label that says it outright. */
const FOLLOWS_CONFIDENCE = 0.8;
/** What a tie leaves a box with (AMBIGUOUS_CAP in classify.ts). */
const TIED_AT_MOST = 0.7;
const SAME_SCORE = 0.02;

const leafOf = (key: string): string => key.slice(key.indexOf('.') + 1);
const moduleOf = (key: string): string => key.slice(0, key.indexOf('.'));

/** The date candidates tied at the top of box `i`, one for each part of a resume it could be of. */
function tiedDates(scores: FieldScores | undefined): ScoredCandidate[] {
  const [top, ...rest] = scores?.candidates ?? [];
  if (!top || top.confidence > TIED_AT_MOST || !/^(?:start|end)Date$/.test(leafOf(top.fieldKey))) return [];
  return [top, ...rest.filter((c) => leafOf(c.fieldKey) === leafOf(top.fieldKey) && Math.abs(c.score - top.score) < SAME_SCORE)];
}

export function settleDatesByNeighbours(contexts: FieldContext[], scores: FieldScores[], sections: SectionResult[]): void {
  const unheaded = (i: number): boolean => !contexts[i]!.group && (sections[i]!.section === null || sections[i]!.inferred === true);
  for (let i = 1; i < contexts.length; i += 1) {
    if (scores[i]!.neverFill || !unheaded(i) || !unheaded(i - 1) || contexts[i - 1]!.sectionRoot !== contexts[i]!.sectionRoot) continue;
    const tied = tiedDates(scores[i]);
    const before = scores[i - 1]!.candidates[0];
    if (tied.length < 2 || !before || before.confidence < FOLLOWS_CONFIDENCE) continue;
    const mine = tied.find((c) => moduleOf(c.fieldKey) === moduleOf(before.fieldKey));
    if (!mine) continue;
    if (leafOf(mine.fieldKey) === 'startDate') {
      const leafAt = (k: number): string => leafOf(tiedDates(scores[k])[0]?.fieldKey ?? '.');
      let next = i + 1;
      while (next < contexts.length && leafAt(next) === 'startDate') next += 1;
      if (leafAt(next) !== 'endDate') continue;
    }
    mine.confidence = FOLLOWS_CONFIDENCE;
    scores[i]!.candidates = [mine, ...scores[i]!.candidates.filter((c) => !tied.includes(c))];
    sections[i] = { section: getFieldKeyDef(mine.fieldKey)?.sections[0] ?? null, confidence: FOLLOWS_CONFIDENCE, inferred: true };
  }
}
