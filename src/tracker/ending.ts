// How an application ended: how far it got, why, and what the applicant would do differently. The stage is read from
// the record where it can be; the reasons and the note are the applicant's own. Pure.
import type { ApplicationRecord, Ending, EndingReason, EndingStage } from './schema';
import { ENDING_STAGES } from './schema';

/** The reasons that fit an application the applicant ended, and those that fit one the employer did. */
export const REASONS_THEIRS = ['experience', 'skills', 'test', 'interview', 'degree', 'rights', 'pay', 'filled', 'noReply', 'other'] as const satisfies readonly EndingReason[];
export const REASONS_MINE = ['betterOffer', 'pay', 'place', 'work', 'process', 'noReply', 'other'] as const satisfies readonly EndingReason[];

export const hasEnded = (r: Pick<ApplicationRecord, 'status' | 'outcome'>): boolean => r.status === 'closed' || r.outcome === 'rejected' || r.outcome === 'withdrawn';

/** How far it got, from its dates and the states it was in. Null when it never went in, or nothing says so. */
export function stageOf(r: ApplicationRecord): EndingStage | null {
  if (r.ending?.stage) return r.ending.stage;
  if (r.outcome === 'offer' || r.offer || r.events?.some((e) => e.kind === 'offer')) return 'offer';
  // A round that was called off before it took place is marked neither done nor with a result.
  const held = (kind: 'interview' | 'test'): number => (r.events ?? []).filter((e) => e.kind === kind && (e.done || (e.result !== undefined && e.result !== 'waiting') || !!e.asked?.length)).length;
  const interviews = held('interview');
  if (interviews > 1) return 'later';
  if (interviews === 1 || r.log?.some((l) => l.status === 'interview')) return 'interview';
  if (held('test') > 0) return 'test';
  return r.outcome === 'rejected' || r.log?.some((l) => l.status === 'submitted') ? 'screen' : null;
}

export interface EndingStats {
  /** Applications that ended, by how far they got, in the order of the steps. Offers are not counted. */
  stages: { stage: EndingStage; count: number }[];
  total: number;
  /** The step where most of them ended, once there are enough to say so. */
  most: EndingStage | null;
  reasons: { reason: EndingReason; count: number }[];
  /** What the applicant wrote down to do differently, the latest first. */
  lessons: { id: string; company: string; position: string; text: string; at: number }[];
}

/** Under this many, one step is no pattern. */
const ENOUGH = 5;

export function endingStats(records: readonly ApplicationRecord[]): EndingStats {
  const ended = records.filter((r) => hasEnded(r) && r.outcome !== 'offer');
  const byStage = new Map<EndingStage, number>();
  const byReason = new Map<EndingReason, number>();
  for (const r of ended) {
    const stage = stageOf(r);
    // Withdrawn by the applicant: it did not fail at that step.
    if (stage && r.outcome !== 'withdrawn') byStage.set(stage, (byStage.get(stage) ?? 0) + 1);
    for (const reason of r.ending?.reasons ?? []) byReason.set(reason, (byReason.get(reason) ?? 0) + 1);
  }
  const stages = ENDING_STAGES.flatMap((stage) => (byStage.has(stage) ? [{ stage, count: byStage.get(stage)! }] : []));
  const total = stages.reduce((n, s) => n + s.count, 0);
  const top = [...stages].sort((a, b) => b.count - a.count)[0];
  return {
    stages,
    total,
    most: top && total >= ENOUGH && top.count * 2 > total ? top.stage : null,
    reasons: [...byReason.entries()].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
    lessons: records
      .filter((r) => r.ending?.lesson.trim())
      .map((r) => ({ id: r.id, company: r.company || r.host, position: r.position, text: r.ending!.lesson.trim(), at: r.ending!.updatedAt }))
      .sort((a, b) => b.at - a.at),
  };
}

const wordsOf = (text: string): Set<string> => new Set((text.toLowerCase().match(/[a-z][a-z+#.]{1,}|\p{Script=Han}{2}/gu) ?? []).filter((w) => !/^(?:and|the|of|for|in|实习|校招|社招)$/.test(w)));

/** Lessons from other applications to read before this one's interview: the same company, then a like job, then the latest. */
export function lessonsFor(record: ApplicationRecord, records: readonly ApplicationRecord[], count = 4): EndingStats['lessons'] {
  const own = wordsOf(record.position);
  const nearness = (l: EndingStats['lessons'][number]): number =>
    (l.company !== '' && l.company === (record.company || record.host) ? 10 : 0) + [...wordsOf(l.position)].filter((w) => own.has(w)).length;
  return endingStats(records)
    .lessons.filter((l) => l.id !== record.id)
    .map((l) => ({ l, near: nearness(l) }))
    .sort((a, b) => b.near - a.near || b.l.at - a.l.at)
    .slice(0, count)
    .map(({ l }) => l);
}

/** The note after a change; undefined when nothing is left in it. */
export function withEnding(was: Ending | undefined, change: Partial<Pick<Ending, 'stage' | 'reasons' | 'lesson'>>, now: number): Ending | undefined {
  const { stage, reasons = [], lesson = '' } = { ...was, ...change };
  return stage || reasons.length > 0 || lesson.trim() ? { ...(stage ? { stage } : {}), reasons, lesson, updatedAt: now } : undefined;
}
