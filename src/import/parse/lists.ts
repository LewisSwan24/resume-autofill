// The shorter parts of a resume: campus roles, training, awards, certificates, papers and patents. All of it is read from
// layout and words, so all of it is for the applicant to check.
import { toSimplified } from '../../dictionary/normalize';
import { testsNamed } from '../../engine/languageAsked';
import type { TextLine } from '../extract/types';
import { findDate, findDateRange } from './dates';
import { BULLET, blocksOf, check, datesOf, isProse, piecesOf } from './entries';
import type { DraftField } from './types';

const MAX_ITEMS = 40;
const MAX_NAME = 80;
const MAX_TITLE = 300;

const ROLE = /主席|部长|干事|社长|会长|队长|组长|团长|负责人|班长|书记|委员(?!会)|见习生|实习生|成员|干部|志愿者|队员|组员|部员|站长|台长|讲师|助教|主编|\b(?:vp|vice[- ]president|president|captain|leader|member|volunteer|secretary|chair(?:person)?|treasurer|coordinator|mentor|tutor|head|officer|representative|helper|organi[sz]er|ambassador|coach|host|steward|editor|convenor|director)\b/i;
const PROVIDER = /机构|训练营|夏令营|\bboot ?camp\b|公司|学院|大学|学校|中心|协会|研究院|集团|\b(?:academy|school|institute|university|college|tafe|coursera|udemy|edx|linkedin learning|centre|center|association)\b/i;
const ISSUER = /大学|学院|学校|公司|委员会|协会|学会|教育部|教育厅|人社|中心|集团|组委会|\b(?:university|college|school|society|institute|association|department|council|foundation|committee)\b/i;

/** Entries cut by their dates, with what stands beside them and what is said below. */
const dated = (section: number[], all: TextLine[], module: string, sort: Sort, oneDay = false): DraftField[] => datedBy(oneDay ? () => true : undefined, section, all, module, sort, oneDay);

type Sort = (pieces: string[]) => Record<string, string | undefined>;
/** "阳光支教"志愿服务队 | 队员  2023年7月: a club and a role, on one day or in one month. */
const PLACE_AND_ROLE = (words: string): boolean => (/[|｜]|\s{2,}|\p{Script=Han}\s+\p{Script=Han}/u.test(words.trim()) || (words.length <= 80 && /[A-Za-z], [A-Z]/.test(words))) && ROLE.test(words);

function datedBy(names: ((words: string) => boolean) | undefined, section: number[], all: TextLine[], module: string, sort: Sort, first: boolean | 'month' = false): DraftField[] {
  return blocksOf(section, all, names, first).flatMap((b, n) => {
    const prefix = `${module}.${n}`;
    const pieces: string[] = [];
    const prose: string[] = [];
    let proseLine = -1;
    // "Food Bank – Volunteer" over its dates: what comes under them is what was done.
    const under = b.range.rest.trim() === '' && b.lines[0]! < b.anchor;
    // Who and what are both beside the dates: a line below says what was done there.
    const saidAll = b.lines[0] === b.anchor && piecesOf(all[b.anchor]!, b.range).length >= 2;
    for (const i of b.lines) {
      const line = all[i]!;
      if (i !== b.anchor && (prose.length > 0 || (under && i > b.anchor) || isProse(line.text) || (saidAll && line.cells.length === 1 && [...line.text.trim()].length >= 8 && !/(?:证书|certificate)$/i.test(toSimplified(line.text.trim()))))) {
        prose.push(line.text.replace(BULLET, '').trim());
        if (proseLine < 0) proseLine = i;
      } else pieces.push(...piecesOf(line, i === b.anchor ? b.range : null).map((p) => p.replace(BULLET, '').replace(/\s*[(（]\s*[)）]/g, '').trim()).filter(Boolean));
    }
    const named = Object.entries(sort(pieces)).filter((e): e is [string, string] => !!e[1]);
    // Dates alone name nothing.
    if (named.length === 0) return [];
    return [
      ...datesOf(prefix, b),
      ...named.map(([key, value]) => check(`${prefix}.${key}`, value, b.anchor)),
      ...(prose.length > 0 ? [check(`${prefix}.description`, prose.join('\n'), proseLine)] : []),
    ];
  });
}

