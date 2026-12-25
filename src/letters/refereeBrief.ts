// What a referee is told before the call: the words of the job that the resume speaks to, and the sentences of the time the
// two of them had together. Their company on the resume's list of referees says which time that was; without it, nothing
// is picked for them. Pure.
import type { Resume } from '../schema';
import { extractJdKeywords } from '../tailor/analyzer';
import { mentions } from '../tailor/keywords';
import { evidenceIn } from './evidence';

export interface RefereeBrief {
  /** The company, school or project both know. */
  where: string;
  lines: string[];
  wanted: string[];
}

const LINES_MAX = 4;
const WANTED_MAX = 6;
const plain = (text: string): string => text.normalize('NFKC').toLowerCase().replace(/[\s.,，。()（）'’-]/g, '');
const alike = (a: string, b: string): boolean => {
  const [x, y] = [plain(a), plain(b)];
  return x.length >= 2 && y.length >= 2 && (x.includes(y) || y.includes(x));
};

export function refereeBrief(resume: Resume, referee: string, jobText: string): RefereeBrief {
  const listed = referee.trim() ? resume.referees.find((r) => alike(r.name, referee)) : undefined;
  const all = evidenceIn(resume, jobText);
  const together = listed?.company.trim() ? all.filter((e) => alike(e.where, listed.company)) : [];
  const said = all.map((e) => e.text).concat(resume.skills.map((s) => s.name)).join('\n');
  return {
    where: listed?.company.trim() ?? '',
    lines: together.slice(0, LINES_MAX).map((e) => e.text),
    wanted: jobText.trim() ? extractJdKeywords(jobText, 24).filter((k) => mentions(said, k)).slice(0, WANTED_MAX) : [],
  };
}
