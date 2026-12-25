// What this interviewer will probably ask, beside the questions everyone gets: about the job's words, and about the places in
// the resume that raise a question (months with nothing in them, a short job, a result that is not there). Read from
// the resume and the job's text only; nothing is guessed about the company. Pure.
import type { Resume } from '../schema';

export interface LikelyQuestion {
  question: string;
  /** What on the page or the resume brings it up. */
  why: string;
}

interface Input {
  resume: Resume;
  zh: boolean;
  /** Local day, YYYY-MM-DD. */
  today: string;
  /** The job's words, and the places of the resume that use each. */
  wanted: readonly { word: string; at: readonly string[]; known: boolean }[];
  stories: readonly { title: string; results: readonly string[] }[];
}

const MONTH = /^(\d{4})-(\d{2})/;
const monthOf = (day: string | null | undefined): number | null => {
  const m = MONTH.exec(day ?? '');
  return m ? Number(m[1]) * 12 + Number(m[2]) - 1 : null;
};
const monthText = (at: number, zh: boolean): string => {
  const [y, m] = [Math.floor(at / 12), at % 12];
  return zh ? `${y}年${m + 1}月` : new Intl.DateTimeFormat('en-AU', { month: 'long', year: 'numeric' }).format(new Date(y, m, 1));
};

/** Whole months in which the resume has neither schooling nor work, the latest first. Empty when an entry has no dates to go by. */
export function emptyMonths(resume: Resume, today: string, least = 4): { from: number; to: number }[] {
  const now = monthOf(today)!;
  const spans = [...resume.education, ...resume.work].map((e) => ({ from: monthOf(e.startDate), to: e.current ? now : monthOf(e.endDate) }));
  if (spans.length === 0 || spans.some((s) => s.from === null || s.to === null)) return [];
  const inOrder = (spans as { from: number; to: number }[]).sort((a, b) => a.from - b.from);
  const holes: { from: number; to: number }[] = [];
  let covered = inOrder[0]!.to;
  for (const s of [...inOrder.slice(1), { from: now, to: now }]) {
    if (s.from - covered - 1 >= least) holes.push({ from: covered + 1, to: s.from - 1 });
    covered = Math.max(covered, s.to);
  }
  return holes.reverse();
}

export function likelyQuestions({ resume, zh, today, wanted, stories }: Input): LikelyQuestion[] {
  const out: LikelyQuestion[] = [];
  const add = (question: string, why: string) => out.push({ question, why });

  for (const w of wanted.filter((x) => x.at.length > 0).slice(0, 4)) {
    const place = w.at[0]!;
    if (zh) add(`你在${place}里是怎么用${w.word}的？`, `岗位要求里有${w.word}，简历里写到过`);
    else add(`How did you use ${w.word} at ${place}?`, `The job asks for ${w.word}, and your resume mentions it`);
  }
  for (const w of wanted.filter((x) => x.known && x.at.length === 0).slice(0, 1)) {
    if (zh) add(`你说会${w.word}，在哪里用过？`, `简历的技能里有${w.word}，经历里没有写到`);
    else add(`Where have you used ${w.word}?`, `${w.word} is among your skills, but none of your jobs or projects mentions it`);
  }
  for (const w of wanted.filter((x) => !x.known).slice(0, 2)) {
    if (zh) add(`你对${w.word}了解多少？`, `岗位要求里有${w.word}，简历里没有写到`);
    else add(`What do you know about ${w.word}?`, `The job asks for ${w.word}, and your resume does not mention it`);
  }
  for (const s of stories.filter((x) => x.results.length === 0).slice(0, 2)) {
    if (zh) add(`${s.title}，最后的结果怎么样？`, '简历里没有写结果');
    else add(`What came of your work on ${s.title}?`, 'Your resume gives no result');
  }
  for (const hole of emptyMonths(resume, today).slice(0, 2)) {
    const [from, to] = [monthText(hole.from, zh), monthText(hole.to, zh)];
    if (zh) add(`${from}到${to}这段时间在做什么？`, '简历里这几个月没有经历');
    else add(`What were you doing from ${from} to ${to}?`, 'Your resume has nothing for these months');
  }
  const held = resume.work.filter((w) => w.kind === 'full_time' && w.company.trim());
  for (const w of held) {
    if (w.current) {
      if (zh) add(`为什么想离开${w.company.trim()}？`, '你现在在那里工作');
      else add(`Why do you want to leave ${w.company.trim()}?`, 'You work there now');
      continue;
    }
    const [from, to] = [monthOf(w.startDate), monthOf(w.endDate)];
    const months = from === null || to === null ? null : to - from + 1;
    // A job beside the studies was never meant to last.
    const studying = from !== null && resume.education.some((e) => (monthOf(e.startDate) ?? Infinity) <= from && (e.current ? Infinity : (monthOf(e.endDate) ?? -1)) > from);
    if (months !== null && months > 0 && months < 12 && !studying) {
      if (zh) add(`为什么在${w.company.trim()}只做了${months}个月？`, '不到一年的全职工作');
      else add(`Why were you at ${w.company.trim()} for only ${months === 1 ? 'one month' : `${months} months`}?`, 'A full-time job of under a year');
    }
  }
  const claimed = resume.skills.find((s) => /精通|\bexpert\b/i.test(s.level) && s.name.trim());
  if (claimed) {
    if (zh) add(`你写了精通${claimed.name.trim()}，说一个你解决过的难题？`, `简历里的程度是“${claimed.level.trim()}”`);
    else add(`You call yourself an expert in ${claimed.name.trim()}. What is the hardest problem you solved with it?`, `Your resume says "${claimed.level.trim()}"`);
  }
  return out.slice(0, 10);
}
