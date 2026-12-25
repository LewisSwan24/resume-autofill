// The applicant's own list for one application: papers to get together, people to write to. Pure.
import { shiftDate } from './events';
import { PRACTICE_MAX, TASKS_MAX, type ApplicationRecord, type ApplicationTask, type PracticeMark } from './schema';

export const openTasks = (r: Pick<ApplicationRecord, 'tasks'>): ApplicationTask[] => (r.tasks ?? []).filter((t) => !t.done);

/** Not done first, the ones with a day by their day, then as written. */
export function sortedTasks(tasks: readonly ApplicationTask[] | undefined): ApplicationTask[] {
  return [...(tasks ?? [])].map((t, i) => ({ t, i })).sort((a, b) => Number(a.t.done) - Number(b.t.done) || (a.t.due ?? '9').localeCompare(b.t.due ?? '9') || a.i - b.i).map((x) => x.t);
}

/** Added at the end; the same words not done yet are not added twice. */
export function withTask(tasks: readonly ApplicationTask[] | undefined, text: string, id: string): ApplicationTask[] {
  const clean = text.trim().slice(0, 120);
  const list = [...(tasks ?? [])];
  if (!clean || list.length >= TASKS_MAX || list.some((t) => !t.done && t.text === clean)) return list;
  return [...list, { id, text: clean, done: false }];
}

/** The same with its day; one with these words that is still to do gets the new day. */
export const withDueTask = (tasks: readonly ApplicationTask[] | undefined, text: string, id: string, due: string): ApplicationTask[] =>
  withTask(tasks, text, id).map((t) => (!t.done && t.text === text.trim().slice(0, 120) ? { ...t, due } : t));

export const changeTask = (tasks: readonly ApplicationTask[] | undefined, id: string, change: Partial<Pick<ApplicationTask, 'text' | 'done' | 'due'>>): ApplicationTask[] =>
  (tasks ?? []).map((t) => {
    if (t.id !== id) return t;
    const { due, ...rest } = { ...t, ...change };
    return { ...rest, ...(due ? { due } : {}) };
  });

export const dropTask = (tasks: readonly ApplicationTask[] | undefined, id: string): ApplicationTask[] => (tasks ?? []).filter((t) => t.id !== id);

/** Both devices' lists by id, the newer record's word on each. */
export function mergeTasks(newer: readonly ApplicationTask[] | undefined, older: readonly ApplicationTask[] | undefined): ApplicationTask[] | undefined {
  if (!newer?.length) return older?.length ? [...older] : newer ? [] : undefined;
  const ids = new Set(newer.map((t) => t.id));
  return [...newer, ...(older ?? []).filter((t) => !ids.has(t.id))].slice(0, TASKS_MAX);
}

/** Both devices' practice, the latest go at each question. */
export function mergePractice(a: readonly PracticeMark[] | undefined, b: readonly PracticeMark[] | undefined): PracticeMark[] | undefined {
  if (!a?.length || !b?.length) return a?.length ? [...a] : b?.length ? [...b] : undefined;
  const last = new Map<string, PracticeMark>();
  for (const mark of [...a, ...b].sort((x, y) => x.at - y.at)) {
    last.delete(mark.question);
    last.set(mark.question, mark);
  }
  return [...last.values()].slice(-PRACTICE_MAX);
}

/** Lists that come up again and again, by what they are for; the words are `task.<set>.<n>` in the texts. */
export const TASK_SETS = { test: 4, interview: 5, offer: 5, start: 6 } as const;
export type TaskSet = keyof typeof TASK_SETS;
export const taskSetKeys = (set: TaskSet): string[] => Array.from({ length: TASK_SETS[set] }, (_, i) => `task.${set}.${i + 1}`);

/** A whole list at once, due the day before the next event of its kind when there is one ahead. */
export function withTaskSet(record: Pick<ApplicationRecord, 'tasks' | 'events'>, set: TaskSet, words: readonly string[], today: string, newId: () => string): ApplicationTask[] {
  const next = (record.events ?? []).filter((e) => e.kind === set && !e.done && e.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
  const before = next ? shiftDate(next.date, -1) : null;
  const due = before === null ? undefined : before < today ? today : before;
  let list = [...(record.tasks ?? [])];
  for (const text of words) {
    const id = newId();
    list = withTask(list, text, id).map((t) => (t.id === id && due ? { ...t, due } : t));
  }
  return list;
}
