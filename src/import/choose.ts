// A resume lists every skill, and a form that takes them one at a time should not get thirty. All of them are shown on
// the check page, and a few are chosen to start with.
import type { Resume } from '../schema';
import type { Draft, DraftField } from './parse';

export const MAX_CHOSEN_SKILLS = 8;

export const isSkill = (f: DraftField): boolean => /^skills\.\d+\.name$/.test(f.path);
const key = (s: string): string => s.trim().toLowerCase();

/** `open`: the resume this file may update. A short list there is a choice someone made, so it is made again. */
export function withChosenSkills(draft: Draft, open: Resume | null): Draft {
  const all = draft.fields.filter(isSkill);
  if (all.length <= MAX_CHOSEN_SKILLS) return draft;
  const had = new Set(open && open.skills.length <= MAX_CHOSEN_SKILLS ? open.skills.map((s) => key(s.name)) : []);
  let chosen = new Set(all.filter((f) => had.has(key(f.value))));
  if (chosen.size === 0) {
    // Skills on one line of the file are one group: the first of every group, then the second, until there are enough.
    const taken = new Map<number, number>();
    const inTurn = all
      .map((f) => {
        const turn = taken.get(f.line) ?? 0;
        taken.set(f.line, turn + 1);
        return { f, turn };
      })
      .sort((a, b) => a.turn - b.turn);
    chosen = new Set(inTurn.slice(0, MAX_CHOSEN_SKILLS).map((x) => x.f));
  }
  return { ...draft, fields: draft.fields.map((f) => (isSkill(f) && !chosen.has(f) ? { ...f, skip: true } : f)) };
}