const A_BODY = /\b(?:service|services|hospital|hospice|society|association|club|trust|charity|foundation|bank|church|school|centre|center|university|college|library|council|union)$|(?:协会|学会|社|中心|医院|学校|大学|学院|基金会|图书馆|博物馆|委员会|联合会)$/i;
const ROLE_ALONE = /(?:志愿者|班长|队长|组长|委员|干事|主持人)$|\b(?:leader|mentor|ambassador|volunteer|captain|president|secretary|treasurer|representative|tutor|coach|coordinator)$/i;

/** "Food bank volunteer, 30 hours" with no date, under "Varsity Soccer, 2024 – present": something else they did. */
const POST_WITH_NO_DATE = /^\p{Lu}[\p{L}'’&-]*(?: [\p{L}'’&-]+){1,5} ?(?:volunteer|tutor|mentor|ambassador|coach|captain|treasurer|secretary|president)(?:\s*[,(].*)?$/iu;

export function readCampus(section: number[], all: TextLine[]): DraftField[] {
  const dated = section.some((i) => findDateRange(all[i]!.text));
  const loose = dated ? section.filter((i, n) => n > 0 && !BULLET.test(all[i]!.text) && !findDateRange(all[i]!.text) && !findDate(all[i]!.text) && POST_WITH_NO_DATE.test(all[i]!.text.trim()) && (findDateRange(all[section[n - 1]!]!.text)?.rest ?? '') !== '') : [];
  const out = campusWithDates(section.filter((i) => !loose.includes(i)), all);
  const next = Math.max(-1, ...out.map((f) => Number(f.path.split('.')[1]))) + 1;
  return [...out, ...loose.map((i, n) => check(`campus.${next + n}.role`, all[i]!.text.trim().split(/\s*[,(]/)[0]!, i))];
}

const campusWithDates = (section: number[], all: TextLine[]): DraftField[] =>
  datedBy(PLACE_AND_ROLE, section, all, 'campus', (pieces) => {
    // 材料学院学生会主席: where, and what as, written as one.
    const both = pieces.length === 1 ? /^(.{1,20}?(?:会|社|部|团|中心|班级|班|支部|协会|队|委))((?:副|常务副|执行)?(?:主席|部长|会长|社长|队长|团长|书记|干事|委员|负责人|主编))$/.exec(toSimplified(pieces[0]!)) : null;
    if (both) return { organization: pieces[0]!.slice(0, both[1]!.length), role: pieces[0]!.slice(both[1]!.length) };
    if (pieces.length === 1) pieces = pieces[0]!.split(/\s+[–—-]\s+/);
    const role = pieces.find((p) => ROLE.test(toSimplified(p)) && pieces.length > 1);
    // "University Orientation Leader", and nothing of where.
    if (pieces.length === 1 && ROLE_ALONE.test(toSimplified(pieces[0]!))) return { role: pieces[0] };
    // "2023 – present: packing and deliveries": what was done, after a colon, and no post.
    pieces = pieces.filter((p) => p === role || !/^[:：]/.test(p));
    // "Helpline listener, Example Listening Service": the second is plainly the place.
    const place = role ? undefined : pieces.find((p) => A_BODY.test(toSimplified(p)));
    if (place && pieces.length === 2) return { organization: place, role: pieces.find((p) => p !== place) };
    return { organization: pieces.find((p) => p !== role), role: role ?? pieces[1] };
  }, 'month');

export const readTraining = (section: number[], all: TextLine[]): DraftField[] =>
  dated(section, all, 'training', (pieces) => {
    const certificate = pieces.length > 1 ? pieces.find((p) => /(?:证书|证|certificate)$/i.test(toSimplified(p)) && p.length <= 24) : undefined;
    const rest = pieces.filter((p) => p !== certificate);
    const organization = rest.length > 1 ? rest.find((p) => PROVIDER.test(toSimplified(p))) : undefined;
    const name = rest.find((p) => p !== organization);
    return { name, organization: organization ?? rest.find((p) => p !== name), certificate };
  }, true);

/** What is left of a line once its date is out, without the brackets that held it. */
const tidy = (text: string): string =>
  text.replace(/[(（[【]\s*[)）\]】]/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,，|·•:：/–—-]+|[\s,，|·•:：/–—-]+$/g, '');

interface Item {
  text: string;
  cells: string[];
  line: number;
}

const MARK = /^\s*(?:[•·●▪■◦*–—-]|\[\d{1,2}\]|[(（]?\d{1,2}[.、)）])\s*/;

/** One item to a line. Where the lines carry marks, one without a mark goes on with the item above it. */
function itemsOf(section: number[], all: TextLine[]): Item[] {
  const marked = section.filter((i) => MARK.test(all[i]!.text)).length * 2 > section.length;
  const out: Item[] = [];
  for (const i of section) {
    const line = all[i]!;
    const open = out[out.length - 1];
    // A heading between two lines, 专利 after 论文, parts them.
    if (marked && open && !MARK.test(line.text) && section.includes(i - 1)) {
      open.text += `${/\p{Script=Han}$/u.test(open.text) ? '' : ' '}${line.text.trim()}`;
      open.cells = [open.text];
      continue;
    }
    const strip = (t: string) => t.replace(MARK, '').trim();
    out.push({ text: strip(line.text), cells: line.cells.length > 1 ? line.cells.map(strip) : [strip(line.text)], line: i });
  }
  return out.filter((x) => x.text).slice(0, MAX_ITEMS);
}

const PAPER = /\b(?:licen[cs]e|card|first aid|CPR|certificate|certified|certification|ticket|check|clearance|RSA|RSG|WWCC|food safety|food handling|barista (?:course|training)|responsible service)\b|证|[一二三四]级|资格/i;

/** 国家二等奖, 校级一等奖: how high it was, only where the prize itself says so. 全国 in a contest's name is not that. */
function levelOf(text: string): string[] {
  const t = toSimplified(text);
  const prize = '(?:级|特等奖|[一二三]等奖|金奖|银奖|铜奖)';
  const code = new RegExp(`国家${prize}`).test(t) ? 'national' : new RegExp(`省部?${prize}`).test(t) ? 'provincial' : new RegExp(`市${prize}`).test(t) ? 'municipal' : new RegExp(`(?<!学|高|院|全|军|党)校${prize}`).test(t) ? 'school' : null;
  return code ? [code] : [];
}

/** Awards and certificates: a name, when, and who gave it. A language test has a place of its own. */
function named(section: number[], all: TextLine[], module: 'awards' | 'certificates'): DraftField[] {
  let n = 0;
  // "Research Training Scholarship (2021–2024)": the year it began.
  const oneYear = (t: string): string => (module === 'awards' ? t.replace(/([(（](?:19|20)\d{2})\s*[-–—~～]\s*(?:(?:19|20)?\d{2}|present|now|至今)([)）])/gi, '$1$2') : t);
  const items = itemsOf(section, all).map((it) => ({ ...it, text: oneYear(it.text), cells: it.cells.map(oneYear) })).flatMap((item): Item[] => {
    // CET-6 560 分；计算机二级；普通话二级甲等: several on one line.
    // CET-6 562 | 计算机二级 | 初级会计职称: each is a paper of its own.
    const strokes = (item.cells.length > 1 ? item.cells : item.text.split(/\s*[|｜]\s*/)).map((p) => p.trim()).filter(Boolean);
    if (module === 'certificates' && strokes.length > 1 && strokes.every((p) => testsNamed(p).length > 0 || (/证|[一二三四]级|[甲乙]等|职称|资格/.test(toSimplified(p)) && p.length <= 24))) return strokes.map((p) => ({ text: p, cells: [p], line: item.line }));
    // 执业医师资格证（2019.12） 培训合格证（2021.06）: the brackets of one end before the next begins.
    const dates = item.text.split(/(?<=\d[)）])\s+(?=\p{Script=Han})/u);
    if (dates.length > 1 && dates.every((p) => findDate(p))) return dates.map((p) => ({ text: p, cells: [p], line: item.line }));
    if (item.cells.length > 1) return [item];
    // "Driver licence, White Card, First Aid (exp. Aug 2027)": every part names a paper.
    const papers = item.text.split(/\s*[,，]\s*(?![^(（]*[)）])/).map((p) => p.trim()).filter(Boolean);
    if (module === 'certificates' && papers.length > 1 && papers.every((p) => PAPER.test(toSimplified(p)) && p.length <= 60)) return papers.map((p) => ({ text: p, cells: [p], line: item.line }));
    // 国家奖学金（2021）、校一等奖学金（2019、2020）: every part names a prize.
    const prizes = item.text.split(/\s*、\s*(?![^(（]*[)）])/).map((p) => p.trim()).filter(Boolean);
    if (module === 'awards' && prizes.length > 1 && prizes.every((p) => /奖|优秀|标兵|三好|荣誉|称号/.test(toSimplified(p)) && p.length <= 40)) return prizes.map((p) => ({ text: p, cells: [p], line: item.line }));
    // CPA 已过会计、税法: one paper, and how far it has come.
    if (module === 'certificates' && /已(?:过|通过)|通过.{0,6}科/.test(toSimplified(item.text)) && !/[;；]/.test(item.text)) return [item];
    const parts = item.text.split(module === 'certificates' && !/已(?:过|通过)|通过.{0,6}科/.test(toSimplified(item.text)) ? /\s*[;；、]\s*(?![^(（]*[)）])/ : /\s*[;；]\s*/).map((p) => p.trim()).filter(Boolean);
    return parts.length > 1 && parts.every((p) => p.length <= 40) ? parts.map((p) => ({ text: p, cells: [p], line: item.line })) : [item];
  });
  return items.slice(0, MAX_ITEMS).flatMap((item) => {
    if (testsNamed(item.text).length > 0) return [];
    if (/\breferences?\b.{0,30}\b(?:up)?on request\b/i.test(item.text)) return [];
    // Not held yet.
    if (module === 'certificates' && /in progress|currently studying|expected|备考|在考|考取中|进行中|已(?:通过|过)[^)）]{0,20}(?:科|门)/i.test(item.text)) return [];
    // When it runs out is not when it was given.
    const UNTIL = /\s*[(（]?\s*(?:valid (?:to|until|through)|(?<=[-–—(,，]\s*)current (?:to|until)|expir(?:es|y)[:]?|exp\b[.:]?|有效期(?:至|到)?[:：]?)\s*[^)）,，|]*[)）]?/i;
    const GROUP = /^(?:证书|资格证书|所获证书|职业证书|其他证书|职业资格|certificates?|certifications?|licen[cs]es?)\s*[:：]\s*/i;
    const bare = (t: string): string => t.replace(UNTIL, '').replace(GROUP, '').replace(/\s*[(（][^()（）]*(?:复审|年检|年审)[^()（）]*[)）]/g, '');
    const until = module === 'certificates' ? (UNTIL.exec(item.text)?.[0] ?? '') : '';
    // 14/08/2027: the day comes first when it can be nothing else.
    const inFull = /(?<!\d)(\d{1,2})[/.](\d{1,2})[/.]((?:19|20)\d{2})/.exec(until);
    const month = inFull ? (Number(inFull[1]) > 12 || inFull[1] === inFull[2] ? Number(inFull[2]) : Number(inFull[2]) > 12 ? Number(inFull[1]) : 0) : 0;
    const runsOut = inFull ? (month >= 1 && month <= 12 ? { value: `${inFull[3]}-${String(month).padStart(2, '0')}`, monthGuessed: false } : null) : until ? findDate(until) : null;
    // （2019、2020）: won twice, and no one date.
    const YEARS = /\s*[(（]\s*(?:19|20)\d{2}(?:学?年)?(?:\s*[、,，/及和]\s*(?:19|20)\d{2}(?:学?年)?)+\s*[)）]|^\s*(?:19|20)\d{2}(?:学?年)?(?:\s*[、,，/及和]\s*(?:19|20)\d{2}(?:学?年)?)+\s+(?=\p{Script=Han})/gu;
    // 2022-2023 学年: the year it was for, which is no day it was given.
    const SCHOOL_YEAR = /\s*[(（]?\s*(?:19|20)\d{2}\s*[-–—~～至/]\s*(?:(?:19|20)\d{2}|\d{2})\s*学年度?(?:\s*第?[一二12]学期)?\s*[)）]?\s*/g;
    const undated = (t: string): string => t.replace(YEARS, '').replace(SCHOOL_YEAR, ' ').trim();
    item = { ...item, text: undated(item.text), cells: item.cells.map(undated).filter(Boolean) };
    item = { ...item, text: bare(item.text), cells: item.cells.map(bare) };
    const when = findDate(item.text);
    const pieces = item.cells
      .flatMap((c) => (findDate(c)?.rest ?? c).replace(/([(（])[\s,，、]+/g, '$1').replace(/[\s,，、]+([)）])/g, '$1').split(/\s*[|｜,，]\s*(?![^(（]*[)）])|\s+[·•–—-]\s+|\s{2,}/))
      .map(tidy)
      .filter(Boolean);
    // "AWS Certified Solutions Architect – Associate": which grade of it.
    if (pieces.length > 1 && /^(?:associate|professional|foundational|specialty|practitioner|expert|advanced|intermediate|level \d)$/i.test(pieces[1]!)) pieces.splice(0, 2, `${pieces[0]!} – ${pieces[1]!}`);
    // "Winner, Campus Hackathon": the first word is how it went.
    if (pieces.length > 1 && /^(?:winner|finalist|semi-?finalist|runner[- ]?up|champion|(?:1st|2nd|3rd|first|second|third)(?: place| prize)?|gold|silver|bronze|(?:国家级?|全国|省部?级?|市级?|校级?|院级?|国际)?(?:特等奖|[一二三]等奖|金奖|银奖|铜奖|冠军|亚军|季军|优秀奖))$/i.test(pieces[0]!)) pieces.splice(0, 2, `${pieces[0]!}, ${pieces[1]!}`);
    // "Sample Design Awards — Silver": the second is which one.
    if (module === 'awards' && pieces.length > 1 && /^(?:finalist|shortlisted|highly commended|gold|silver|bronze|(?:国家级?|全国|省部?级?|市级?|校级?|院级?|国际)?(?:特等奖|[一二三]等奖|金奖|银奖|铜奖|冠军|亚军|季军|优秀奖))$/i.test(pieces[1]!)) pieces.splice(0, 2, /\p{Script=Han}/u.test(pieces[1]!) ? `${pieces[0]!}${pieces[1]!}` : `${pieces[0]!} – ${pieces[1]!}`);
    const issuer = pieces.slice(1).find((p) => ISSUER.test(toSimplified(p)));
    const called = pieces.find((p) => p !== issuer);
    // "AHPRA Registration: NMW0001234567": the number of the paper, not a part of its name.
    const numbered = module === 'certificates' ? /^(.{2,60}?)\s*(?:[:：]|\b(?:no\.?|number)\b[:：]?|(?:证书)?编号[:：]?)\s*([A-Z]{0,5}[-\s]?\d[\dA-Z-]{4,20})$/i.exec(called ?? '') ?? /^(.{2,60}?)\s*[(（]((?!(?:19|20)\d{2}\s*-)[A-Z]{0,5}[-\s]?\d[\dA-Z-]{4,20})[)）]$/i.exec(called ?? '') : null;
    const name = numbered ? numbered[1]! : called;
    // A sentence is said about an award, and is none.
    if (!name || name.length > MAX_NAME || /[。.]$/.test(name)) return [];
    const prefix = `${module}.${n++}`;
    return [
      check(`${prefix}.name`, name, item.line),
      ...(when && !when.monthGuessed ? [check(`${prefix}.date`, when.value, item.line)] : []),
      ...(runsOut && !runsOut.monthGuessed ? [check(`${prefix}.expiryDate`, runsOut.value.slice(0, 7), item.line)] : []),
      ...(module === 'awards' ? levelOf(item.text) : []).map((level) => check(`${prefix}.level`, level, item.line)),
      ...(numbered ? [check(`${prefix}.number`, numbered[2]!, item.line)] : []),
      ...(issuer ? [check(`${prefix}.issuer`, issuer, item.line)] : []),
    ];
  });
}

