// The one rule for every list: an option that says more than the resume does is never picked. 南星河大学 is not 星河大学, 硕士在读
// is not 硕士, and North Sydney is not Sydney. So whatever an option has beside the answer must say nothing by itself, and
// only what is known to say nothing is let through. An empty box marked for review costs less than a false statement.
import { containsPhrase, hasCjk, toSimplified } from './normalize';
import { capitalWithState, isOnlyCountry } from './places';

const escaped = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const tidy = (s: string): string => s.normalize('NFKC').trim();

/** The words of a name, however they are spaced, bracketed or joined. C, C++ and C# stay three. */
function wordsOf(name: string): string {
  return toSimplified(tidy(name))
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’]/g, '')
    .replace(/(?<=\p{Script=Han})(?=[a-z])|(?<=[a-z])(?=\p{Script=Han})/gu, ' ')
    .replace(/[^\p{L}\p{N}#+%.]+|(?<!\d)\.|\.(?!\d)/gu, ' ')
    .replace(/(?<=\p{Script=Han}) (?=\p{Script=Han})/gu, '')
    .trim()
    .replace(/^the /, '');
}

/** The same name, word for word. */
export const sameWords = (a: string, b: string): boolean => wordsOf(a) !== '' && wordsOf(a) === wordsOf(b);

/** 080901 计算机科学与技术, "3. Marketing", "+61 (Australia)": the list's own number before the name. A year is no such number. */
const LIST_NUMBER = /^[(【[]?(?!(?:19|20)\d\d(?!\d))(?:\d+[.、)\]】:\-–—\s]+|\d{4,}|\+\d[\d-]*\s*|[A-Za-z]\)\s*|[A-Za-z][.、]\s*(?=\p{Script=Han}))(?=\D)/u;
/** Australia (+61), Australia +61, 计算机科学与技术（080901）: a code after it. 大学英语（2） is a part of its own. */
const CODE_AFTER = /\s*[([【]\s*(?:\+\d[\d-]*|(?!(?:19|20)\d\d(?!\d))\d{4,})\s*[)\]】]$|\s+\+\d[\d-]*$/;
const LAST_BRACKET = /^(.+?)\s*[([【]\s*([^()[\]【】]+?)\s*[)\]】]$/;

/** 悉大 for 悉尼大学, USYD for University of Sydney: letters of the name itself, in its order. Two could be a place (SZ). */
function isShortFor(short: string, name: string): boolean {
  if (!(hasCjk(short) ? hasCjk(name) && short.length >= 2 : /^[A-Z]{3,6}$/.test(short) && !hasCjk(name))) return false;
  const [letters, of] = [short.toLowerCase(), name.toLowerCase()];
  let at = 0;
  for (const c of of) if (c === letters[at]) at += 1;
  return at === letters.length;
}

/** 星河大学（XHU） without the short form of one of its `names`. Any other bracket stays: （深圳） is a school of its own. */
export function withoutShortForm(label: string, names: readonly string[]): string {
  const [, before, inside] = LAST_BRACKET.exec(tidy(label)) ?? [];
  return before && inside && [before, ...names].some((n) => isShortFor(inside, n)) ? before : tidy(label);
}

/** The option without its number on the list, and without a code or the name's own short form in brackets after it. */
function withoutNotes(label: string, name: string): string {
  let t = tidy(label);
  // A name with a number of its own may be a count or a grade: "2 weeks" is not "1-2 weeks".
  if (!/\d/.test(name)) t = t.replace(LIST_NUMBER, '').replace(CODE_AFTER, '');
  return withoutShortForm(t, []);
}

/** What a list writes after a name and a person leaves off, or the other way round: 上海市, 汉族, 会计学专业, 4.0分制. */
const KIND_OF_NAME = /^(?:市|省|自治区|特别行政区|区|县|族|专业|分制| sar| jobs)$/;
/** 1个月内, "within 2 weeks": it holds the answer, and claims no more. */
const BOUND = /^(?:以内|之内|内|及以上|及以下|或以上|或以下| or (?:more|less|above|below|higher|equivalent)| notice)$/;

function onlyNamesItsKind(a: string, b: string): boolean {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (!short || !long.startsWith(short)) return false;
  const rest = long.slice(short.length);
  return KIND_OF_NAME.test(rest) || (long === b && BOUND.test(rest));
}

