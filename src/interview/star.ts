// An experience told in four parts: how things stood, what was asked of the applicant, what they did, what came of it.
// The parts start from the resume's own sentences; what the resume does not say stays empty for them to write. Pure.
import { langOf } from '../answers/draft';
import { evidenceIn, type EvidenceSection } from '../letters/evidence';
import { topicOf, type Topic } from '../library/topics';
import type { Resume } from '../schema';
import { formatPeriod } from '../templates/renderHtml';

export const STAR_PARTS = ['situation', 'task', 'action', 'result'] as const;
export type StarPart = (typeof STAR_PARTS)[number];
export type Star = Record<StarPart, string>;
export const EMPTY_STAR: Star = { situation: '', task: '', action: '', result: '' };

const TOLD_AS_STORY: ReadonlySet<Topic> = new Set(['achievement', 'failure', 'challenge', 'teamwork', 'conflict', 'leadership', 'pressure', 'innovation', 'learning', 'project']);
const ASKS_FOR_STORY = /一次|一件|一个例子|举例|经历|(?:describe|tell (?:us|me) about|give (?:us |me )?an example of|share) (?:a|an|one) |\ba time (?:when|you)\b|\bexample of\b/i;

/** The question wants something that happened, not an opinion. */
export function wantsStory(question: string): boolean {
  const topic = topicOf(question);
  return ASKS_FOR_STORY.test(question) || (topic !== null && TOLD_AS_STORY.has(topic));
}

export interface StoryEntry {
  id: string;
  title: string;
}

const partsOf = (id: string): { section: EvidenceSection; index: number } | null => {
  const m = /^(work|projects|campus):(\d+)$/.exec(id);
  return m ? { section: m[1] as EvidenceSection, index: Number(m[2]) } : null;
};

/** The experiences there are to tell, in the order of the resume. */
export function storyEntries(resume: Resume): StoryEntry[] {
  const title = (...words: string[]) => words.map((w) => w.trim()).filter(Boolean).join(' · ');
  return [
    ...resume.work.map((w, i) => ({ id: `work:${i}`, title: title(w.company, w.position) })),
    ...resume.projects.map((p, i) => ({ id: `projects:${i}`, title: title(p.name, p.role) })),
    ...resume.campus.map((c, i) => ({ id: `campus:${i}`, title: title(c.organization, c.role) })),
  ].filter((e) => e.title);
}

/** One experience as a start: when and where, what was done, what came of it. The task is never in a resume. */
export function starFrom(resume: Resume, id: string): Star {
  const at = partsOf(id);
  const entry = at ? resume[at.section][at.index] : undefined;
  if (!at || !entry) return EMPTY_STAR;
  const zh = langOf(resume) === 'zh';
  const own = evidenceIn({ ...resume, work: [], projects: [], campus: [], [at.section]: [entry] }, '').sort((a, b) => Number(a.id.split(':')[2]) - Number(b.id.split(':')[2]));
  const { where = '', role = '' } = own[0] ?? {};
  const period = formatPeriod(entry.startDate, entry.endDate, entry.current, zh ? '至今' : 'present');
  const place = at.section === 'projects' ? (zh ? `做${where}项目` : `on ${where}`) : zh ? `在${where}` : `at ${where}`;
  const situation = !where ? '' : zh ? `${period ? `${period}，` : ''}我${place}${role ? `，担任${role}` : ''}。` : `${period ? `${period}: ` : ''}I was ${role ? `${role} ` : ''}${place}.`;
  const join = (list: string[]) => list.map((s) => (/[。！？.!?]$/.test(s) ? s : `${s}${zh ? '。' : '.'}`)).join(zh ? '' : ' ');
  return { situation, task: '', action: join(own.filter((e) => !e.hasResult).map((e) => e.text)), result: join(own.filter((e) => e.hasResult).map((e) => e.text)) };
}

/** The four parts as one answer, a paragraph each. */
export const starText = (star: Star): string => STAR_PARTS.map((p) => star[p].trim()).filter(Boolean).join('\n\n');
