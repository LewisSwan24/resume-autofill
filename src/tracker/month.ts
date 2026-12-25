// The applications' dates on a month: whole weeks from Monday, each day with what is on it, done or not. Pure.
import type { AgendaKind } from './events';
import { clashesWith } from './events';
import type { ApplicationRecord } from './schema';

export interface MonthItem {
  key: string;
  recordId: string;
  kind: AgendaKind;
  time?: string;
  title: string;
  /** Company, or the site when there is none. */
  name: string;
  /** Over with, or no longer wanted: shown faint. */
  done: boolean;
  /** Overlaps another one that is still ahead. */
  clash: boolean;
}

export interface MonthDay {
  date: string;
  /** In the month asked for, not in the week before or after it. */
  inside: boolean;
  items: MonthItem[];
}

const pad = (n: number): string => String(n).padStart(2, '0');
const iso = (d: Date): string => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

/** '2026-12' and a number of months on from it. */
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return iso(new Date(Date.UTC(y, m - 1 + by, 1))).slice(0, 7);
}

export function itemsByDay(records: readonly ApplicationRecord[]): Map<string, MonthItem[]> {
  const days = new Map<string, MonthItem[]>();
  const add = (date: string, item: MonthItem) => days.set(date, [...(days.get(date) ?? []), item]);
  for (const r of records) {
    const who = { recordId: r.id, name: r.company || r.host };
    const closed = r.status === 'closed';
    if (r.deadline) {
      add(r.deadline.date, { ...who, key: `${r.id}:deadline`, kind: 'deadline', ...(r.deadline.time ? { time: r.deadline.time } : {}), title: '', done: closed || (r.status !== 'wish' && r.status !== 'filling'), clash: false });
    }
    for (const task of r.tasks ?? []) {
      if (task.due) add(task.due, { ...who, key: `${r.id}:t:${task.id}`, kind: 'task', title: task.text, done: task.done || closed, clash: false });
    }
    for (const e of r.events ?? []) {
      const done = e.done || closed;
      add(e.date, { ...who, key: `${r.id}:${e.id}`, kind: e.kind, ...(e.time ? { time: e.time } : {}), title: e.title, done, clash: !done && clashesWith(records, e).length > 0 });
    }
  }
  for (const list of days.values()) list.sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99') || a.name.localeCompare(b.name));
  return days;
}

export function monthOf(records: readonly ApplicationRecord[], month: string): MonthDay[][] {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const first = new Date(Date.UTC(y, m - 1, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const byDay = itemsByDay(records);
  const weeks: MonthDay[][] = [];
  for (let i = 0; i < Math.ceil((lead + length) / 7); i++) {
    weeks.push(
      Array.from({ length: 7 }, (_, d) => {
        const date = iso(new Date(Date.UTC(y, m - 1, 1 - lead + i * 7 + d)));
        return { date, inside: date.startsWith(month), items: byDay.get(date) ?? [] };
      }),
    );
  }
  return weeks;
}

/** 一 二 三 …, Mon Tue Wed …: Monday first. */
export function weekdayNames(language: 'zh' | 'en'): string[] {
  const format = new Intl.DateTimeFormat(language === 'zh' ? 'zh-CN' : 'en-AU', { weekday: language === 'zh' ? 'narrow' : 'short', timeZone: 'UTC' });
  return Array.from({ length: 7 }, (_, d) => format.format(new Date(Date.UTC(2024, 0, 1 + d))));
}

export function monthName(month: string, language: 'zh' | 'en'): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Intl.DateTimeFormat(language === 'zh' ? 'zh-CN' : 'en-AU', { year: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 1)));
}
