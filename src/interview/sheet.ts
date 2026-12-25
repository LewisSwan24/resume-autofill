// What to have at hand for one interview: the job's words and where the resume covers them, the experiences to tell,
// answers written before, and what was asked in earlier rounds. All of it is the applicant's own or the job page's;
// where something is missing the sheet says so and leaves the space.
import { langOf } from '../answers/draft';
import type { TemplateLang } from '../answers/templates';
import { evidenceIn, type Evidence } from '../letters/evidence';
import { matchAnswers, topicOf, type SavedAnswer, type Topic } from '../library';
import type { Resume } from '../schema';
import { likelyQuestions } from './likely';
import { extractJdKeywords } from '../tailor/analyzer';
import { mentions } from '../tailor/keywords';
import { formatPeriod } from '../templates/renderHtml';
import type { ApplicationEvent, ApplicationRecord } from '../tracker/schema';

export interface AskedBefore {
  question: string;
  note: string;
  company: string;
  date: string;
}

export interface Story {
  id: string;
  title: string;
  period: string;
  /** What it was and what was done, as the resume says it. */
  said: string[];
  /** The sentences that give a result. Empty: an interviewer will ask what came of it. */
  results: string[];
  uses: string[];
}

export interface CommonQuestion {
  topic: Topic | null;
  question: string;
  /** What in the job or the resume brings it up; absent for the ones everybody gets. */
  why?: string;
  answer: SavedAnswer | null;
  /** Written for another company. */
  otherCompany: boolean;
}

export interface InterviewSheet {
  lang: TemplateLang;
  event: ApplicationEvent | null;
  /** The job's words, and the places of the resume that use each. */
  wanted: { word: string; at: string[] }[];
  stories: Story[];
  questions: CommonQuestion[];
  /** What this job and this resume are likely to be asked about. */
  likely: CommonQuestion[];
  rounds: ApplicationEvent[];
  asked: AskedBefore[];
}

const QUESTIONS: readonly [Topic, string, string][] = [
  ['introduction', '请介绍一下你自己。', 'Tell us about yourself.'],
  ['whyUs', '为什么想加入我们公司？', 'Why do you want to work here?'],
  ['whyRole', '为什么选择这个岗位？', 'Why this role?'],
  ['strengths', '你的优势是什么？', 'What are your strengths?'],
  ['weakness', '你的缺点是什么？', 'What is a weakness of yours?'],
  ['challenge', '说一件你克服困难的事。', 'Tell us about a challenge you overcame.'],
  ['teamwork', '说一次团队合作的经历。', 'Tell us about a time you worked in a team.'],
  ['conflict', '和同事意见不一致时你怎么做？', 'How do you handle a disagreement at work?'],
  ['failure', '说一次失败的经历。', 'Tell us about a time something went wrong.'],
  ['careerPlan', '未来几年的职业规划是什么？', 'Where do you see yourself in a few years?'],
];

function storiesOf(resume: Resume, evidence: readonly Evidence[], present: string, count = 4): Story[] {
  const byEntry = new Map<string, Evidence[]>();
  for (const e of evidence) byEntry.set(`${e.section}:${e.index}`, [...(byEntry.get(`${e.section}:${e.index}`) ?? []), e]);
  return [...byEntry.entries()]
    .map(([id, list]) => ({ id, list, uses: [...new Set(list.flatMap((e) => e.uses))], best: Math.max(...list.map((e) => e.score)) }))
    .sort((a, b) => b.uses.length - a.uses.length || b.best - a.best)
    .slice(0, count)
    .map(({ id, list, uses }) => {
      const { section, index } = list[0]!;
      const entry = resume[section][index]!;
      const inOrder = [...list].sort((a, b) => Number(a.id.split(':')[2]) - Number(b.id.split(':')[2]));
      return {
        id,
        title: [list[0]!.where, list[0]!.role].filter(Boolean).join(' · '),
        period: formatPeriod(entry.startDate, entry.endDate, entry.current, present),
        said: inOrder.filter((e) => !e.hasResult).map((e) => e.text),
        results: inOrder.filter((e) => e.hasResult).map((e) => e.text),
        uses,
      };
    });
}

