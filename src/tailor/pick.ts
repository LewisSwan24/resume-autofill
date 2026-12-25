// Which of the applicant's resumes suits a job best: one in the job's language, and then the one that already mentions
// most of what it asks for. Only a suggestion, and only when it is clearly the better one. Pure.
import { materializeResume, type Profile, type Resume } from '../schema';
import { analyzeResumeAgainstJd } from './analyzer';

export interface BetterResume {
  id: string;
  title: string;
  why: 'language' | 'covers';
  hit: number;
  total: number;
}

/** One more word in common is chance. */
const CLEARLY = 2;

/** The language a job is written in; null when it is too short or too mixed to tell. */
export function jobLanguage(text: string): Resume['locale'] | null {
  const han = (text.match(/\p{Script=Han}/gu) ?? []).length;
  const letters = (text.match(/[A-Za-z]/g) ?? []).length;
  if (han + letters < 80) return null;
  // A Chinese job names its tools in English, so it takes a good share of letters to be another language.
  if (han * 6 >= letters) return 'zh-CN';
  return han * 40 <= letters ? 'en-AU' : null;
}

export function betterResume(profile: Pick<Profile, 'resumes'>, current: Resume, job: { text: string; position: string }): BetterResume | null {
  if (profile.resumes.length < 2 || !job.text) return null;
  const language = jobLanguage(job.text);
  const score = (r: Resume) => analyzeResumeAgainstJd(r, job.text, { role: job.position });
  const others = profile.resumes
    .filter((r) => r.id !== current.id && (language === null ? r.locale === current.locale : r.locale === language))
    .map((r) => ({ r, result: score(materializeResume(r, profile.resumes)) }))
    .sort((a, b) => b.result.matchedKeywords.length - a.result.matchedKeywords.length);
  const best = others[0];
  if (!best) return null;
  const made = { id: best.r.id, title: best.r.title, hit: best.result.matchedKeywords.length, total: best.result.totalKeywords };
  if (language !== null && current.locale !== language) return { ...made, why: 'language' };
  return made.hit >= score(current).matchedKeywords.length + CLEARLY ? { ...made, why: 'covers' } : null;
}