const singular = (w: string): string => w.replace(/ies$/, 'y').replace(/(ss|x|ch|sh)es$/, '$1').replace(/(?<!s)s$/, '');
const A_SCHOOL = /university|college|institute|school/;
const LONG_WORD = 8;
const HAS_A_PLURAL = 5;

/** A long word mistyped: two letters swapped, or one left out. Of a short one that makes another: casual, causal. */
function isSlipOf(a: string, b: string): boolean {
  if (a[0] !== b[0] || Math.min(a.length, b.length) < LONG_WORD) return false;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  let i = 0;
  while (i < short.length && short[i] === long[i]) i += 1;
  if (short.length === long.length) return short[i] === long[i + 1] && short[i + 1] === long[i] && short.slice(i + 2) === long.slice(i + 2);
  return long.length - short.length === 1 && i < short.length && short.slice(i) === long.slice(i + 1);
}

/** The same Latin words with a slip of the keys, or one of them in the plural. A plural can be another school. */
function sameButForSpelling(a: string, b: string): boolean {
  if (hasCjk(a) || hasCjk(b)) return false;
  const [x, y] = [a.split(' '), b.split(' ')];
  if (x.length !== y.length) return false;
  const school = A_SCHOOL.test(a) || A_SCHOOL.test(b);
  return x.every((w, i) => w === y[i] || isSlipOf(w, y[i]!) || (!school && Math.min(w.length, y[i]!.length) >= HAS_A_PLURAL && singular(w) === singular(y[i]!)));
}

/** Whether `label` says `name` and nothing more. */
export function saysOnly(name: string, label: string): boolean {
  const [said, shown] = [wordsOf(name), wordsOf(withoutNotes(label, name))];
  if (!said || !shown) return false;
  return said === shown || onlyNamesItsKind(said, shown) || sameButForSpelling(said, shown) || capitalWithState(name, label) || isOnlyCountry(name, label);
}

// ---- an answer known by its code --------------------------------------------------------------------------------------

/** Words an option may have around a level, a status or a kind: 学历, 学位, 级别, "degree", "I am a … visa holder". */
const AROUND_A_CODE =
  /学历|学位|类型|级别|等级|水平|程度|工作|岗位|职位|奖项|奖励|证件|签证|人士|目前|我是|本人|[及或]以[上下]|或同等学历|含[^()]*|(?<![a-z])(?:i|am|an?|the|my|is|have|hold|holder|on|of|with|currently|status|type|level|degree|qualification|role|position|job|work|employment|award|visa|or|above|higher|below|equivalent)(?![a-z])/g;

const EITHER_OR = /\/|(?<![a-z])or(?![a-z])|或/;

/** Whether an option, both already normalised, is made of `synonyms` and words that say nothing by themselves. */
export function isOnlyThisCode(norm: string, synonyms: readonly string[]): boolean {
  // "Temporary Graduate" for a Temporary Graduate visa: a word short, and nothing added.
  // Not out of a choice of two: "New Zealand citizen" is no part of being an Australian or New Zealand citizen.
  if (synonyms.some((s) => !EITHER_OR.test(s) && containsPhrase(s, norm))) return true;
  // 1【本科\Undergraduate】: the list's own number.
  let left = norm.replace(/^\d+(?=[^\p{L}\p{N}+])/u, '');
  for (const s of [...synonyms].sort((a, b) => b.length - a.length)) {
    left = left.replace(new RegExp(hasCjk(s) ? escaped(s) : `(?<![a-z0-9])${escaped(s)}(?![a-z0-9])`, 'g'), ' ');
  }
  return left.replace(AROUND_A_CODE, ' ').replace(/[^\p{L}\p{N}]+/gu, '') === '';
}

/** 不能确定, 没有意见, "Yes, with conditions". Otherwise a yes or no may go on to repeat the question: 愿意出差. */
export const HEDGES =
  /确定|意见|清楚|知道|所谓|部分|条件|考虑|视情况|但|除|仅|只|暂|(?<![a-z])(?:if|but|with|only|some|sure|maybe|partly|partially|preference|opinion|subject|depends?|depending)(?![a-z])/;
