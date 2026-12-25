// Pages worth going back to: a company's openings, a saved search. The applicant says how often; the list says which are
// due. Nothing is opened or checked by itself. Kept in the profile, so both devices and backups have it. Pure.
import { z } from 'zod';

export const WATCH_MAX = 100;
export const WATCH_EVERY = [1, 3, 7, 14, 30] as const;
const DAY = 86_400_000;

const httpUrl = z.string().max(2048).refine((v) => /^https?:\/\/[^\s]+$/i.test(v) && URL.canParse(v));

export const WatchPageSchema = z.object({
  id: z.string().min(1).max(64),
  url: httpUrl,
  name: z.string().max(80).default(''),
  /** Days between two looks. */
  every: z.number().int().min(1).max(90).default(7),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
  /** The last time it was opened from the list. */
  seenAt: z.number().int().nonnegative().optional(),
});
export type WatchPage = z.infer<typeof WatchPageSchema>;

/** `jobs.example.com/list` typed without its https. */
export function asAddress(text: string): string | null {
  const t = text.trim();
  const full = /^https?:\/\//i.test(t) ? t : /^[\w-]+(?:\.[\w-]+)+(?:[/?#:].*)?$/.test(t) ? `https://${t}` : '';
  return full && httpUrl.safeParse(full).success ? full : null;
}

/** An address the profile would refuse must never get into it: every later save would fail. */
export const canWatch = (url: string): boolean => httpUrl.safeParse(url).success;

const plain = (url: string): string => url.replace(/#$/, '').replace(/\/$/, '');
export const watchOf = (list: readonly WatchPage[] | undefined, url: string): WatchPage | undefined => (list ?? []).find((p) => plain(p.url) === plain(url));

/** One more page, or the one there with a new name and rhythm. */
export function withWatch(list: readonly WatchPage[] | undefined, input: { url: string; name: string; every: number }, id: string, now: number): WatchPage[] {
  if (!canWatch(input.url)) return [...(list ?? [])];
  const own = watchOf(list, input.url);
  const name = input.name.trim().slice(0, 80);
  if (own) return (list ?? []).map((p) => (p === own ? { ...p, ...(name ? { name } : {}), every: input.every, updatedAt: now } : p));
  return [...(list ?? []), { id, url: input.url, name, every: input.every, createdAt: now, updatedAt: now }].slice(-WATCH_MAX);
}

export const seenWatch = (list: readonly WatchPage[] | undefined, id: string, now: number): WatchPage[] => (list ?? []).map((p) => (p.id === id ? { ...p, seenAt: now, updatedAt: now } : p));
export const dropWatch = (list: readonly WatchPage[] | undefined, id: string): WatchPage[] => (list ?? []).filter((p) => p.id !== id);

/** Whole days until the next look, by the calendar; 0 or less is due. One never opened is due. */
export function daysLeft(page: WatchPage, now: number): number {
  if (page.seenAt === undefined) return 0;
  const day = (at: number) => {
    const d = new Date(at);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY;
  };
  return day(page.seenAt) + page.every - day(now);
}

/** Due ones first, the longest waiting on top. */
export const inTurn = (list: readonly WatchPage[] | undefined, now: number): WatchPage[] => [...(list ?? [])].sort((a, b) => daysLeft(a, now) - daysLeft(b, now) || a.createdAt - b.createdAt);

/** Two devices' lists: one entry a page, the later change of each, the later look. */
export function mergeWatch(mine: readonly WatchPage[] | undefined, theirs: readonly WatchPage[] | undefined): WatchPage[] {
  const out = [...(mine ?? [])];
  for (const their of theirs ?? []) {
    const at = out.findIndex((p) => plain(p.url) === plain(their.url));
    if (at === -1) {
      out.push(out.some((p) => p.id === their.id) ? { ...their, id: `${their.id.slice(0, 56)}-${out.length}` } : their);
      continue;
    }
    const own = out[at]!;
    const seen = Math.max(own.seenAt ?? -1, their.seenAt ?? -1);
    out[at] = { ...(their.updatedAt > own.updatedAt ? { ...their, id: own.id } : own), ...(seen >= 0 ? { seenAt: seen } : {}) };
  }
  return out.slice(0, WATCH_MAX);
}
