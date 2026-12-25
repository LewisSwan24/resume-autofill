// "Tell us about yourself", said aloud in half a minute, one or two: who, where from, what was done, put together from the
// resume. Every sentence can be left out, and none says more than the resume does. Pure.
import { langOf } from '../answers/draft';
import { enumLabel } from '../editor/enumLabels';
import { bestEvidence, evidenceIn, evidenceText } from '../letters/evidence';
import type { Resume } from '../schema';
import { monthsWorked } from '../tailor/conditions';
import { resumeFullName } from '../templates/presets';

export const INTRO_LENGTHS = [30, 60, 120] as const;
export type IntroLength = (typeof INTRO_LENGTHS)[number];

export interface IntroPart {
  id: string;
  text: string;
  /** Fits the length asked for. */
  on: boolean;
}

/** About four characters a second in Chinese, a little over two words in English: the pace of someone being listened to. */
export function secondsToSay(text: string): number {
  const han = (text.match(/\p{Script=Han}/gu) ?? []).length;
  const words = (text.replace(/\p{Script=Han}/gu, ' ').match(/[\p{L}\d][\p{L}\d'’.+#%-]*/gu) ?? []).length;
  return Math.round(han / 4 + words / 2.2);
}

const EN_DEGREE: Partial<Record<string, string>> = { bachelor: "a bachelor's degree", master: "a master's degree", phd: 'a PhD', associate: 'an associate degree' };

function studied(resume: Resume, zh: boolean, thisMonth: string): string {
  const latest = [...resume.education].filter((e) => e.school.trim()).sort((a, b) => (b.startDate ?? '').localeCompare(a.startDate ?? ''))[0];
  if (!latest) return '';
  const end = (latest.endDate ?? '').slice(0, 7);
  const there = latest.current || (end !== '' && end >= thisMonth);
  const school = latest.school.trim();
  const major = latest.major.trim();
  if (zh) {
    const degree = latest.degree && ['bachelor', 'master', 'phd', 'associate'].includes(latest.degree) ? enumLabel('degree', latest.degree, 'zh') : '';
    if (there) return `我目前在${school}读${major || (degree ? '' : '书')}${degree}。`;
    return `我毕业于${school}${major ? `${major}${major.endsWith('专业') ? '' : '专业'}` : ''}${degree ? `，学历是${degree}` : ''}。`;
  }
  const degree = (latest.degree && EN_DEGREE[latest.degree]) || '';
  // "Master of Computer Science" under the subject is the degree's own name.
  const named = /^(?:Bachelor|Master|Doctor|Associate|Diploma)\b/i.test(major) ? `a${/^A/i.test(major) ? 'n' : ''} ${major}` : '';
  const what = named ? named : degree ? `${degree}${major ? ` in ${major}` : ''}` : major;
  if (!what) return there ? `I'm studying at ${school}.` : `I studied at ${school}.`;
  return there ? `I'm studying for ${degree || named ? what : `a course in ${what}`} at ${school}.` : degree || named ? `I have ${what} from ${school}.` : `I studied ${what} at ${school}.`;
}

const latestJob = (resume: Resume): Resume['work'][number] | undefined =>
  [...resume.work].filter((w) => w.company.trim() && w.position.trim()).sort((a, b) => Number(b.current) - Number(a.current) || (b.startDate ?? '').localeCompare(a.startDate ?? ''))[0];

function worked(resume: Resume, zh: boolean, today: string): string {
  const latest = latestJob(resume);
  if (!latest) return '';
  const years = Math.floor(monthsWorked(resume, today).jobs / 12);
  const company = latest.company.trim();
  const position = latest.position.trim();
  if (zh) return `${years >= 1 ? `我有 ${years} 年工作经验，` : '我'}${latest.current ? '现在' : '之前'}在${company}担任${position}。`;
  const article = /^[aeiou]/i.test(position) ? 'an' : 'a';
  const role = latest.current ? `I work as ${article} ${position} at ${company}` : `I worked as ${article} ${position} at ${company}`;
  return years >= 1 ? `${role}, and I have ${years} ${years === 1 ? 'year' : 'years'} of experience in all.` : `${role}.`;
}

const listed = (words: readonly string[], zh: boolean): string => (zh ? words.join('、') : words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]!}` : (words[0] ?? ''));

/** `jobText`: the job's title and description, so that what it asks for is told first. */
export function spokenIntro(resume: Resume, jobText: string, length: IntroLength, today: string): IntroPart[] {
  const zh = langOf(resume) === 'zh';
  const name = zh ? resumeFullName(resume) : resume.basics.preferredName.trim() || resume.basics.givenName.trim() || resumeFullName(resume);
  const study = studied(resume, zh, today.slice(0, 7));
  const work = worked(resume, zh, today);
  // Someone with a job starts with it, a student with what they study.
  const working = resume.work.some((w) => w.current && w.kind !== 'internship');
  const background = [
    { id: 'work', text: work },
    { id: 'study', text: study },
  ];
  if (!working) background.reverse();
  // Right after the job is named, what was done there needs no second mention of it.
  const job = latestJob(resume);
  const there = !working && job ? resume.work.indexOf(job) : -1;
  const did = bestEvidence(evidenceIn(resume, jobText), 5)
    .sort((a, b) => Number(b.section === 'work' && b.index === there) - Number(a.section === 'work' && a.index === there))
    .map((e, i) => ({ id: e.id, text: evidenceText([i === 0 && e.section === 'work' && e.index === there ? { ...e, where: '' } : e], zh ? 'zh' : 'en') }));
  const low = jobText.toLowerCase();
  const names = resume.skills.map((s) => s.name.trim()).filter(Boolean);
  const wanted = names.filter((n) => low.includes(n.toLowerCase()));
  const tools = [...wanted, ...names.filter((n) => !wanted.includes(n))].slice(0, wanted.length > 0 ? Math.min(5, Math.max(3, wanted.length)) : 3);
  const parts = [
    { id: 'name', text: name ? (zh ? `您好，我叫${name}。` : `Hi, I'm ${name}.`) : zh ? '您好。' : 'Hi.' },
    ...background,
    ...did,
    { id: 'skills', text: tools.length > 0 ? (zh ? `我会用${/^[A-Za-z]/.test(tools[0]!) ? ' ' : ''}${listed(tools, true)}。` : `I use ${listed(tools, false)}.`) : '' },
    { id: 'close', text: zh ? '以上是我的简单介绍，谢谢。' : "That's a little about me. I'm happy to go into any of it." },
  ].filter((p) => p.text);
  // Who, where from and the end always stay. What was done comes in by how well it fits the job, while there is time.
  const fixed = new Set(['name', 'work', 'study', 'close']);
  let left = length - parts.filter((p) => fixed.has(p.id)).reduce((n, p) => n + secondsToSay(p.text), 0);
  const on = new Set(fixed);
  for (const p of parts.filter((x) => !fixed.has(x.id))) {
    const takes = secondsToSay(p.text);
    // One thing done is told even in half a minute.
    if (takes > left && on.size > fixed.size) continue;
    if (takes > left + 10) continue;
    on.add(p.id);
    left -= takes;
  }
  return parts.map((p) => ({ ...p, on: on.has(p.id) }));
}

export const introText = (parts: readonly IntroPart[], zh: boolean): string => parts.filter((p) => p.on).map((p) => p.text).join(zh ? '' : ' ');