export const readAwards = (section: number[], all: TextLine[]): DraftField[] => named(section, all, 'awards');
export const readCertificates = (section: number[], all: TextLine[]): DraftField[] => named(section, all, 'certificates');

const AUTHORSHIP = /第[一二三四五]\s*(?:作者|发明人)|共同(?:一作|第一作者)|(?<!第)[一二三]作|通讯作者|\b(?:first|second|third|co-?first|corresponding) author\b/i;
const NUMBER = /\bZL\s?\d[\dX.]{6,}|\bCN\s?\d[\dA-Z.]{6,}|\b10\.\d{4,9}\/\S+/i;

/** 周小野，李某. 一种低功耗传感电路[J]. 电子技术, 2023. */
const GB_CITATION = /^(.{2,120}?)[.．]\s*([^\[\]]{4,200}?)\s*\[(J|C|D|M|P|N)(?:\/OL)?\]\s*[.．,，]?\s*(?:\/\/\s*)?([^,，.．\d]{2,80})?/;
/** Finch, N., & Reed, T. (2023). A map of tides. Journal of Maps, 12(3), 1–9. */
const APA_CITATION = /^(.{3,160}?)\s*\((?:19|20)\d{2}[^)]{0,12}\)\.\s*([^.]{8,240})\.\s*([^,.]{3,120})?/;

