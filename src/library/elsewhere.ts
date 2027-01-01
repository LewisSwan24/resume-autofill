// A short question that no resume field answers and that this employer never asked before, though another one did, word
// for word: what was answered there. Shown beside the empty box to be pressed, never written by the fill. Pure.
import { aboutTheEmployer, askKey, mayRemember } from './askKey';
import type { SiteAnswer } from './siteAnswers';

/** The answer depends on which job it is, though the question does not say so. */
const ABOUT_THE_JOB =
  /为什么(?:选择|想|要|申请|投)|(?:选择|申请|投递|应聘).{0,6}(?:原因|理由|动机)|部门|小组|团队|组别|业务线|事业部|产品线|意向|门店|城市|地点|校区|岗位|职位|志愿|调剂|推荐(?:人|码)|内推|工号|邀请码|面试(?:城市|地点|时间)|笔试|宣讲|\bwhy\b|\bposition\b|\brole\b|\bjob\b|\bvacancy\b|\bteam\b|\blocation\b|\boffice\b|\bcity\b|\bdepartment\b|\bstore\b|\bbranch\b|\brefer(?:red|ral|rer)\b|\binterview\b|\bemployee\b/i;

export interface ElsewhereAnswer {
  answer: string;
  /** The host it was given on last. */
  host: string;
  at: number;
}

export const ELSEWHERE_MAX = 3;

/** Whether an answer given to one employer may be shown to the applicant on another's form. */
export const travels = (question: string): boolean => mayRemember(question) && !aboutTheEmployer(question) && !ABOUT_THE_JOB.test(question);

/** The last answer first, each once. Empty when this employer's own answer is there already: the fill uses that one. */
export function answeredElsewhere(question: string, list: readonly SiteAnswer[] | undefined, site: string | null): ElsewhereAnswer[] {
  if (!list?.length || !travels(question)) return [];
  const key = askKey(question);
  const same = list.filter((a) => askKey(a.question) === key);
  if (site !== null && same.some((a) => a.site === site)) return [];
  const out = new Map<string, ElsewhereAnswer>();
  for (const a of [...same].sort((x, y) => y.at - x.at)) {
    const said = a.answer.trim().toLowerCase();
    if (said && !out.has(said)) out.set(said, { answer: a.answer, host: a.site.split(' ')[0]!, at: a.at });
  }
  return [...out.values()].slice(0, ELSEWHERE_MAX);
}

const plain = (text: string): string => text.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();

/** What of that this very box could take: an option of its list, a date where it wants one, one line where it has one. */
export function fitting(found: readonly ElsewhereAnswer[], box: { takes: 'line' | 'long' | 'day' | 'month' | 'list'; options: readonly string[] }): ElsewhereAnswer[] {
  return found.flatMap((a) => {
    const text = a.answer.trim();
    if (box.takes === 'list') {
      const same = box.options.filter((o) => plain(o) === plain(text));
      return same.length === 1 ? [{ ...a, answer: same[0]! }] : [];
    }
    if (box.takes === 'day') return /^\d{4}-\d\d-\d\d$/.test(text) ? [a] : [];
    if (box.takes === 'month') return /^\d{4}-\d\d$/.test(text) ? [a] : [];
    return box.takes === 'line' && text.includes('\n') ? [] : [a];
  });
}
