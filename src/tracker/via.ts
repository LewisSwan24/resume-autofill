// How the applicant came to one job: where they found it, and who referred them with which code. A form that asks gets
// this record's answer, not the one general answer in the resume. Pure.
import type { Resume } from '../schema';
import { companyFromAddress } from '../sites/systems';
import { recordOfPage } from './related';
import type { ApplicationRecord, Via } from './schema';

export const VIA_SOURCES = ['companySite', 'referral', 'campusTalk', 'jobFair', 'jobBoard', 'linkedin', 'schoolSite', 'friend', 'socialMedia', 'headhunter'] as const;

export const cleanVia = (via: Partial<Via>): Via | undefined => {
  const out = { source: (via.source ?? '').trim().slice(0, 40), code: (via.code ?? '').trim().slice(0, 40), name: (via.name ?? '').trim().slice(0, 40) };
  return out.source || out.code || out.name ? out : undefined;
};

/** The resume with this job's own answers to "How did you hear about us", the referral code and who referred. */
export function withVia(resume: Resume, via: Via | undefined): Resume {
  if (!via) return resume;
  return {
    ...resume,
    ...(via.source ? { jobIntention: { ...resume.jobIntention, howDidYouHear: via.source } } : {}),
    ...(via.code || via.name ? { questions: { ...resume.questions, ...(via.code ? { referralCode: via.code } : {}), ...(via.name ? { referrerName: via.name } : {}) } } : {}),
  };
}

const hostOf = (url: string): string => {
  try {
    return new URL(url).host;
  } catch {
    return '';
  }
};

/** What names one job in an address: its number, or a long made-up id. A year is no such number. */
function idsIn(url: string): Set<string> {
  try {
    const u = new URL(url);
    const parts = [...u.pathname.split('/'), ...[...u.searchParams].map(([, v]) => v), ...u.hash.split(/[/?&=]/)];
    return new Set(parts.map((p) => p.toLowerCase()).filter((p) => /\d{5,}/.test(p) || /^[0-9a-f-]{16,}$/.test(p)));
  } catch {
    return new Set();
  }
}

/**
 * The page's own record, else the one record that is surely meant: a form often has another address than the job. The
 * two addresses share the job's number, or name the same company on a recruiting system. Another employer must never
 * see who referred the applicant elsewhere, so without such proof, or with two that fit, there is none.
 */
export function viaOfPage(records: readonly ApplicationRecord[], url: string): Via | undefined {
  const own = recordOfPage(records, url);
  if (own?.via) return own.via;
  const host = hostOf(url);
  if (!host || own) return undefined;
  const company = companyFromAddress(url);
  const ids = idsIn(url);
  const same = records.filter(
    (r) => r.via && (r.status === 'wish' || r.status === 'filling') && r.host === host && ((company !== '' && companyFromAddress(r.url) === company) || [...idsIn(r.url)].some((id) => ids.has(id))),
  );
  return same.length === 1 ? same[0]!.via : undefined;
}

/** 内推码：AB12CD, "referral code: AB12CD". */
export function referralCodeIn(text: string): string {
  const code = /(?:内推码|推荐码|内推编号|邀请码|referral code|referrer code)\s*(?:是|为|is)?\s*[:：]?\s*[【\[「]?([A-Za-z0-9][A-Za-z0-9_-]{2,30})/i.exec(text.normalize('NFKC'))?.[1] ?? '';
  // "referral code required" names no code.
  return /\d/.test(code) || /^[A-Z]{4,}$/.test(code) ? code : '';
}

export interface SourceStat {
  source: string;
  sent: number;
  interviews: number;
  offers: number;
}

/** Which way in led to interviews. Counted over the applications sent that say where they came from. */
export function bySource(records: readonly ApplicationRecord[]): SourceStat[] {
  const out = new Map<string, SourceStat>();
  for (const r of records) {
    const source = r.via?.source;
    if (!source || r.status === 'wish' || r.status === 'filling') continue;
    const one = out.get(source.toLowerCase()) ?? { source, sent: 0, interviews: 0, offers: 0 };
    one.sent += 1;
    const offer = r.outcome === 'offer';
    if (offer) one.offers += 1;
    if (offer || r.status === 'interview' || (r.log ?? []).some((l) => l.status === 'interview')) one.interviews += 1;
    out.set(source.toLowerCase(), one);
  }
  return [...out.values()].sort((a, b) => b.sent - a.sent || a.source.localeCompare(b.source));
}
