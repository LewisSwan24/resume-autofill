// What the applicant answered on one employer's forms to questions the resume has no place for: which office, which
// team, have you met us before. Kept only when they say so, and given again only to the same question, word for word, on
// the same employer's site. Pure.
import { z } from 'zod';
import type { Resume } from '../schema';
import { companyFromAddress, systemOf } from '../sites/systems';
import { aboutTheEmployer, askKey, mayRemember } from './askKey';

export const SITE_ANSWERS_MAX = 400;
export const SITE_ANSWER_MAX = 1000;

export const SiteAnswerSchema = z.object({
  /** siteOf(): the host, and the company where one host serves many. */
  site: z.string().min(1).max(320),
  question: z.string().min(1).max(120),
  answer: z.string().min(1).max(SITE_ANSWER_MAX),
  at: z.number().int().nonnegative(),
});
export type SiteAnswer = z.infer<typeof SiteAnswerSchema>;

/** Null when the address is one many employers share and does not say whose form this is. */
export function siteOf(url: string): string | null {
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) return null;
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    if (!systemOf(url)) return host;
    const company = companyFromAddress(url).trim().toLowerCase();
    return company ? `${host} ${company}` : null;
  } catch {
    return null;
  }
}

/** On a site that is not known to serve one employer, a question about "us" could be another employer's. */
export const canRemember = (site: string | null, question: string): site is string => site !== null && mayRemember(question) && (site.includes(' ') || !aboutTheEmployer(question));

const same = (a: Pick<SiteAnswer, 'site' | 'question'>, b: Pick<SiteAnswer, 'site' | 'question'>): boolean => a.site === b.site && askKey(a.question) === askKey(b.question);

export function withSiteAnswer(list: readonly SiteAnswer[] | undefined, input: Omit<SiteAnswer, 'at'>, now: number): SiteAnswer[] {
  const next = SiteAnswerSchema.safeParse({ ...input, at: now });
  if (!next.success) return [...(list ?? [])];
  return [next.data, ...(list ?? []).filter((a) => !same(a, next.data))].slice(0, SITE_ANSWERS_MAX);
}

export const dropSiteAnswer = (list: readonly SiteAnswer[] | undefined, one: SiteAnswer): SiteAnswer[] => (list ?? []).filter((a) => !same(a, one));

/** The resume as this page's form may see it: its free questions are the ones answered on this employer's site before. */
export function withPageAnswers(resume: Resume, list: readonly SiteAnswer[] | undefined, url: string): Resume {
  const site = siteOf(url);
  const customAnswers = site ? (list ?? []).filter((a) => a.site === site).map(({ question, answer }) => ({ question, answer })) : [];
  return { ...resume, customAnswers };
}

/** Two devices' lists: the later answer to each question. */
export function mergeSiteAnswers(mine: readonly SiteAnswer[] | undefined, theirs: readonly SiteAnswer[] | undefined): SiteAnswer[] {
  const out = new Map<string, SiteAnswer>();
  for (const a of [...(mine ?? []), ...(theirs ?? [])]) {
    const key = `${a.site}\n${askKey(a.question)}`;
    const before = out.get(key);
    if (!before || a.at > before.at) out.set(key, a);
  }
  return [...out.values()].sort((a, b) => b.at - a.at).slice(0, SITE_ANSWERS_MAX);
}
