// The rest of what a job asks for beside the resume: the subject studied, the school, marks and rank, days a week and
// months of an internship, a spoken language, a visa, an age, and arrangements such as travel or shifts. Each reader takes
// one sentence and gives what it asks and what the resume says; nothing is guessed, so "unknown" is a common answer. Pure.
import { termIn } from '../dictionary/terms';
import { spokenLanguage, spokenLanguageIn } from '../engine/askedOfResume';
import { daysIn, daysNamed, spansOf } from '../editor/week';
import type { Resume } from '../schema';
import type { Condition } from './conditions';

/** Without the sentence and its softness, which the caller knows. `at` is where in the sentence it was found. */
export type Asked = Omit<Condition, 'said' | 'soft'> & { at: number };

const ZH_DIGIT: Record<string, number> = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
const count = (word: string): number => ZH_DIGIT[word.toLowerCase()] ?? Number(word);

// ---- the subject -----------------------------------------------------------------------------------------------------

const SUBJECT_ZH = /(?:学|工程|技术|科学|管理|设计|金融|会计|统计|计算机|数学|法律|经济|英语|日语|中文|新闻|传播|传媒|营销|软件|电子|通信|自动化|机械|材料|化工|医药|护理|物理|建筑|土木|艺术|美术|动画|心理|教育|人力资源|财务|审计|税务|贸易|物流|供应链|信息安全|人工智能|理工|文科|工科|理科|商科)$/;
const NOT_A_SUBJECT = /学历|学位|以上|以下|学士|硕士|博士|本科|专科|大学|学校|院校|入学|能力|经验|经历|优先|不限|同学|留学|届|毕业|年级|岗位/;
const trimSubject = (word: string): string => word.replace(/^(?:专业要求|所学专业|专业|要求|具有|具备|统招|全日制|及|和|与|或|如|包括)+[:：]?/, '').replace(/(?:等|相关|类|方向|背景|专业)+$/, '').trim();

function subjectsZh(said: string): { names: string[]; related: boolean; at: number } | null {
  const at = said.search(/专业|背景/);
  if (at < 0 || /专业不限|不限专业|专业(?:知识|技能|能力|排名|成绩|课|证书|素养|[一二三四五六七八九十]?级)/.test(said)) return null;
  const names = said
    .split(/[、,，/()（）]|或者|或|和|及(?!以)|与(?!技术|工程|科学|管理|应用|贸易|传播|广告|大数据|信息)|[:：]|\s+/)
    .map(trimSubject)
    .filter((w) => /^[\p{Script=Han}A-Z]{2,14}$/u.test(w) && SUBJECT_ZH.test(w) && !NOT_A_SUBJECT.test(w));
  return names.length > 0 ? { names: [...new Set(names)], related: /相关|类|相近|等/.test(said), at } : null;
}

const SUBJECT_EN = /\b(?:degree|bachelor(?:'s|s)?|master(?:'s|s)?|ph\.?d|qualifications?|diploma|major(?:ing|ed)?|studying|studies|background)\b[^.]{0,40}?\b(?:in|of)\s+((?:[A-Z][\w&-]*|and|or|of|&|,|\/|\s|[a-z]+(?= (?:engineering|science|studies)))+)/;

function subjectsEn(said: string): { names: string[]; related: boolean; at: number } | null {
  const m = SUBJECT_EN.exec(said);
  if (!m) return null;
  const names = m[1]!
    .split(/\s*(?:,|\/|\bor\b|\band\b|&)\s*/)
    .map((w) => w.trim())
    .filter((w) => /^[A-Z][A-Za-z -]{2,40}$/.test(w) && w.split(' ').length <= 4 && !/^(?:Australia|China|Year|Bachelor|Master|PhD|University)/.test(w));
  return names.length > 0 ? { names: [...new Set(names)], related: /\b(?:related|similar|relevant|equivalent|comparable|other)\b/i.test(said), at: m.index } : null;
}

const subjectKey = (name: string): string =>
  name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\b(?:and|of|the|applied|studies|science|sciences)\b/g, ' ')
    .replace(/(?:专业|应用|科学|技术|学|类|与|及)/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '');