/** Li M., Wang X. A Faster Snapshot. EuroDemo 2025: names with initials, a title, and where it came out. */
const PLAIN_CITATION = /^(?:\p{Lu}[\p{L}'’-]+,?\s+(?:\p{Lu}\.?-?){1,3}[*#†‡]{0,2}(?:\s*[,;，；]|\s+(?:and|&))?\s+){1,12}(?:et al\.?,?\s+)?(?=\p{Lu}[\p{L}\d-]*\s)([^.\[\]()]{8,240})\.\s+(\p{Lu}[^.,，\[\]]{2,80})(?:[.,，].{0,120})?$/u;

/** Zhou Example, Sample Li. Sparse Maps for Fast Planning. ICEX 2025: names in full, a title and where it came out. */
const NAMED = String.raw`(?:\p{Lu}\.|\p{Lu}[\p{L}'’-]+)(?: (?:\p{Lu}\.|\p{Lu}[\p{L}'’-]+)){1,2}[*#†‡]{0,2}`;
/** Longer than any one citation, and a reason to try no pattern on it. */
const MAX_CITATION = 600;
const FULL_NAMES_CITATION = new RegExp(String.raw`^${NAMED}(?:(?:, (?:and |& )?| and | & )${NAMED}){0,30}\. ([^.\[\]]{8,200})\. (\p{Lu}[^.\[\]]{2,80}?)(?:,? (?:19|20)\d{2}\b.*)?\.?$`, 'u');

/** 梁思衡，周某某. 固态电池综述. 示例学报, 2022, 40(3): 1-12, with no [J]. */
const ZH_CITATION = /^(?:\p{Script=Han}{2,4}[*#]?\s*[,，、]\s*){0,12}(?:\p{Script=Han}{2,4}[*#]?|等)\s*[.．]\s*([^.．\[\]《》]{4,120})[.．]\s*([^,，.．\d\[\]]{2,60})[,，]\s*(?:19|20)\d{2}/u;

function citationIn(text: string): Record<'title' | 'kind' | 'venue' | 'authorship', string | undefined> | null {
  const plain = PLAIN_CITATION.exec(text.trim());
  if (plain) return { title: plain[1]!.trim(), kind: 'paper', venue: plain[2]!.replace(/\s*[,，]\s*(?:19|20)\d{2}\b.*$/, '').replace(/\s*[,，]\s*第.{1,4}作者.*$/, '').trim(), authorship: AUTHORSHIP.exec(text)?.[0] };
  const named = text.length <= MAX_CITATION ? FULL_NAMES_CITATION.exec(text.trim()) : null;
  if (named && named[1]!.trim().split(/\s+/).length >= 3) return { title: named[1]!.trim(), kind: 'paper', venue: named[2]!.trim(), authorship: AUTHORSHIP.exec(text)?.[0] };
  const zh = ZH_CITATION.exec(text.trim());
  if (zh) return { title: zh[1]!.trim(), kind: 'paper', venue: zh[2]!.trim(), authorship: AUTHORSHIP.exec(text)?.[0] };
  const gb = GB_CITATION.exec(text.trim());
  const apa = gb ? null : APA_CITATION.exec(text.trim());
  const m = gb ?? apa;
  if (!m) return null;
  return {
    title: m[2]!.trim(),
    kind: gb?.[3] === 'P' ? 'patent' : gb && !/[JCN]/.test(gb[3]!) ? undefined : 'paper',
    venue: (gb ? gb[4] : apa![3])?.trim() || undefined,
    authorship: AUTHORSHIP.exec(text)?.[0],
  };
}

/** Papers, patents and registered software: the title in its marks, or the whole line when it has none. */
export function readPapers(section: number[], all: TextLine[]): DraftField[] {
  return itemsOf(section, all).flatMap((item, n) => {
    const range = findDateRange(item.text);
    const when = range ? null : findDate(item.text);
    const cited = citationIn(item.text);
    // [P]. 中国专利: CN…, 2025-03-01: its number and its day, and no journal.
    if (cited?.kind === 'patent') {
      const number = NUMBER.exec(item.text)?.[0]?.replace(/[.,;]$/, '');
      const day = findDate(item.text.replace(number ?? '', ' '));
      return Object.entries({ ...cited, venue: undefined, number, date: day && !day.monthGuessed ? day.value : undefined }).flatMap(([key, value]) => (value ? [check(`papers.${n}.${key}`, value, item.line)] : []));
    }
    if (cited) return Object.entries(cited).flatMap(([key, value]) => (value ? [check(`papers.${n}.${key}`, value, item.line)] : []));
    const quoted = /《([^》]{4,200})》|[“"]([^”"]{8,200})[”"]/.exec(item.text);
    // 一种压缩方法，发明专利，申请号 CN…: what kind it is and its number are read below.
    const title = quoted?.[1] ?? quoted?.[2] ?? tidy(tidy((when?.rest ?? item.text).replace(AUTHORSHIP, ' ').replace(NUMBER, ' ').replace(/[(（]\s*(?:(?:发明|实用新型|外观设计)(?:专利)?)?[\s,，、]*[)）]/g, ' ')).replace(/(?<=.{4})\s*[,，|｜(（]\s*(?:(?:国家)?(?:发明|实用新型|外观设计)?专利|软件著作权?|软著|申请号|专利号|公开号|授权号|登记号|patent (?:no|number|application))(?!.*的).*$/i, ''));
    if (!title || title.length > MAX_TITLE) return [];
    const words = toSimplified(item.text);
    const kind = /软件著作|软著|software copyright/i.test(words) ? 'software_copyright' : /专利|\bpatent\b/i.test(words) ? 'patent' : quoted ? 'paper' : undefined;
    const extra: [string, string | undefined][] = [
      ['kind', kind],
      ['date', when && !when.monthGuessed ? when.value : undefined],
      ['authorship', AUTHORSHIP.exec(item.text)?.[0]],
      ['number', NUMBER.exec(item.text)?.[0]?.replace(/[.,;]$/, '')],
    ];
    return [check(`papers.${n}.title`, title, item.line), ...extra.flatMap(([key, value]) => (value ? [check(`papers.${n}.${key}`, value, item.line)] : []))];
  });
}
