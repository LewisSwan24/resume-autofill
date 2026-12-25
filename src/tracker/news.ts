// What a pasted e-mail says about where an application stands: received, turned down, an offer. Only wording that is hard
// to read another way counts, and the applicant says yes before anything changes. Pure.
import type { ApplicationOutcome, ApplicationRecord, ApplicationStatus } from './schema';

export type News = 'received' | 'rejected' | 'offer';

const REJECTED =
  /(?:很|非常|十分)?(?:遗憾|抱歉)[^。！\n]{0,60}(?:未能|没有|无法|不能|未|暂不|不)[^。！\n]{0,24}(?:通过|录用|录取|进入|匹配|继续|合适|推进|提供)|(?:未能|没有|未)(?:通过|进入)[^。！\n]{0,20}(?:筛选|面试|笔试|测评|下一|复试|环节|流程)|(?:不太|不够|并不|不)匹配|(?:已|会)?(?:将|把)?(?:您|你)的?简历[^。！\n]{0,10}(?:放入|纳入|存入|进入)[^。！\n]{0,6}人才库|\b(?:regret to (?:inform|advise)|unfortunately,?[^.\n]{0,120}\b(?:not|unable|unsuccessful|other candidates)|(?:has|have|was|were|been)\s+(?:not been successful|unsuccessful)|will not be (?:progress|proceed|mov)ing|not (?:to )?(?:progress|proceed|move forward) with your application|decided to (?:move forward|proceed|progress) with other candidates|not been (?:selected|shortlisted)|position has (?:now )?been filled)/i;
const OFFER =
  /录用通知|录取通知|(?:向|给)(?:您|你)[^。！\n]{0,12}(?:发放|发出|提供)[^。！\n]{0,12}(?:offer|录用|职位)|(?:您|你)(?:已)?(?:被|获得)[^。！\n]{0,10}(?:录用|录取|offer)|(?:offer|录用)(?:函|书|信)|\b(?:(?:pleased|delighted|happy|excited|thrilled) to (?:offer|extend)|letter of offer|offer letter|offer of employment|formal(?:ly)? offer|would like to offer you)\b/i;
const RECEIVED =
  /(?:已|成功)(?:收到|投递|提交)[^。！\n]{0,16}(?:简历|申请|网申)|(?:简历|申请|网申)[^。！\n]{0,10}(?:已|成功)(?:收到|投递|提交)|投递成功|(?:您|你)已(?:经)?成功投递|感谢(?:您|你)[^。！\n]{0,12}(?:投递|应聘|申请)|\b(?:thank you for (?:your application|applying|submitting)|(?:we(?:'ve| have)|has been|have been|was) (?:successfully )?(?:received|submitted)[^.\n]{0,40}|application (?:received|submitted|confirmation))\b/i;
/** Something still to come: an interview may be offered in the same letter that thanks for applying. */
const AHEAD = /邀请(?:您|你)|(?:参加|安排)[^。！\n]{0,10}(?:面试|笔试|测评)|\binvit(?:e|ed|ation)\b[^.\n]{0,60}\b(?:interview|assessment|test)\b/i;
/** "Unless you hear from us" and other conditions decide nothing. */
const MAYBE = /如(?:果|若)?[^。！\n]{0,20}(?:未|没有)[^。！\n]{0,12}(?:通知|联系|回复)|\bif you (?:do not|don't|haven't|have not) hear(?:d)?\b|\bonly (?:shortlisted|successful) (?:candidates|applicants)\b|\bshould you (?:not )?be (?:un)?successful\b|\bif (?:you are|your application is) (?:un)?successful\b/i;

export function newsIn(raw: string): News | null {
  const text = raw.normalize('NFKC').replace(/[\u2018\u2019]/g, "'").split(/(?<=[。！!.\n])/).filter((s) => !MAYBE.test(s)).join('');
  if (AHEAD.test(text)) return null;
  // Both words in one letter: "we regret … the offer has gone to someone else".
  if (REJECTED.test(text)) return 'rejected';
  if (OFFER.test(text)) return 'offer';
  return RECEIVED.test(text) ? 'received' : null;
}

/** What the news makes of a record; null when it is already so, or past it. */
export function changeFor(news: News, record: Pick<ApplicationRecord, 'status' | 'outcome'>): { status: ApplicationStatus; outcome?: ApplicationOutcome } | null {
  if (news === 'received') return record.status === 'wish' || record.status === 'filling' ? { status: 'submitted' } : null;
  if (news === 'rejected') return record.status === 'closed' && record.outcome === 'rejected' ? null : { status: 'closed', outcome: 'rejected' };
  // Not closed: the day to answer by still has to come up.
  return record.outcome === 'offer' ? null : { status: record.status === 'closed' ? 'closed' : 'interview', outcome: 'offer' };
}