function major(said: string, resume: Resume): Asked | null {
  const found = subjectsZh(said) ?? subjectsEn(said);
  if (!found) return null;
  const own = resume.education.filter((e) => e.degree !== 'high_school').flatMap((e) => [e.major, e.minor]).map((m) => m.trim()).filter(Boolean);
  const wanted = found.names.map(subjectKey).filter((k) => k.length >= 2);
  // The page may be in the other language from the resume.
  const same = (m: string): boolean => [m, termIn('en', m) ?? '', termIn('zh', m) ?? ''].map(subjectKey).some((k) => k.length >= 2 && wanted.some((w) => k.includes(w) || w.includes(k)));
  const match = own.find(same);
  // A subject near those asked for may do, and which ones are near is the employer's to say.
  return { kind: 'major', asked: found.names.slice(0, 6).join(' / '), has: match ?? own[0] ?? '', state: match ? 'met' : own.length > 0 && !found.related ? 'short' : 'unknown', at: found.at };
}

// ---- the school ------------------------------------------------------------------------------------------------------

function school(said: string, resume: Resume): Asked | null {
  const names = ['985', '211', '双一流'].filter((n) => (n === '双一流' ? said.includes(n) : new RegExp(`(?<!\\d)${n}(?!\\d)`).test(said)));
  if (names.length === 0) return null;
  const types = resume.education.map((e) => e.schoolType).filter((x) => x !== null);
  // Every 985 school is a 211 one, and every 211 one is on the later list.
  const enough = names.includes('双一流') ? ['p985', 'p211', 'double_first_class'] : names.includes('211') ? ['p985', 'p211'] : ['p985'];
  const own = types.find((x) => enough.includes(x)) ?? types[0];
  const state = !own ? 'unknown' : enough.includes(own) ? 'met' : own === 'overseas' ? 'unknown' : 'short';
  return { kind: 'school', asked: names.join(' / '), has: own ?? '', state, at: said.indexOf(names[0]!) };
}

// ---- marks -----------------------------------------------------------------------------------------------------------

const GPA = /(?:GPA|绩点)[^\d\n]{0,14}(\d(?:\.\d{1,2})?)\s*\+?\s*(?:分)?\s*(?:[(（]?\s*(?:\/|out of|满分)\s*(\d(?:\.\d)?)\s*[)）]?)?/i;
const AVERAGE = /(?:\bWAM\b|平均分|均分|average mark|weighted average)[^\d\n]{0,14}(\d{2}(?:\.\d)?)/i;
const AVERAGE_WORD = /\b(high distinction|distinction|credit) (?:grade )?average\b|\bcredit average or (?:higher|above)\b/i;
const SHARE = /(?:排名|成绩|绩点|GPA|专业|年级|班级)?[^\d。,，]{0,8}前\s*(\d{1,2})\s*%|\btop\s*(\d{1,2})\s*(?:%|per ?cent)/i;

/** The degree that counts is the latest one. */
const latest = (resume: Resume) => [...resume.education].filter((e) => e.degree !== 'high_school').sort((a, b) => (b.startDate ?? '').localeCompare(a.startDate ?? ''));

/** 前10%, Top 10% or 3/60, as a share from the top. */
export function rankShare(ranking: string): number | null {
  const text = ranking.normalize('NFKC');
  const place = /(\d{1,4})\s*(?:\/|of|out of)\s*(\d{1,5})/i.exec(text);
  if (place && Number(place[2]) > 0 && Number(place[1]) <= Number(place[2])) return (Number(place[1]) / Number(place[2])) * 100;
  const share = /(?:前|top)\s*(\d{1,2}(?:\.\d+)?)\s*%/i.exec(text);
  return share ? Number(share[1]) : null;
}

