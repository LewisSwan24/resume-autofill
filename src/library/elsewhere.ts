// A short question that no resume field answers, and what the applicant said the last time somebody asked it: from the book of
// common answers, or on another employer's form. Shown beside the empty box to be pressed, never written by the fill. Pure.
import { aboutTheEmployer, askKey, mayRemember } from './askKey';
import type { CommonAnswer } from './commonAnswers';
import { fitAnswer, type AskedBox } from './fitAnswer';
import { alike } from './sameQuestion';
import type { SiteAnswer } from './siteAnswers';

/** The answer depends on which job it is, though the question does not say so. */
const ABOUT_THE_JOB =
  /为什么(?:选择|想|要|申请|投)|(?:选择|申请|投递|应聘).{0,6}(?:原因|理由|动机)|部门|小组|团队|组别|业务线|事业部|产品线|意向|门店|城市|地点|校区|岗位|职位|志愿|调剂|推荐(?:人|码)|内推|工号|邀请码|序号|编号|单号|流水号|报名号|考号|准考证|学号|批次|面试(?:城市|地点|时间)|笔试|宣讲|\bwhy\b|\bposition\b|\brole\b|\bjob\b|\bvacancy\b|\bteam\b|\blocation\b|\boffice\b|\bcity\b|\bdepartment\b|\bstore\b|\bbranch\b|\brefer(?:red|ral|rer)\b|\binterview\b|\bemployee\b|\b(?:reference|application|registration|requisition|candidate|applicant|student|vacancy) (?:number|no|id|code)\b/i;

export interface EarlierAnswer {
  /** As this box would take it. */
  answer: string;
  /** As it was said then. */
  said: string;
  how: 'same' | 'close';
  /** The question as it was asked then. */
  asked: string;
  /** The site it was given on; null when it is from the book. */
  host: string | null;
  at: number;
}

export const EARLIER_MAX = 3;

/** Whether an answer given to one employer may be shown to the applicant on another's form. */
export const travels = (question: string): boolean => mayRemember(question) && !aboutTheEmployer(question) && !ABOUT_THE_JOB.test(question);

/**
 * What this box could take from before: the same words first, the book before other sites, the latest first, each answer once.
 * Empty when this employer's own answer is there already: the fill uses that one.
 */
export function earlierAnswers(question: string, box: AskedBox, known: { commonAnswers?: readonly CommonAnswer[] | undefined; siteAnswers?: readonly SiteAnswer[] | undefined } | null | undefined, site: string | null): EarlierAnswer[] {
  if (!known || !travels(question)) return [];
  const key = askKey(question);
  if (site !== null && known.siteAnswers?.some((a) => a.site === site && askKey(a.question) === key)) return [];
  const found: EarlierAnswer[] = [];
  const add = (asked: string, answer: string, host: string | null, at: number): void => {
    const how = alike(question, asked);
    const taken = how && fitAnswer(answer, box, question);
    if (how && taken) found.push({ answer: taken, said: answer, how, asked, host, at });
  };
  for (const a of known.commonAnswers ?? []) {
    const hits = [a.question, ...a.also].map((asked) => ({ asked, how: alike(question, asked) })).filter((w) => w.how);
    const best = hits.find((w) => w.how === 'same') ?? hits[0];
    if (best) add(best.asked, a.answer, null, a.at);
  }
  for (const a of known.siteAnswers ?? []) if (a.site !== site && travels(a.question)) add(a.question, a.answer, a.site.split(' ')[0]!, a.at);
  const rank = (a: EarlierAnswer): number => (a.how === 'same' ? 0 : 2) + (a.host === null ? 0 : 1);
  const seen = new Set<string>();
  return found
    .sort((a, b) => rank(a) - rank(b) || b.at - a.at)
    .filter((a) => !seen.has(a.answer.toLowerCase()) && seen.add(a.answer.toLowerCase()))
    .slice(0, EARLIER_MAX);
}

/** The one to start from: nothing when the applicant has said two different things to the same words, nor a day, which was right for
 *  that month only. Both are still shown to be pressed. */
export function firstChoice(list: readonly EarlierAnswer[]): EarlierAnswer | null {
  const same = list.filter((a) => a.how === 'same');
  const from = same.length > 0 ? same : list;
  return from.length === 1 && !/^\d{4}-\d\d(?:-\d\d)?$/.test(from[0]!.answer) ? from[0]! : null;
}

/** Whether there is any earlier answer to it, before the page was asked what the box takes. */
export function answeredBefore(question: string, known: { commonAnswers?: readonly CommonAnswer[] | undefined; siteAnswers?: readonly SiteAnswer[] | undefined }, site: string | null): boolean {
  if (!travels(question)) return false;
  return (
    (known.commonAnswers ?? []).some((a) => [a.question, ...a.also].some((w) => alike(question, w))) ||
    (known.siteAnswers ?? []).some((a) => a.site !== site && travels(a.question) && alike(question, a.question))
  );
}
