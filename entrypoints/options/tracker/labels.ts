// Words of the tracker that several of its views share.
import type { Language, MessageKey, t as translate } from '../../../src/i18n';
import type { AgendaKind, ApplicationOutcome, ApplicationRecord, ApplicationStatus, EventResult } from '../../../src/tracker';

export const STATUS_KEY: Record<ApplicationStatus, MessageKey> = {
  wish: 'options.tracker.status.wish',
  filling: 'options.tracker.status.filling',
  submitted: 'options.tracker.status.submitted',
  interview: 'options.tracker.status.interview',
  closed: 'options.tracker.status.closed',
};

export const OUTCOME_KEY: Record<ApplicationOutcome, MessageKey> = {
  pending: 'options.tracker.outcome.pending',
  offer: 'options.tracker.outcome.offer',
  rejected: 'options.tracker.outcome.rejected',
  withdrawn: 'options.tracker.outcome.withdrawn',
};

export const AGENDA_KEY: Record<AgendaKind, MessageKey> = {
  deadline: 'tracker.kind.deadline',
  task: 'tracker.kind.task',
  test: 'tracker.kind.test',
  interview: 'tracker.kind.interview',
  offer: 'tracker.kind.offer',
  other: 'tracker.kind.other',
};

export const RESULT_KEY: Record<EventResult, MessageKey> = {
  waiting: 'tracker.result.waiting',
  passed: 'tracker.result.passed',
  failed: 'tracker.result.failed',
};

export const nameOf = (r: ApplicationRecord): string => r.company || r.host;

/** 今天, 明天, 3 天后, 已过 2 天. */
export function dayWord(t: typeof translate, days: number): string {
  if (days === 0) return t('tracker.day.today');
  if (days === 1) return t('tracker.day.tomorrow');
  return days > 0 ? t('tracker.day.in', { n: days }) : t('tracker.day.ago', { n: -days });
}

/** 11月20日 周五 / Fri 20 Nov, with the year when it is not this one. */
export function formatDay(date: string, language: Language): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const day = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat(language === 'zh' ? 'zh-CN' : 'en-AU', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(y === new Date().getFullYear() ? {} : { year: 'numeric' }),
  }).format(day);
}

/** A place that is a web address opens; any other is words. */
export const isLink = (place: string): boolean => /^https?:\/\/\S+$/i.test(place.trim());

export function saveText(text: string, name: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