function marks(said: string, resume: Resume): Asked[] {
  const out: Asked[] = [];
  const gpa = GPA.exec(said);
  if (gpa) {
    const own = latest(resume).find((e) => e.gpa.trim());
    const [least, scale] = [Number(gpa[1]), gpa[2] ? Number(gpa[2]) : null];
    const [has, ownScale] = [Number(own?.gpa), Number(own?.gpaScale) || null];
    // A mark out of 4 says nothing certain about one out of 7.
    const comparable = own && Number.isFinite(has) && (scale !== null ? ownScale === scale : ownScale !== null && least <= ownScale && ownScale - least < 2);
    out.push({ kind: 'gpa', asked: scale ? `${gpa[1]}/${gpa[2]}` : gpa[1]!, has: own ? [own.gpa, own.gpaScale].filter(Boolean).join('/') : '', state: comparable ? (has >= least ? 'met' : 'short') : 'unknown', at: gpa.index });
  }
  const average = AVERAGE.exec(said);
  const word = average ? null : AVERAGE_WORD.exec(said);
  if (average || word) {
    const own = latest(resume).find((e) => e.averageMark.trim())?.averageMark ?? '';
    const state = average && Number.isFinite(Number(own)) && own !== '' ? (Number(own) >= Number(average[1]) ? 'met' : 'short') : 'unknown';
    out.push({ kind: 'average', asked: average?.[1] ?? word![1] ?? 'credit', has: own, state, at: (average ?? word)!.index });
  }
  const share = SHARE.exec(said);
  // 前 3 个月 and "top 10 firms" are not ranks, and neither is a share of the market.
  if (share && !/市场|行业|企业|公司|收入|firms|companies|market/i.test(said)) {
    const least = Number(share[1] ?? share[2]);
    const own = latest(resume).find((e) => e.ranking.trim())?.ranking ?? '';
    const has = own ? rankShare(own) : null;
    out.push({ kind: 'ranking', asked: `${least}%`, has: own, state: has === null ? 'unknown' : has <= least ? 'met' : 'short', at: share.index });
  }
  return out;
}

// ---- time ------------------------------------------------------------------------------------------------------------

const DAYS_ZH = /(?:每周|一周|每星期|每个星期)[^\d一二两三四五六。,，]{0,10}([1-6一二两三四五六])\s*(?:[-~至到]\s*[1-7]\s*)?(?:天|个工作日|日)/;
const DAYS_EN = /\b([1-5]|one|two|three|four|five)\s*(?:\+|or more|(?:-|–|to)\s*\d)?\s*days? (?:per|a|each|\/) ?week\b/i;
const MONTHS_ZH = /(?:实习|连续|至少|不少于|不低于)[^\d一二两三四五六。]{0,10}(\d{1,2}|[一二两三四五六])\s*个?月|(\d{1,2}|[一二两三四五六])\s*个?月(?:及|或)?以上[^。,，]{0,6}实习/;
const MONTHS_EN = /\b(\d{1,2})[- ]months?\b[^.]{0,20}\binternship\b|\binternship\b[^.]{0,30}?\b(\d{1,2}) months?\b/i;

function time(said: string, resume: Resume): Asked[] {
  const out: Asked[] = [];
  const { internshipDaysPerWeek, availableDays, internshipMonths } = resume.questions;
  const week = daysIn(resume.jobIntention.week).length;
  const days = (/到岗|出勤|实习|至少|以上|保证|到公司|坐班/.test(said) ? DAYS_ZH.exec(said) : null) ?? (/\b(?:office|hybrid|remote|home|on-?site)\b/i.test(said) ? null : DAYS_EN.exec(said));
  // Five days of an ordinary job is no condition of its own.
  if (days && (!/^five$|^5$/i.test(days[1]!) || /intern|part[- ]time/i.test(said))) {
    const own = internshipDaysPerWeek ?? (availableDays.length > 0 ? availableDays.length : week > 0 ? week : null);
    const least = count(days[1]!);
    out.push({ kind: 'days', asked: String(least), has: own === null ? '' : String(own), state: own === null ? 'unknown' : own >= least ? 'met' : 'short', at: days.index });
  }
  const months = /试用期|经验/.test(said) || !/实习|intern/i.test(said) ? null : (MONTHS_ZH.exec(said) ?? MONTHS_EN.exec(said));
  if (months) {
    const least = count(months[1] ?? months[2]!);
    if (least >= 1 && least <= 24) out.push({ kind: 'length', asked: String(least), has: internshipMonths === null ? '' : String(internshipMonths), state: internshipMonths === null ? 'unknown' : internshipMonths >= least ? 'met' : 'short', at: months.index });
  }
  return out;
}

// ---- a language to work in -------------------------------------------------------------------------------------------

const SPEAKS = /fluen|proficien|native|bilingual|\bspeak|\bspoken\b|\bverbal\b|conversational|精通|流利|熟练|母语|口语|作为工作语言|工作语言|会说|会讲/i;

