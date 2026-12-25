// The sentences of a resume that speak to a job: each one as the applicant wrote it, with the job's words it uses.
// Nothing is reworded or added, so what a letter or an interview sheet says is what the resume says.
import type { TemplateLang } from '../answers/templates';
import type { Resume } from '../schema';
import { extractJdKeywords } from '../tailor/analyzer';
import { mentions } from '../tailor/keywords';

export type EvidenceSection = 'work' | 'projects' | 'campus';

export interface Evidence {
  id: string;
  section: EvidenceSection;
  index: number;
  /** The company, project or club, and the applicant's part in it. */
  where: string;
  role: string;
  text: string;
  /** The job's words this sentence uses. */
  uses: string[];
  /** It states a figure or an outcome. */
  hasResult: boolean;
  score: number;
}

const RESULT =
  /\d+(?:\.\d+)?\s*(?:[%％倍万千百]|人|名|次|家|份|个|x\b|k\b|users?|people|hours?|days?|customers?|downloads?)|提升|提高|增长|缩短|降低|减少|节省|获得|获奖|上线|发布|达成|\b(?:increas|improv|reduc|sav|grew|won|award|achiev|launch|deliver|shipp)/i;

/** The lines and sentences of a description, without their bullets. */
export function sentencesOf(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-•·*●▪◦]|\d{1,2}[.)、）])\s*/, '').trim())
    .flatMap((line) => line.match(/[^。！？!?；;]+(?:[。！？!?；;]+|$)/g) ?? [])
    .flatMap((part) => part.split(/(?<=[a-z0-9)%]\.)\s+(?=[A-Z])/))
    .map((s) => s.trim().replace(/[；;]$/, '').trim())
    .filter((s) => [...s].length >= 4);
}

export function evidenceIn(resume: Resume, jobText: string): Evidence[] {
  const wanted = extractJdKeywords(jobText, 24);
  const out: Evidence[] = [];
  const add = (section: EvidenceSection, index: number, where: string, role: string, description: string) => {
    sentencesOf(description).forEach((text, n) => {
      const uses = wanted.filter((k) => mentions(text, k));
      const hasResult = RESULT.test(text);
      // Recent entries come first in a resume, and the first line of one is usually what it was about.
      const place = Math.max(0, 1 - index * 0.25 - n * 0.1);
      out.push({ id: `${section}:${index}:${n}`, section, index, where: where.trim(), role: role.trim(), text, uses, hasResult, score: uses.length * 2 + (hasResult ? 1 : 0) + place });
    });
  };
  resume.work.forEach((w, i) => add('work', i, w.company, w.position, w.description));
  resume.projects.forEach((p, i) => add('projects', i, p.name, p.role, p.description));
  resume.campus.forEach((c, i) => add('campus', i, c.organization, c.role, c.description));
  return out.sort((a, b) => b.score - a.score);
}

/** The ones to start a letter with: the best few, no more than two from one entry. */
export function bestEvidence(all: readonly Evidence[], count = 3): Evidence[] {
  const picked: Evidence[] = [];
  const perEntry = new Map<string, number>();
  for (const e of all) {
    const entry = `${e.section}:${e.index}`;
    if ((perEntry.get(entry) ?? 0) >= 2) continue;
    // Beyond the first, a sentence has to say something about this job or a result.
    if (picked.length > 0 && e.uses.length === 0 && !e.hasResult) continue;
    perEntry.set(entry, (perEntry.get(entry) ?? 0) + 1);
    picked.push(e);
    if (picked.length === count) break;
  }
  return picked;
}

const ORDER = { work: 0, projects: 1, campus: 2 } as const;
export function inResumeOrder(a: Evidence, b: Evidence): number {
  return ORDER[a.section] - ORDER[b.section] || a.index - b.index || Number(a.id.split(':')[2]) - Number(b.id.split(':')[2]);
}

const PAST_VERB = /^(?:[A-Z][a-z]+ed|Built|Led|Wrote|Ran|Made|Won|Cut|Set|Grew|Taught|Held|Brought|Kept|Took|Gave|Did|Drew|Drove|Sold|Spoke|Found|Oversaw|Rebuilt|Rewrote)\b/;
const lowerFirst = (s: string): string => (/^[A-Z][a-z]/.test(s) ? s[0]!.toLowerCase() + s.slice(1) : s);
/** A resume leaves out who did it; a letter does not. */
const asClause = (s: string): string => (PAST_VERB.test(s) ? `I ${lowerFirst(s)}` : s);
const ended = (s: string, lang: TemplateLang): string => (/[。！？.!?…]$/.test(s) ? s : `${s.replace(/[，,；;：:]$/, '')}${lang === 'zh' ? '。' : '.'}`);

/** One sentence or two for each entry, in the order of the resume. */
export function evidenceText(chosen: readonly Evidence[], lang: TemplateLang): string {
  const byEntry = new Map<string, Evidence[]>();
  for (const e of chosen) byEntry.set(`${e.section}:${e.index}`, [...(byEntry.get(`${e.section}:${e.index}`) ?? []), e]);
  return [...byEntry.values()]
    .map((list) => {
      const { where, role, section } = list[0]!;
      const texts = list.map((e) => e.text.replace(/[。.]$/, ''));
      if (lang === 'zh') {
        const lead = where ? `在${where}${section === 'projects' ? '项目' : ''}${role ? `担任${role}期间` : '期间'}，` : '';
        return ended(`${lead}${texts.join('；')}`, lang);
      }
      const lead = where ? `${role ? `As ${role} ${section === 'projects' ? 'on' : 'at'} ${where}` : `${section === 'projects' ? 'On' : 'At'} ${where}`}, ` : '';
      const [first, ...rest] = texts.map(asClause);
      return [ended(`${lead}${lead ? (first!.startsWith('I ') ? first : lowerFirst(first!)) : first}`, lang), ...rest.map((r) => ended(r, lang))].join(' ');
    })
    .join(lang === 'zh' ? '' : ' ');
}
