// Long answers as the applicant writes them, so that a session that times out or a tab that closes does not take them
// along. Off until they switch it on; on this device only, for a week, and never in the profile, a backup or sync. Pure.
import { z } from 'zod';
import { cutReach } from '../tracker/reachInText';
import { pageKey } from '../tracker/pageKey';
import { askKey } from './askKey';
import { TYPED_DRAFT_MAX, TYPED_DRAFT_MIN } from './draftLimits';
import { siteOf } from './siteAnswers';

export const TYPED_DRAFTS_MAX = 60;
export const TYPED_DRAFT_DAYS = 7;

export const TypedDraftSchema = z.object({
  /** draftSite(): whose form it is, as far as the address tells. */
  site: z.string().min(1).max(4200),
  /** Of the frame it was written in: it goes back to no other. */
  origin: z.string().min(1).max(300),
  label: z.string().min(1).max(300),
  text: z.string().min(1).max(TYPED_DRAFT_MAX),
  /** A phone number or an address was left out of it, so it is no longer word for word what stood in the box. */
  cut: z.literal(true).optional(),
  at: z.number().int().nonnegative(),
});
export type TypedDraft = z.infer<typeof TypedDraftSchema>;

/** One employer's site; one page where an address serves many and does not say whose form it shows. */
export function draftSite(url: string): string | null {
  const site = siteOf(url);
  if (site) return site;
  const page = /^https?:/i.test(url) ? pageKey(url) : null;
  return page ? `page ${page}` : null;
}

const same = (a: Pick<TypedDraft, 'site' | 'origin' | 'label'>, b: Pick<TypedDraft, 'site' | 'origin' | 'label'>) => a.site === b.site && a.origin === b.origin && askKey(a.label) === askKey(b.label);
const fresh = (d: TypedDraft, now: number) => now - d.at < TYPED_DRAFT_DAYS * 86_400_000;

export function readTypedDrafts(raw: unknown, now: number): TypedDraft[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((x) => {
    const one = TypedDraftSchema.safeParse(x);
    return one.success && fresh(one.data, now) ? [one.data] : [];
  });
}

/** The newest text of each box. A box emptied keeps what it held: that is often how an answer gets lost. */
export function withTypedDraft(list: readonly TypedDraft[], one: TypedDraft): TypedDraft[] {
  const { text, gone } = cutReach(one.text);
  const next = TypedDraftSchema.safeParse({ ...one, text, ...(gone.length > 0 ? { cut: true } : {}) });
  if (!next.success || text.trim().length < TYPED_DRAFT_MIN) return [...list];
  return [next.data, ...list.filter((d) => !same(d, next.data) && fresh(d, one.at))].slice(0, TYPED_DRAFTS_MAX);
}

export const draftsOfSite = (list: readonly TypedDraft[], url: string): TypedDraft[] => {
  const site = draftSite(url);
  return site ? list.filter((d) => d.site === site).sort((a, b) => b.at - a.at) : [];
};

export const withoutDrafts = (list: readonly TypedDraft[], gone: readonly TypedDraft[]): TypedDraft[] => list.filter((d) => !gone.some((g) => same(g, d)));