function language(said: string, resume: Resume): Asked[] {
  const out: Asked[] = [];
  let from = 0;
  for (const clause of said.split(/(?<=[,，;；])/)) {
    const at = from;
    from += clause.length;
    if (!SPEAKS.test(clause)) continue;
    for (const { code, name } of spokenLanguageIn(clause)) {
      const own = resume.languages.find((l) => spokenLanguage(l.language) === code);
      const level = own?.proficiency ?? null;
      out.push({ kind: 'language', asked: name, has: own ? (level ?? own.language) : '', state: level === 'native' || level === 'fluent' ? 'met' : level === 'basic' ? 'short' : 'unknown', at });
    }
  }
  return out;
}

// ---- a visa ----------------------------------------------------------------------------------------------------------

const NO_SPONSOR = /\b(?:unable|not able|not in a position|cannot|can't|can not|do(?:es)? not|don't|doesn't|will not|won't|not)\b[^.]{0,40}\bsponsor|\bno (?:visa )?sponsorship|\bwithout (?:the need for |requiring )?(?:\w+ )?sponsorship|\bsponsorship (?:is )?(?:not|un)\s?available|不(?:提供|支持|协助)[^。,，]{0,6}(?:签证|担保)/i;

function sponsorship(said: string, resume: Resume): Asked | null {
  const m = NO_SPONSOR.exec(said);
  if (!m) return null;
  const { requiresSponsorship: needs, status, hasFullWorkRights } = resume.workRights;
  const settled = status === 'citizen' || status === 'permanent_resident' || hasFullWorkRights === true;
  const state = needs === true ? 'short' : needs === false || settled ? 'met' : 'unknown';
  return { kind: 'sponsorship', asked: 'none', has: needs === true ? 'yes' : needs === false ? 'no' : settled ? (status ?? '') : '', state, at: m.index };
}

// ---- arrangements ----------------------------------------------------------------------------------------------------

type Arrangement = 'canTravel' | 'shiftWork' | 'weekendWork' | 'overtime' | 'jobRotation' | 'overseasPosting' | 'ownTransport';
/** 加班费, 出差补贴 and 倒班制度 are what is paid for, or what the work is about. Nobody is asked to do them. */
const NOT_THE_THING = '(?!\\s*(?:费|补贴|补助|津贴|报销|工资|薪|餐|调休|管理|系统|平台|制度|政策|流程|审批|审核|申请|单据|时长|数据|记录|统计|预订|订票|员工|人员))';
const zh = (words: string, en: string): RegExp => new RegExp(`(?:${words})${NOT_THE_THING}|${en}`, 'i');
const ARRANGEMENTS: readonly [Arrangement, RegExp][] = [
  ['canTravel', zh('出差', String.raw`\b(?:willing(?:ness)?|able|ability|required|need) to travel\b|\btravel (?:is |will be |may be )?(?:required|expected)\b`)],
  ['shiftWork', zh('夜班|倒班|轮班|三班倒|翻班', String.raw`\b(?:shift work|rotating (?:roster|shifts?)|night shifts?|24/7 roster)\b(?! (?:allowance|loading|pay))`)],
  ['weekendWork', /周末(?:上班|工作|值班|加班|到岗)|\bweekend (?:work|availability|shifts?)\b|\b(?:available|work) (?:on )?weekends\b|\b(?:roster(?:ed)?|availab(?:le|ility)|shifts?)\b[^.]{0,40}\bweekends\b/i],
  ['overtime', zh('加班', String.raw`(?<!\bpay(?:s|ment)? for |\bpaid )\bovertime\b(?! (?:pay|paid|rates?|allowance|loading))`)],
  ['jobRotation', /轮岗|\b(?:job )?rotations?\b(?= (?:across|through|between|program))/i],
  ['overseasPosting', /外派|驻外|常驻海外|海外派驻|\b(?:overseas|international) (?:posting|assignment)s?\b/i],
  ['ownTransport', /自备车|有(?:私家)?车(?:者|优先)|\bown (?:vehicle|car|transport)\b/i],
];
const DENIED = /无需|不用|不需|不加班|拒绝加班|很少|无加班|双休|\b(?:no|without|not required|minimal|paid) /i;

