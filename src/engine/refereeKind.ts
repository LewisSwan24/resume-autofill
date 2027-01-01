// "Academic referee", "Professional reference", "Referee 1 (your current manager)", 推荐人（导师）: which of the applicant's
// referees a part of a form means. The wrong one is worse than none, so where the resume shows only others, none is given.
import type { Resume } from '../schema';

export type RefereeAsked = 'academic' | 'work' | 'now' | 'before' | 'personal';

const REFEREE = /\brefer(?:ees?|ences?)\b|\brecommenders?\b|推荐人|证明人|背调/i;
const NOW = /\b(?:current|present|most recent|latest|last)\b.{0,24}\b(?:employer|supervisor|manager|job|role|position)s?\b|(?:现|目前|当前|最近)(?:任|工作)?的?(?:单位|公司|雇主|上级|主管|领导)/i;
const BEFORE = /\b(?:previous|former|past)\b.{0,24}\b(?:employer|supervisor|manager|job|role|position)s?\b|(?:原|前)(?:任|工作)?的?(?:单位|公司|雇主|上级|主管|领导)/i;
const ACADEMIC = /\bacademic\b|\b(?:university|school|college|lecturer|professor|tutor|teacher|thesis|dissertation)\b|导师|老师|教师|教授|学校|学术/i;
const WORK = /\bprofessional\b|\bemploy(?:er|ers|er's|ment)\b|\bwork(?:place)?\b|\bbusiness\b|\b(?:line )?managers?\b|上级|主管|领导|经理|同事|工作|雇主|(?:专业|职业|职场)(?:推荐|证明)人/i;
const PERSONAL = /\bcharacter\b|(?:品格|品德|人品|个人|私人)(?:推荐|证明)人/i;

/** Which kind the words ask for. Null when they ask for any, or for one of several kinds. */
export function refereeAsked(text: string): RefereeAsked | null {
  if (!REFEREE.test(text)) return null;
  const said = [ACADEMIC, WORK, PERSONAL].filter((re) => re.test(text)).length;
  if (/\bnot\b|\bexcept\b|\bexcluding\b|\bother than\b|不是|除外|非/i.test(text)) return PERSONAL.test(text) ? 'personal' : null;
  if (said > 1 || (NOW.test(text) && BEFORE.test(text))) return null;
  if (NOW.test(text) && !ACADEMIC.test(text)) return 'now';
  if (BEFORE.test(text) && !ACADEMIC.test(text)) return 'before';
  return ACADEMIC.test(text) ? 'academic' : WORK.test(text) ? 'work' : PERSONAL.test(text) ? 'personal' : null;
}

const TEACHES = /\b(?:professor|lecturer|academic|thesis|dissertation|dean|tutor|teacher|principal investigator)\b|教授|讲师|导师|老师|教师|辅导员|班主任|院长/i;
const SCHOOL = /\b(?:university|college|school|institute of technology)\b|大学|学院|学校|中学/i;
const LEADS = /\b(?:managers?|directors?|colleagues?|employer|boss|team lead(?:er)?|head of|founder|ceo|cto|coo|hr|mentor at work)\b|经理|主管|上级|领导|总监|同事|组长|负责人|雇主/i;
const FRIEND = /\b(?:friend|personal|character|neighbou?r|coach|community)\b|朋友|邻居/i;

const plain = (s: string): string => s.toLowerCase().replace(/[\s.,，。（）()'’&-]+/g, '').replace(/(?:ptyltd|coltd|limited|ltd|inc|plc|有限责任公司|股份有限公司|有限公司|公司)$/, '');
const same = (a: string, b: string): boolean => {
  const [x, y] = [plain(a), plain(b)];
  return x.length > 1 && y.length > 1 && (x === y || (Math.min(x.length, y.length) >= 4 && (x.includes(y) || y.includes(x))));
};

type Referee = Resume['referees'][number];

function kindsOf(r: Referee, resume: Resume, today: string): Set<RefereeAsked> {
  const out = new Set<RefereeAsked>();
  const role = `${r.title} ${r.relationship}`;
  const jobs = r.company ? resume.work.filter((w) => same(w.company, r.company)) : [];
  if (TEACHES.test(role) || SCHOOL.test(r.company) || resume.education.some((e) => same(e.school, r.company) || same(e.schoolEn, r.company))) out.add('academic');
  // "Academic supervisor" leads nobody at work; a lecturer the applicant tutored for does.
  if (jobs.length > 0 || (LEADS.test(role) && !TEACHES.test(role))) out.add('work');
  if (FRIEND.test(r.relationship)) out.add('personal');
  const held = (w: Resume['work'][number]): boolean => w.current || (!!w.endDate && w.endDate.slice(0, 7) >= today.slice(0, 7));
  if (jobs.some(held)) out.add('now');
  else if (jobs.length > 0) {
    // With no job held any more, the most recent one stands for the current one, as the forms say.
    const last = resume.work.map((w) => w.endDate ?? '').sort().at(-1);
    if (!resume.work.some(held) && last && jobs.some((w) => w.endDate === last)) out.add('now');
    else out.add('before');
  }
  return out;
}

export interface RefereeCard {
  /** The same for every box of one card. */
  key: string;
  asked: RefereeAsked | null;
}

/**
 * Which referee each card gets, by its place in the resume; null for none. Empty when no card says what kind it wants, and
 * the referees go in as they are listed.
 */
export function refereesFor(cards: readonly RefereeCard[], resume: Resume, today: string): ReadonlyMap<string, number | null> {
  const out = new Map<string, number | null>();
  const list = [...new Map(cards.map((c) => [c.key, c])).values()];
  if (!list.some((c) => c.asked)) return out;
  const kinds = resume.referees.map((r) => kindsOf(r, resume, today));
  const free = new Set(resume.referees.map((_, i) => i));
  const take = (card: RefereeCard, fits: (k: ReadonlySet<RefereeAsked>) => boolean): void => {
    if (out.get(card.key) != null) return;
    const at = [...free].find((i) => fits(kinds[i]!)) ?? null;
    out.set(card.key, at);
    if (at !== null) free.delete(at);
  };
  // The narrowest first: the current manager is not to be used up as any professional referee.
  for (const c of list) if (c.asked === 'now' || c.asked === 'before') take(c, (k) => k.has(c.asked!));
  for (const c of list) if (c.asked && c.asked !== 'now' && c.asked !== 'before') take(c, (k) => k.has(c.asked!));
  // Someone the resume says nothing about may be of the kind; someone it shows to be of another is not.
  for (const c of list) if (c.asked && c.asked !== 'now' && c.asked !== 'before') take(c, (k) => k.size === 0);
  for (const c of list) if (!c.asked) take(c, () => true);
  return out;
}
