// Questions a resume answers without the applicant having written that answer: "Do you have experience with Python?",
// "How many years of SQL experience do you have?", "Are you fluent in Mandarin?", "Do you have a bachelor's degree or
// higher?", 是否熟练使用 Excel. Only a clear yes, a number that is written down, or a no the resume states; anything else
// is left to the applicant. Pure.
import type { Resume } from '../schema';
import type { FieldKey } from '../schema/fieldKeys';
import { countryName } from '../dictionary/countries';
import { answerDay, dayAsked, type Weekday } from '../editor/week';
import { rightsCountry } from './rightsCountry';

export type AskedOfResume =
  | { key: 'skills.asked'; names: string[]; years: number | null }
  | { key: 'skills.askedYears'; name: string }
  | { key: 'languages.asked'; language: string; fluent: boolean }
  | { key: 'languages.asked'; test: 'cet4' | 'cet6' }
  | { key: 'education.asked'; rank: number; field: string }
  | { key: 'education.asked'; elite: 'p985' | 'p211' }
  | { key: 'education.asked'; doneBy: Deadline | 'today' }
  | { key: 'education.asked'; classOf: number }
  | { key: 'jobIntention.asked'; startBy: Deadline }
  | { key: 'jobIntention.asked'; freeOn: Weekday }
  | { key: 'jobIntention.dayTime'; day: Weekday; part: 'times' | 'from' | 'to' }
  | { key: 'certificates.asked'; words: string[] }
  | { key: 'basics.asked'; status: 'party' | 'married' | 'au_nz_citizen' };

/** The first and last day a question's date covers, and whether it says "by" it (到该日期前) or "in" it. */
export type Deadline = { first: string; last: string; before: boolean };

export const ASKED_OF_RESUME: ReadonlySet<FieldKey> = new Set(['basics.asked', 'skills.asked', 'skills.askedYears', 'languages.asked', 'education.asked', 'jobIntention.asked', 'jobIntention.dayTime', 'certificates.asked']);

const tidy = (text: string): string =>
  text.normalize('NFKC').replace(/[*＊]\s*$/, '').replace(/^\s*\d{1,2}[.、)]\s*/, '').replace(/\s+/g, ' ').replace(/[’]/g, "'").replace(/\s*[(（](?:required|optional|必填|选填)[)）]\s*$/i, '').trim();

// ---- languages -------------------------------------------------------------------------------------------------------

const LANGUAGES: readonly (readonly [string, RegExp])[] = [
  ['yue', /^(?:粤语|广东话|白话|cantonese)$/i],
  ['zh', /^(?:普通话|中文|汉语|国语|华语|mandarin|mandarin chinese|chinese|chinese \(mandarin\)|putonghua)$/i],
  ['en', /^(?:英语|英文|english)$/i],
  ['ja', /^(?:日语|日文|日本语|japanese)$/i],
  ['ko', /^(?:韩语|韩文|韩国语|korean)$/i],
  ['fr', /^(?:法语|法文|french)$/i],
  ['de', /^(?:德语|德文|german)$/i],
  ['es', /^(?:西班牙语|西班牙文|spanish)$/i],
  ['pt', /^(?:葡萄牙语|portuguese)$/i],
  ['it', /^(?:意大利语|italian)$/i],
  ['ru', /^(?:俄语|俄文|russian)$/i],
  ['ar', /^(?:阿拉伯语|arabic)$/i],
  ['hi', /^(?:印地语|hindi)$/i],
  ['vi', /^(?:越南语|vietnamese)$/i],
  ['th', /^(?:泰语|thai)$/i],
  ['id', /^(?:印尼语|印度尼西亚语|indonesian|bahasa indonesia)$/i],
];
const languageOf = (name: string): string | null => LANGUAGES.find(([, re]) => re.test(name.trim()))?.[0] ?? null;

/** The code of a spoken language by any of its names, or null. */
export const spokenLanguage = (name: string): string | null => languageOf(name);

const IN_TEXT = /粤语|广东话|普通话|中文|汉语|国语|英语|英文|日语|日文|韩语|韩文|法语|德语|西班牙语|葡萄牙语|意大利语|俄语|阿拉伯语|印地语|越南语|泰语|印尼语|\b(?:cantonese|mandarin|chinese|english|japanese|korean|french|german|spanish|portuguese|italian|russian|arabic|hindi|vietnamese|thai|indonesian)\b/gi;

