// A box that asks for the day. It never counts as filled while it shows less than the whole date.
import type { FillResult } from './types';

/** The box is left to the applicant, who is told that the day is what it lacks. */
export const dayMissing = (observed: string | null, detail: string): FillResult => ({ ok: false, observed, outcome: 'needs_review', note: 'day_missing', detail });

export const NO_DAY = 'the box wants a day; the resume holds only the month';
