// Which content of a resume an application was filled with: worked out from the day of the fill and the earlier versions
// that are kept anyway. Nothing more is stored for it, and where the content of that day was not kept, it says so. Pure.
import type { Change } from '../editor/compare';
import { isSensitiveFieldKey } from '../schema/sensitive';
import { materializeResume, type Resume } from '../schema';
import type { ResumeVersion } from '../storage/versions';
import type { ApplicationRecord, FillEntry } from './schema';

export type VersionUsed =
  /** The resume has not changed since. */
  | { state: 'same'; at: number; title: string; then: Resume; now: Resume }
  | { state: 'changed'; at: number; title: string; then: Resume; now: Resume }
  /** Deleted since, with that content kept. */
  | { state: 'deleted'; at: number; title: string; then: Resume }
  | { state: 'unknown'; at: number; title: string };

/** The fill that was sent: the last one before it was marked as sent, or the last there is. */
export function fillThatWasSent(record: Pick<ApplicationRecord, 'history' | 'log'>): FillEntry | null {
  const fills = record.history.filter((f) => !f.undone && (f.variantId ?? f.resumeId)).sort((a, b) => b.at - a.at);
  const sent = (record.log ?? []).filter((l) => l.status === 'submitted').map((l) => l.at);
  const first = sent.length > 0 ? Math.min(...sent) : null;
  return (first === null ? undefined : fills.find((f) => f.at <= first)) ?? fills[0] ?? null;
}

/** What one resume held at a moment. Null when that content was not kept. */
function contentAt(id: string, at: number, resumes: readonly Resume[], versions: readonly ResumeVersion[]): Resume | null {
  const current = resumes.find((r) => r.id === id);
  if (current && current.updatedAt <= at) return current;
  return versions.find((v) => v.resumeId === id && v.resume.updatedAt <= at && at < v.kept)?.resume ?? null;
}

/** With what it inherits, each resume of the line as it was at that moment. */
function wholeAt(id: string, at: number, resumes: readonly Resume[], versions: readonly ResumeVersion[]): Resume | null {
  const line: Resume[] = [];
  for (let next: string | undefined = id; next && !line.some((r) => r.id === next); ) {
    const found = contentAt(next, at, resumes, versions);
    if (!found) return null;
    line.push(found);
    next = found.variantOf;
  }
  return line[0] ? materializeResume(line[0], line) : null;
}

export function versionUsed(record: ApplicationRecord, resumes: readonly Resume[], versions: readonly ResumeVersion[]): VersionUsed | null {
  const fill = fillThatWasSent(record);
  const id = fill?.variantId ?? fill?.resumeId;
  if (!fill || !id) return null;
  const { at } = fill;
  const current = resumes.find((r) => r.id === id);
  const then = wholeAt(id, at, resumes, versions);
  const title = fill.variantTitle ?? then?.title ?? current?.title ?? '';
  if (!then) return { state: 'unknown', at, title };
  if (!current) return { state: 'deleted', at, title, then };
  const now = materializeResume(current, resumes);
  const plain = (r: Resume) => JSON.stringify({ ...r, updatedAt: 0 });
  return { state: plain(then) === plain(now) ? 'same' : 'changed', at, title, then, now };
}

/** Without identity numbers and equal-opportunity answers: a record is read over a shoulder. */
export const shownChanges = (changes: readonly Change[]): Change[] =>
  changes.flatMap((c): Change[] => {
    if (c.module === 'diversity') return [];
    if (c.kind === 'field') return isSensitiveFieldKey(`${c.module}.${c.field.key}` as never) ? [] : [c];
    return [c];
  });
