// Which earlier versions of the resumes are worth keeping. Pure, shared by the extension and the phone app; each keeps
// the list in its own store (historyRepo.ts, mobile/app/src/store/historyStore.ts).
import { z } from 'zod';
import { ResumeSchema, type Profile, type Resume } from '../schema';

/** Edits closer together than this belong to one round, which keeps only what was there before it. */
const ROUND_MS = 10 * 60 * 1000;
/** A change to this many parts at once (an import, a sync) is kept whatever the clock says. */
const BIG_CHANGE = 4;
const PER_RESUME = 20;
const DELETED = 10;

const VersionSchema = z.object({
  id: z.string().min(1).max(64),
  resumeId: z.string().min(1),
  /** When the resume was last saved with this content. */
  at: z.number().nonnegative(),
  /** When this version was put aside. */
  kept: z.number().nonnegative(),
  /** The resume was deleted; this is its last content. */
  deleted: z.boolean().optional(),
  resume: ResumeSchema,
});
export type ResumeVersion = z.infer<typeof VersionSchema>;

const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);

export function parseVersions(raw: unknown): ResumeVersion[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((v) => {
    const parsed = VersionSchema.safeParse(v);
    return parsed.success ? [parsed.data] : [];
  });
}

const same = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

function changedParts(a: Resume, b: Resume): number {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof Resume>;
  keys.delete('updatedAt');
  let n = 0;
  for (const key of keys) if (!same(a[key], b[key])) n++;
  return n;
}

const hasContent = (r: Resume): boolean =>
  r.education.length + r.work.length + r.projects.length + r.skills.length > 0 || Boolean(r.basics.familyName || r.basics.givenName || r.selfIntroduction || r.variantOf);

/** Which versions to keep once `next` replaces `previous`; the same list when nothing is worth keeping. */
export function versionsAfter(versions: readonly ResumeVersion[], previous: Profile, next: Profile, now: number): readonly ResumeVersion[] {
  const after = new Map(next.resumes.map((r) => [r.id, r]));
  const added: ResumeVersion[] = [];
  for (const old of previous.resumes) {
    const current = after.get(old.id);
    if (!current) {
      if (hasContent(old)) added.push({ id: newId(), resumeId: old.id, at: now, kept: now, deleted: true, resume: old });
      continue;
    }
    const parts = changedParts(old, current);
    if (parts === 0 || !hasContent(old)) continue;
    const last = versions.find((v) => v.resumeId === old.id && !v.deleted);
    if (last && same({ ...last.resume, updatedAt: 0 }, { ...old, updatedAt: 0 })) continue;
    // Still the same round of edits: what was there before it is already kept.
    if (last && parts < BIG_CHANGE && now - last.kept < ROUND_MS) continue;
    added.push({ id: newId(), resumeId: old.id, at: old.updatedAt, kept: now, resume: old });
  }
  // A resume that is back is no longer a deleted one.
  const kept = versions.filter((v) => !(v.deleted && after.has(v.resumeId)));
  if (added.length === 0) return kept.length === versions.length ? versions : kept;
  const seen = new Map<string, number>();
  return [...added, ...kept]
    .sort((a, b) => b.at - a.at)
    .filter((v) => {
      const key = v.deleted ? 'deleted' : v.resumeId;
      const n = (seen.get(key) ?? 0) + 1;
      seen.set(key, n);
      return n <= (v.deleted ? DELETED : PER_RESUME);
    });
}