/** Where a word of the job shows in the resume, by the name of the entry or the part. */
function placesOf(resume: Resume, word: string, skills: string, about: string): string[] {
  const at: string[] = [];
  resume.work.forEach((w) => mentions(`${w.position} ${w.description}`, word) && at.push(w.company));
  resume.projects.forEach((p) => mentions(`${p.name} ${p.role} ${p.description}`, word) && at.push(p.name));
  resume.campus.forEach((c) => mentions(`${c.role} ${c.description}`, word) && at.push(c.organization));
  if (resume.skills.some((s) => mentions(s.name, word))) at.push(skills);
  if (mentions(`${resume.selfIntroduction} ${resume.education.map((e) => `${e.major} ${e.courses}`).join(' ')}`, word)) at.push(about);
  return [...new Set(at.map((a) => a.trim()).filter(Boolean))];
}

export interface SheetInput {
  record: ApplicationRecord;
  /** Every application, for questions asked elsewhere. */
  all: readonly ApplicationRecord[];
  resume: Resume;
  library: readonly SavedAnswer[];
  /** Local day, YYYY-MM-DD. */
  today: string;
}

export function interviewSheet({ record, all, resume, library, today }: SheetInput): InterviewSheet {
  const lang = langOf(resume);
  const zh = lang === 'zh';
  const jobText = [record.position, record.job?.text ?? ''].join('\n');
  const events = record.events ?? [];
  const event =
    events
      .filter((e) => !e.done && e.date >= today && (e.kind === 'interview' || e.kind === 'test'))
      .sort((a, b) => `${a.date}${a.time ?? ''}`.localeCompare(`${b.date}${b.time ?? ''}`))[0] ?? null;
  const evidence = evidenceIn(resume, jobText);
  const wanted = extractJdKeywords(jobText, 16).map((word) => ({ word, at: placesOf(resume, word, zh ? '技能' : 'Skills', zh ? '教育背景或简介' : 'Education or summary') }));
  const stories = storiesOf(resume, evidence, zh ? '至今' : 'Present');
  const parts = new Set(['技能', 'Skills', '教育背景或简介', 'Education or summary']);
  return {
    lang,
    event,
    wanted,
    stories,
    questions: QUESTIONS.map(([topic, q, en]) => {
      const question = zh ? q : en;
      const hit = matchAnswers(question, library, { company: record.company, language: lang, limit: 3 }).find((m) => m.why !== 'topic' || topicOf(m.answer.question) === topic);
      return { topic, question, answer: hit?.answer ?? null, otherCompany: hit?.otherCompany ?? false };
    }),
    // A word that stands only in the list of skills was used in no place that could be named.
    likely: likelyQuestions({ resume, zh, today, stories, wanted: wanted.map((w) => ({ word: w.word, at: w.at.filter((a) => !parts.has(a)), known: w.at.length > 0 })) }).map(({ question, why }) => {
      const hit = matchAnswers(question, library, { company: record.company, language: lang, limit: 3 }).find((m) => m.why === 'same');
      return { topic: null, question, why, answer: hit?.answer ?? null, otherCompany: hit?.otherCompany ?? false };
    }),
    rounds: events.filter((e) => e.id !== event?.id && (e.notes || e.asked?.length || e.date < today)).sort((a, b) => b.date.localeCompare(a.date)),
    asked: askedElsewhere(all, record.id),
  };
}

/** What other interviews asked, newest first, each question once. */
export function askedElsewhere(all: readonly ApplicationRecord[], except?: string, limit = 12): AskedBefore[] {
  const seen = new Set<string>();
  return all
    .filter((r) => r.id !== except)
    .flatMap((r) => (r.events ?? []).flatMap((e) => (e.asked ?? []).map((a) => ({ question: a.question, note: a.note, company: r.company || r.host, date: e.date }))))
    .sort((a, b) => b.date.localeCompare(a.date))
    .filter((a) => {
      const key = a.question.replace(/[\s\p{P}]+/gu, '').toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, limit);
}