function arrangements(said: string, resume: Resume): Asked[] {
  if (DENIED.test(said)) return [];
  return ARRANGEMENTS.flatMap(([key, re]) => {
    const m = re.exec(said);
    if (!m) return [];
    const days = daysIn(resume.jobIntention.week);
    // The week that was filled in says it when the question was not answered.
    const own = resume.questions[key] ?? (key === 'weekendWork' && days.length > 0 ? days.includes('sat') || days.includes('sun') : null);
    return [{ kind: 'arrangement' as const, asked: key, has: own === null ? '' : own ? 'yes' : 'no', state: own === null ? ('unknown' as const) : own ? ('met' as const) : ('short' as const), at: m.index }];
  });
}

// ---- an age ----------------------------------------------------------------------------------------------------------

const AGE = /(?:(\d{2})\s*(?:周?岁)?\s*[-~至到]\s*)?(\d{2})\s*周?岁\s*(?:及|或)?(?:以下|以内)?/;

function age(said: string, resume: Resume, today: string): Asked | null {
  const m = AGE.exec(said);
  if (!m || (!m[1] && !/以下|以内|不超过|不大于/.test(said))) return null;
  const [least, most] = [m[1] ? Number(m[1]) : 0, Number(m[2])];
  const born = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(resume.basics.birthDate ?? '');
  const [y, mo, d] = today.split('-').map(Number) as [number, number, number];
  const own = born ? y - Number(born[1]) - (mo < Number(born[2]) || (mo === Number(born[2]) && born[3] !== undefined && d < Number(born[3])) ? 1 : 0) : null;
  return { kind: 'age', asked: least ? `${least}–${most}` : `≤ ${most}`, has: own === null ? '' : String(own), state: own === null ? 'unknown' : own <= most && own >= least ? 'met' : 'short', at: m.index };
}

// ---- a clearance -----------------------------------------------------------------------------------------------------

function clearance(said: string, resume: Resume): Asked | null {
  const m = /\b(?:security clearance|(?:baseline|NV\s?[12]|negative vetting)(?: level)?(?: \d)?(?= |$)(?=[^.]*clearance)|police clearance)\b/i.exec(said);
  if (!m || /police/i.test(m[0])) return null;
  const own = resume.questions.securityClearance;
  // "Ability to obtain" is met by nothing a resume says.
  const toGet = /obtain|eligib|ability|undergo|willing/i.test(said);
  return { kind: 'clearance', asked: '', has: own ?? '', state: own === null || toGet || own !== 'none' ? 'unknown' : 'short', at: m.index };
}

// ---- days and evenings a job is on -------------------------------------------------------------------------------------

const ABOUT_SHIFTS = /\b(?:availab(?:le|ility)|shifts?|roster(?:ed)?|able to work|working days|days of work)\b|排班|到岗|上班|值班|班次|晚班/i;
const EVENING = /\b(?:evenings?|nights?|late shifts?)\b|晚班|晚间/i;

/** "Must be available Thursday to Sunday", 需周五、周六到岗. Monday to Friday is an ordinary week, and no condition. */
function when(said: string, resume: Resume): Asked[] {
  const m = ABOUT_SHIFTS.exec(said);
  if (!m || DENIED.test(said)) return [];
  const spans = spansOf(resume.jobIntention.week);
  const out: Asked[] = [];
  const days = daysNamed(said);
  if (days.length > 0 && !(days.length >= 5 && !days.includes('sat') && !days.includes('sun'))) {
    const free = days.filter((d) => spans.some((s) => s.day === d));
    const enough = /\bor\b|或/i.test(said) ? free.length > 0 : free.length === days.length;
    out.push({ kind: 'when', asked: days.join(','), has: free.join(','), state: spans.length === 0 ? 'unknown' : enough ? 'met' : 'short', at: m.index });
  }
  const evening = EVENING.exec(said);
  if (evening && !/night shifts?/i.test(said)) {
    const free = spans.filter((s) => s.to >= '20:00');
    out.push({ kind: 'when', asked: 'evening', has: [...new Set(free.map((s) => s.day))].join(','), state: spans.length === 0 ? 'unknown' : free.length > 0 ? 'met' : 'short', at: evening.index });
  }
  return out;
}

/** Everything one sentence asks for, of the kinds above. */
export function moreAsked(said: string, resume: Resume, today: string): Asked[] {
  const one = [major(said, resume), school(said, resume), sponsorship(said, resume), age(said, resume, today), clearance(said, resume)].filter((x) => x !== null);
  return [...one, ...marks(said, resume), ...time(said, resume), ...language(said, resume), ...arrangements(said, resume), ...when(said, resume)];
}