/** The spoken languages a sentence names, each once. */
export function spokenLanguageIn(text: string): { code: string; name: string }[] {
  const out = new Map<string, string>();
  for (const [name] of text.matchAll(IN_TEXT)) {
    const code = languageOf(name);
    if (code && !out.has(code)) out.set(code, name);
  }
  return [...out].map(([code, name]) => ({ code, name }));
}

const SPEAKS_EN = /^(?:(?:do|can) you (?:speak|communicate in|read and write|speak and write|read|write)|are you (?:(fluent|proficient|bilingual|native)|conversational|able to (?:speak|communicate in)))(?: in)?( fluent)? ([a-z ()]{4,24}?)( fluently)?(?: and english)?\s*\?*$/i;
const SPEAKS_ZH = /^(?:你|您)?(?:是否|能否|可否|会不会)(?:能够|可以)?(流利|熟练)?(?:地)?(?:会说|会讲|会|能说|能讲|说|讲|使用|掌握|精通|用)(流利的?)?(\p{Script=Han}{2,6}?)(?:进行)?(?:交流|沟通|工作)?(?:吗)?\s*[?？]*$/u;

// ---- degrees ---------------------------------------------------------------------------------------------------------

const RANKS: Readonly<Record<string, number>> = { high_school: 1, associate: 2, bachelor: 3, master: 4, phd: 5 };
const degreeRank = (words: string): number | null =>
  /ph\.?\s?d|doctor|博士/i.test(words) ? 5 : /master|硕士|研究生/i.test(words) ? 4 : /bachelor|undergraduate|本科|学士/i.test(words) ? 3 : /associate|大专|专科/i.test(words) ? 2 : /high school|year 12|高中/i.test(words) ? 1 : null;
const DEGREE_EN = /^(?:do you (?:currently )?(?:have|hold|possess)|have you (?:completed|obtained|earned|received))(?: at least)?(?: an?)? ?((?:bachelor|master|associate|undergraduate|doctor(?:al|ate)?|ph\.?d|high school)(?:'?s|s')?)(?: (?:degree|diploma|qualification))?( or (?:higher|above|equivalent|higher degree))?(?: (?:in|of) ([^?]{3,60}))?( or (?:higher|above|equivalent))?\s*\?*$/i;
const DEGREE_ZH = /^(?:是否|有无)(?:具有|具备|拥有|获得|取得|持有|为)?(?:国家承认的|全日制)?(大专|专科|本科|学士|硕士(?:研究生)?|研究生|博士(?:研究生)?|高中)(及以上|或以上|以上)?(?:学历|学位)?(?:及以上|或以上)?(?:学历|学位)?\s*[?？]*$/;

// ---- dates a question names -------------------------------------------------------------------------------------------

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const DATE_EN = `(?:the )?(?:(?:end|start|beginning) of )?(?:\\d{1,2}(?:st|nd|rd|th)?(?: of)? ${MONTH},? \\d{4}|${MONTH}(?: \\d{1,2}(?:st|nd|rd|th)?)?,? \\d{4}|\\d{4}-\\d{1,2}(?:-\\d{1,2})?)`;
const DATE_ZH = '20\\d{2}\\s*(?:年|[-./])\\s*\\d{1,2}(?:\\s*(?:月|[-./])\\s*(?:\\d{1,2}\\s*日?)?)?';

