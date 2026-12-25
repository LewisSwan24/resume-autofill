// What went well at work or in a project, written down on the day: the raw material of a resume's points, which nobody
// remembers half a year later. Kept in the profile, so both devices and backups have it. Pure.
import { z } from 'zod';

export const WORK_NOTES_MAX = 1000;
export const WORK_NOTE_TEXT = 600;

export const WorkNoteSchema = z.object({
  id: z.string().min(1).max(64),
  /** The day it happened, YYYY-MM-DD. */
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  text: z.string().min(1).max(WORK_NOTE_TEXT),
  /** The company, project or club it belongs to, in the applicant's words. */
  place: z.string().max(80).default(''),
  /** When it was put into a resume. */
  usedAt: z.number().int().nonnegative().optional(),
  updatedAt: z.number().int().nonnegative(),
});
export type WorkNote = z.infer<typeof WorkNoteSchema>;

const goodDay = (date: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date));

/** The list with one more; as it was when there is nothing to keep. */
export function withNote(list: readonly WorkNote[] | undefined, input: { date: string; text: string; place: string }, id: string, now: number): WorkNote[] {
  const text = input.text.trim().slice(0, WORK_NOTE_TEXT);
  if (!text || !goodDay(input.date)) return [...(list ?? [])];
  return [...(list ?? []), { id, date: input.date, text, place: input.place.trim().slice(0, 80), updatedAt: now }].slice(-WORK_NOTES_MAX);
}

export const changeNote = (list: readonly WorkNote[] | undefined, id: string, change: Partial<Pick<WorkNote, 'text' | 'usedAt'>>, now: number): WorkNote[] =>
  (list ?? []).map((n) => (n.id === id ? { ...n, ...change, text: (change.text ?? n.text).trim().slice(0, WORK_NOTE_TEXT) || n.text, updatedAt: now } : n));

export const dropNote = (list: readonly WorkNote[] | undefined, id: string): WorkNote[] => (list ?? []).filter((n) => n.id !== id);

/** Lower case, without spaces and what a company's name ends in, so that 蓝鲸科技 is 蓝鲸科技有限公司. */
const plain = (name: string): string =>
  name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/(?:股份)?有限(?:责任)?公司$|\b(?:pty|ltd|inc|llc|co|corp|limited)\b\.?/g, '')
    .replace(/[\s\p{P}]+/gu, '');

export function samePlace(a: string, b: string): boolean {
  const [x, y] = [plain(a), plain(b)];
  return x !== '' && y !== '' && (x === y || (Math.min(x.length, y.length) >= 3 && (x.includes(y) || y.includes(x))));
}

/** The latest day first; the notes of one place, or all of them. */
export const notesOf = (list: readonly WorkNote[] | undefined, place: string | null): WorkNote[] =>
  [...(list ?? [])].filter((n) => place === null || samePlace(n.place, place)).sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt);

/** Every place that has notes, the latest first. */
export function placesOf(list: readonly WorkNote[] | undefined): string[] {
  const out: string[] = [];
  for (const n of notesOf(list, null)) if (n.place && !out.some((p) => samePlace(p, n.place))) out.push(n.place);
  return out;
}

/** A description with this as its last point. Written like the points that are there: with their mark, or a line each. */
export function withPoint(description: string, text: string): string {
  const own = description.trimEnd();
  const last = own.split('\n').filter((l) => l.trim()).pop() ?? '';
  const mark = /^\s*(?:[•·●▪■◦*–—-])\s*/.exec(last)?.[0] ?? '';
  const numbered = /^\s*(\d{1,2})(\s*[.、)）]\s*)/.exec(last);
  const point = text.trim().replace(/\s*\n+\s*/g, ' ');
  return own ? `${own}\n${numbered ? `${Number(numbered[1]) + 1}${numbered[2]}` : mark}${point}` : point;
}

/** The notes as lines to paste into a report, the first day on top. */
export const notesText = (notes: readonly WorkNote[]): string =>
  [...notes]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((n) => `${n.date}  ${n.text}`)
    .join('\n');

/** Two devices' lists: each note once, the later change of it. */
export function mergeNotes(mine: readonly WorkNote[] | undefined, theirs: readonly WorkNote[] | undefined): WorkNote[] {
  const out = new Map((mine ?? []).map((n) => [n.id, n]));
  for (const n of theirs ?? []) {
    const own = out.get(n.id);
    if (!own || n.updatedAt > own.updatedAt) out.set(n.id, n);
  }
  return [...out.values()].sort((a, b) => a.date.localeCompare(b.date) || a.updatedAt - b.updatedAt).slice(-WORK_NOTES_MAX);
}

/** The parts of a resume that notes go into, and what an entry there is called. */
const NAME_OF = { work: 'company', projects: 'name', campus: 'organization' } as const;
export type NotedModule = keyof typeof NAME_OF;
export const takesNotes = (module: string): module is NotedModule => module in NAME_OF;
export const entryNames = (entries: readonly object[], module: NotedModule): string[] => entries.map((e) => String((e as Record<string, unknown>)[NAME_OF[module]] ?? '').trim());