/** The days a written date covers, a whole month when it names no day. */
function daysOf(words: string): { first: string; last: string } | null {
  const year = Number(/20\d{2}/.exec(words)?.[0]);
  const rest = words.replace(/20\d{2}/, ' ');
  const named = /[a-z]{3,}/gi.exec(rest.replace(/\b(?:the|end|start|beginning|of)\b/gi, ' '))?.[0].slice(0, 3).toLowerCase();
  const figures = (rest.match(/\d{1,2}/g) ?? []).map(Number);
  const month = named ? MONTHS.indexOf(named) + 1 : (figures.shift() ?? 0);
  const day = figures[0];
  if (!year || month < 1 || month > 12 || (day !== undefined && (day < 1 || day > 31))) return null;
  const at = (d: number) => `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const end = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day !== undefined) return { first: at(day), last: at(day) };
  if (/\bend of\b/i.test(words)) return { first: at(end), last: at(end) };
  return /\b(?:start|beginning) of\b/i.test(words) ? { first: at(1), last: at(1) } : { first: at(1), last: at(end) };
}

const START_EN = new RegExp(`^(?:(?:are|will|would) you (?:be )?(?:available|able|free|ready)(?: and (?:able|willing))? to|can you|could you) (?:start|commence|begin|join)(?: (?:work|working|employment|full[- ]time(?: (?:work|employment))?|with us|the (?:role|program|programme|position|internship|job)|in the (?:role|position)))? (in|by|on|from|before)(?: early| mid| late)? (${DATE_EN})\\s*\\?*$`, 'i');
const DONE_EN = new RegExp(`^will you (?:have )?(?:be )?(?:complete|completed|finish|finished|graduate|graduated)(?: (?:from )?(?:your |all |the )*(?:current |undergraduate |university |bachelor'?s? |master'?s? )*(?:degree|studies|course|coursework|university|qualification|program|programme)(?: requirements)?)? (in|by|on|before) (${DATE_EN})\\s*\\?*$`, 'i');
const START_ZH = new RegExp(`^(?:您|你)?(?:是否|能否|可否)(?:能够|可以|能|可)?(?:在|于)?(${DATE_ZH})(?:之?(前)|以(前)|内)?(?:正式)?(?:到岗|入职|上岗|报到|开始(?:工作|实习))\\s*[?？]*$`);
const DONE_ZH = new RegExp(`^(?:您|你)?(?:是否|能否|可否)(?:能够|可以|能|可)?(?:在|于)?(${DATE_ZH})(?:之?(前)|以(前)|内)?(?:正常|顺利|按时)?(?:毕业|取得(?:毕业证书?|学位证书?|毕业证书?(?:和|及|、)学位证书?))\\s*[?？]*$`);

function deadlineIn(text: string, en: RegExp, zh: RegExp): Deadline | null {
  const e = en.exec(text);
  const z = e ? null : zh.exec(text);
  const days = e ? daysOf(e[2]!) : z ? daysOf(z[1]!) : null;
  return days && { ...days, before: e ? /by|before/i.test(e[1]!) : Boolean(z![2] ?? z![3]) };
}

/** Yes on or before the first day, no after the last. Between the two "in" is a yes, and "by" could mean either. */
function inTime(day: string, by: Deadline): boolean | null {
  const at = day.length === 7 ? `${day}-01` : day;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(at)) return null;
  if (at <= by.first || (!by.before && at <= by.last)) return true;
  return at > by.last ? false : null;
}

// ---- a status the resume holds ---------------------------------------------------------------------------------------

const PARTY = /^(?:您|你)?是否(?:为|是)?(?:中共)?(?:正式)?党员\s*[?？]*$/;
const MARRIED = /^(?:(?:您|你)?是否(?:已婚|已经结婚)|are you (?:currently )?married)\s*[?？]*$/i;
const GRADUATED = /^(?:(?:did|have) you graduated?(?: (?:from )?(?:your |this )?(?:degree|course|university|college|program|school))?|graduated|(?:您|你)?是否(?:已经?)?毕业)\s*[?？]*$/i;
/** 是否为2027届毕业生. With 应届 in it the question is about a status, which the applicant may have set. */
const CLASS_OF = /^(?:您|你)?是否(?:为|是|属于)?\s*(20\d{2})\s*届(?:高校)?(?:毕业生|毕业|学生)?\s*[?？]*$|^are you (?:an? )?(?:member of the )?(?:class of )?(20\d{2})(?: graduate| graduating student)?\s*\?*$/i;
const AU_NZ = /^are you an? (?:(?:australian|new zealand|nz) (?:or|\/) (?:an? )?(?:australian|new zealand|nz) citizen|citizen of (?:australia|new zealand) or (?:australia|new zealand))\s*\?*$/i;
const CET = /^(?:您|你)?(?:是否(?:已)?(?:通过|过了?))?(?:大学)?(?:英语|CET[-\s]?)?(四级|六级|[46])(?:考试)?(?:是否(?:已)?通过)?\s*[?？]*$/i;
const ELITE = /^(?:您|你)?(?:毕业院校|本科院校|学校|院校)?是否(?:为|是|毕业于)?\s*(985|211)(?:\s*(?:院校|高校|学校|大学|工程))?\s*[?？]*$/;

// ---- skills ----------------------------------------------------------------------------------------------------------

const YEARS_EN = [
  /^how many years(?:'|s')? (?:of )?(?:(?:hands-on|professional|work|working|commercial|relevant|industry) )*experience do you have (?:in|with|using|of|working with) ([^?]{1,40}?)\s*\?*$/i,
  /^how many years(?:'|s')? (?:of )?([^?]{1,40}?) experience do you have\s*\?*$/i,
  /^how many years have you (?:used|worked with|been using|been working with) ([^?]{1,40}?)\s*\?*$/i,
  /^(?:number of )?years(?:'|s')? (?:of )?experience (?:in|with|using) ([^?]{1,40}?)\s*\?*$/i,
];
const YEARS_ZH = [/^(?:你|您)?(?:有|具有)?(?:几年|多少年)(?:的)?([^?？]{1,20}?)(?:使用|开发|相关|工作)?经验\s*[?？]*$/, /^([A-Za-z][A-Za-z0-9+#. ]{0,20}?)\s*(?:使用|开发|工作)?(?:经验)?年限$/];
const HAS_EN = [
  /^do you have (?:(?:any|some|prior|previous|hands-on|professional|commercial|working|practical|strong|good|proven) )*(?:(?:at least |a minimum of )?(\d{1,2})\+? (?:or more )?years?(?:'|s')? (?:of )?)?(?:(?:hands-on|professional|commercial|working|practical) )*(?:experience|knowledge|proficiency|skills?|familiarity) (?:in|with|of|using|working with|working in) ([^?]{1,60}?)\s*\?*$/i,
  /^do you have (?:(?:any|some|prior|previous) )*()([^?]{2,40}?) experience\s*\?*$/i,
  /^are you (?:experienced|proficient|familiar|skilled|competent) (?:in|with|at|using)() ([^?]{1,60}?)\s*\?*$/i,
  /^have you (?:ever )?(?:used|worked with)() ([^?]{1,60}?)(?: before)?\s*\?*$/i,
];
const HAS_ZH = /^(?:你|您)?(?:是否|有无|有没有)(?:能够|可以)?(?:熟练|能)?(?:有|具有|具备|熟悉|熟练使用|熟练掌握|掌握|会使用|会用|使用过|使用|精通|了解|会)([^?？]{1,30}?)(?:的)?(?:使用|开发|相关|工作)?(?:经验|技能|能力|软件|语言)?(?:吗)?\s*[?？]*$/;

/** Words of a count of all the years worked, which name no skill. */
const NO_SKILL = /^(?:of|work|working|professional|relevant|related|industry|total|overall|full[- ]time|paid|similar|this|the|management|leadership|工作|相关|行业|从业|实习)\b/i;
const splitNames = (words: string): string[] =>
  words
    .split(/\s*(?:,|、|，|\/|\bor\b|或者|或)\s*/i)
    .map((w) => w.replace(/^(?:either|the)\s+/i, '').trim())
    .filter(Boolean);

export function askedOfResume(label: string): AskedOfResume | null {
  const text = tidy(label);
  if (text.length < 4 || text.length > 140) return null;
  const degree = DEGREE_EN.exec(text);
  if (degree) {
    const rank = degreeRank(degree[1]!);
    return rank === null ? null : { key: 'education.asked', rank, field: (degree[3] ?? '').trim() };
  }
  const degreeZh = DEGREE_ZH.exec(text);
  if (degreeZh) return { key: 'education.asked', rank: degreeRank(degreeZh[1]!)!, field: '' };
  if (PARTY.test(text)) return { key: 'basics.asked', status: 'party' };
  if (MARRIED.test(text)) return { key: 'basics.asked', status: 'married' };
  if (AU_NZ.test(text)) return { key: 'basics.asked', status: 'au_nz_citizen' };
  const day = dayAsked(text);
  if (day) return day.part === 'free' ? { key: 'jobIntention.asked', freeOn: day.day } : { key: 'jobIntention.dayTime', day: day.day, part: day.part };
  const startBy = deadlineIn(text, START_EN, START_ZH);
  if (startBy) return { key: 'jobIntention.asked', startBy };
  const doneBy = deadlineIn(text, DONE_EN, DONE_ZH);
  if (doneBy) return { key: 'education.asked', doneBy };
  if (GRADUATED.test(text)) return { key: 'education.asked', doneBy: 'today' };
  const classOf = CLASS_OF.exec(text);
  if (classOf) return { key: 'education.asked', classOf: Number(classOf[1] ?? classOf[2]) };
  const cet = CET.exec(text);
  if (cet) return { key: 'languages.asked', test: /四|4/.test(cet[1]!) ? 'cet4' : 'cet6' };
  const elite = ELITE.exec(text);
  if (elite) return { key: 'education.asked', elite: elite[1] === '985' ? 'p985' : 'p211' };

  const speaks = SPEAKS_EN.exec(text);
  const spoken = speaks ? languageOf(speaks[3]!) : null;
  if (speaks && spoken) return { key: 'languages.asked', language: spoken, fluent: Boolean(speaks[1] ?? speaks[2] ?? speaks[4]) };
  const speaksZh = SPEAKS_ZH.exec(text);
  const spokenZh = speaksZh ? languageOf(speaksZh[3]!) : null;
  if (speaksZh && spokenZh) return { key: 'languages.asked', language: spokenZh, fluent: Boolean(speaksZh[1] ?? speaksZh[2]) || /精通|熟练/.test(text) };

  const paper = certificateHeld(text);
  if (paper) return paper;

  for (const re of [...YEARS_EN, ...YEARS_ZH]) {
    const name = re.exec(text)?.[1]?.trim();
    if (name && !NO_SKILL.test(name) && splitNames(name).length === 1) return { key: 'skills.askedYears', name };
  }
  for (const re of HAS_EN) {
    const m = re.exec(text);
    // "Java and Kotlin" is one question about two: only a resume with both would say yes, and that is left to the applicant.
    if (m && !NO_SKILL.test(m[2]!) && !/\band\b|&/i.test(m[2]!)) return { key: 'skills.asked', names: splitNames(m[2]!), years: m[1] ? Number(m[1]) : null };
  }
  const zh = HAS_ZH.exec(text);
  if (zh && !/[和与及]/.test(zh[1]!)) {
    const names = splitNames(zh[1]!);
    // Chinese has no space to tell a tool from the rest of the question, so only names in Latin letters count.
    if (names.length > 0 && names.every((n) => /^[A-Za-z][A-Za-z0-9+#. ]*$/.test(n))) return { key: 'skills.asked', names, years: null };
  }
  return null;
}

// ---- certificates ----------------------------------------------------------------------------------------------------

const PAPER_EN = '(?:certificates?|certifications?|licen[cs]e|accreditation|registration|ticket|card)';
const HOLDS_EN = new RegExp(`^(?:do you (?:currently )?(?:have|hold|possess)|are you the holder of|have you (?:got|obtained|completed))(?: (?:an?|the|your))?(?: (?:current|valid|up[- ]to[- ]date))*(?: (?:an?|the|your))? ([^?]{2,48}? ${PAPER_EN})(?: \\([^()]{1,30}\\))?\\s*\\?*$`, 'i');
const HOLDS_ZH = /^(?:您|你)?(?:是否|有无|有没有)(?:已经?)?(?:持有|具有|具备|取得|获得|拥有|考取|有)?(?:有效的?)?(\p{Script=Han}{2,14}(?:资格证书?|证书|证))\s*[?？]*$/u;
/** With a question of their own, or no certificate at all. */
const OTHER_PAPERS = /driv|first aid|white card|construction|forklift|security|gambling|\brcg\b|\brsa\b|responsible service|children|wwcc|blue card|police|birth|marriage|health care|credit|student|medicare|identity|vehicle|car registration|需要|签证|办理|愿意|提供|急救|驾驶|驾照|毕业|学位|学历|身份|居住|暂住|无犯罪|离职|残疾|健康|结婚|学生|军官|退伍|相关|职业资格证|上述|以上/i;
const PAPER_WORDS = /^(?:certificates?|certifications?|certified|licen[cs]e|accreditation|registration|ticket|relevant|appropriate|professional|industry|required|any|a|an|the|in|of|and|or|for)$/i;
const wordsOf = (name: string): string[] => name.normalize('NFKC').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w && !PAPER_WORDS.test(w));
const hanCore = (name: string): string => name.normalize('NFKC').replace(/\s+/g, '').replace(/资格|执业|职业|证书|证/g, '');

function certificateHeld(text: string): AskedOfResume | null {
  const en = HOLDS_EN.exec(text)?.[1];
  const zh = en ? undefined : HOLDS_ZH.exec(text)?.[1];
  if (!(en ?? zh) || OTHER_PAPERS.test((en ?? zh)!)) return null;
  const words = en ? wordsOf(en) : [hanCore(zh!)].filter((w) => w.length >= 2);
  return words.length > 0 && !(en && words.join('').length < 3) ? { key: 'certificates.asked', words } : null;
}

// ---- the answers -----------------------------------------------------------------------------------------------------

/** The mark that counts as a pass since 2005. */
const CET_PASS = 425;

const skillKey = (name: string): string =>
  name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\b(?:microsoft|ms|adobe|google|apache|programming|language|software)\b/g, '')
    .replace(/(?:\.?js)$/, '')
    .replace(/[\s._-]+/g, '')
    .trim();

function skillNamed(resume: Resume, name: string): { index: number; years: number | null } | null {
  const wanted = skillKey(name);
  if (!wanted) return null;
  for (const [index, s] of resume.skills.entries()) {
    // One line of a resume often holds several: "Python / SQL / Excel".
    const parts = [s.name, ...s.name.split(/[,，、/;；|]|\s{2,}/)].map(skillKey);
    if (parts.includes(wanted)) return { index, years: parts[0] === wanted ? s.years : null };
  }
  return null;
}

/** `today` is a local YYYY-MM-DD. Null: the resume does not say. */
export function answerFromResume(asked: AskedOfResume, resume: Resume, today: string): { raw: boolean | number | string; source: string } | null {
  switch (asked.key) {
    case 'skills.askedYears': {
      const skill = skillNamed(resume, asked.name);
      return skill?.years != null ? { raw: skill.years, source: `skills[${skill.index}].years` } : null;
    }
    case 'skills.asked': {
      for (const name of asked.names) {
        const skill = skillNamed(resume, name);
        if (!skill) continue;
        if (asked.years === null) return { raw: true, source: `skills[${skill.index}].name` };
        // Of several names, a no takes knowing them all.
        if (skill.years != null && (skill.years >= asked.years || asked.names.length === 1)) return { raw: skill.years >= asked.years, source: `skills[${skill.index}].years` };
      }
      return null;
    }
    case 'basics.asked': {
      const { politicalStatus, maritalStatus } = resume.basics;
      if (asked.status === 'au_nz_citizen') {
        const own = resume.workRights.status === 'citizen' ? rightsCountry(resume) : countryName(resume.basics.nationality);
        // Anyone else may hold a second nationality the resume does not name.
        return own === 'Australia' || own === 'New Zealand' ? { raw: true, source: resume.workRights.status === 'citizen' ? 'workRights.status' : 'basics.nationality' } : null;
      }
      if (asked.status === 'married') return maritalStatus && maritalStatus !== 'other' ? { raw: maritalStatus === 'married', source: 'basics.maritalStatus' } : null;
      // On probation: some forms count that as a yes and some do not.
      return politicalStatus && politicalStatus !== 'other' && politicalStatus !== 'probationary_party_member' ? { raw: politicalStatus === 'party_member', source: 'basics.politicalStatus' } : null;
    }
    case 'languages.asked': {
      if ('test' in asked) {
        for (const [i, l] of resume.languages.entries()) {
          for (const x of l.tests) if (x.test === asked.test && Number(x.score) >= CET_PASS) return { raw: true, source: `languages[${i}].tests` };
          const named = asked.test === 'cet4' ? /四级|CET[-\s]?4/i : /六级|CET[-\s]?6/i;
          if (named.test(l.certificate) && Number(l.score) >= CET_PASS) return { raw: true, source: `languages[${i}].score` };
          // The sixth level is open only to those who passed the fourth.
          if (asked.test === 'cet4' && l.tests.some((x) => x.test === 'cet6' && Number(x.score) > 0)) return { raw: true, source: `languages[${i}].tests` };
        }
        return null;
      }
      const index = resume.languages.findIndex((l) => languageOf(l.language) === asked.language);
      const level = resume.languages[index]?.proficiency;
      if (!level || level === 'basic') return null;
      return !asked.fluent || level === 'native' || level === 'fluent' ? { raw: true, source: `languages[${index}].proficiency` } : null;
    }
    case 'certificates.asked': {
      // Only a yes: a certificate the resume leaves out may be held all the same.
      const index = resume.certificates.findIndex((c) => {
        if (c.expiryDate && c.expiryDate.slice(0, 10) < today.slice(0, c.expiryDate.length)) return false;
        const own = new Set(wordsOf(c.name));
        const han = hanCore(c.name);
        return asked.words.every((w) => own.has(w) || (/\p{Script=Han}/u.test(w) && han.includes(w)));
      });
      return index < 0 ? null : { raw: true, source: `certificates[${index}].name` };
    }
    case 'jobIntention.dayTime': {
      const times = answerDay(resume.jobIntention.week, asked, resume.locale === 'zh-CN' ? 'zh' : 'en');
      return times === null ? null : { raw: times, source: 'jobIntention.week' };
    }
    case 'jobIntention.asked': {
      if ('freeOn' in asked) {
        const free = answerDay(resume.jobIntention.week, { day: asked.freeOn, part: 'free' }, 'en');
        return typeof free === 'boolean' ? { raw: free, source: 'jobIntention.week' } : null;
      }
      const yes = resume.jobIntention.availableFrom ? inTime(resume.jobIntention.availableFrom, asked.startBy) : null;
      return yes === null ? null : { raw: yes, source: 'jobIntention.availableFrom' };
    }
    case 'education.asked': {
      if ('doneBy' in asked) {
        // The degree being studied for, or the last one: the latest to end. One with no end may be later still.
        const rows = resume.education.map((e, index) => ({ index, end: e.endDate ?? '' }));
        if (rows.length === 0 || rows.some((r) => !r.end)) return null;
        const last = rows.reduce((a, b) => (b.end > a.end ? b : a));
        // No is left to the applicant: the box may be about an earlier school.
        if (asked.doneBy === 'today') return last.end <= today ? { raw: true, source: `education[${last.index}].endDate` } : null;
        const yes = inTime(last.end, asked.doneBy);
        return yes === null ? null : { raw: yes, source: `education[${last.index}].endDate` };
      }
      if ('classOf' in asked) {
        const ends = resume.education.map((e, index) => ({ index, end: e.endDate ?? '' }));
        if (ends.length === 0 || ends.some((r) => !r.end)) return null;
        const last = ends.reduce((a, b) => (b.end > a.end ? b : a));
        const [year, month] = [Number(last.end.slice(0, 4)), Number(last.end.slice(5, 7))];
        // A class runs from September to August; who ends in between two is not always counted the same way.
        const yes = month > 8 && (asked.classOf === year || asked.classOf === year + 1) ? null : year === asked.classOf;
        return yes === null ? null : { raw: yes, source: `education[${last.index}].endDate` };
      }
      if ('elite' in asked) {
        // Asked of the school, so of the first degree: with several schools, only when all of them say the same.
        const types = resume.education.filter((e) => e.degree !== 'high_school').map((e) => e.schoolType);
        const says = types.map((s) => (s === 'p985' ? true : s === 'p211' ? asked.elite === 'p211' : s === 'overseas' ? false : null));
        return says.length > 0 && says.every((x) => x !== null && x === says[0]) ? { raw: says[0]!, source: 'education[0].schoolType' } : null;
      }
      const all = resume.education.map((e, index) => ({ index, rank: RANKS[e.degree ?? ''] ?? 0, major: `${e.major} ${e.minor}`.toLowerCase(), done: !e.current && Boolean(e.endDate) && e.endDate! <= today }));
      if (all.length === 0 || all.some((e) => e.rank === 0)) return null;
      const field = asked.field.toLowerCase().replace(/\s*(?:or (?:a )?(?:related|similar|relevant).*|degree|discipline|field)$/, '').trim();
      const held = all.find((e) => e.done && e.rank >= asked.rank && (!field || e.major.includes(field)));
      if (held) return { raw: true, source: `education[${held.index}].degree` };
      // Still studying for it, or another subject that may count: theirs to say.
      return !field && all.every((e) => e.rank < asked.rank) ? { raw: false, source: 'education.degree' } : null;
    }
  }
}
