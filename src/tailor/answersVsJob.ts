// A last look before sending: which answers on the form go against what the job itself asks for. The answers are laid over
// the resume and the job's conditions are read against that, so only a question answered on this page is ever spoken of.
// An answer that cannot be read for certain, and a wish ("preferred"), say nothing. Pure.
import { resolveCode } from '../dictionary';
import { termIn } from '../dictionary/terms';
import type { FieldKey, FieldReport } from '../engine/types';
import type { Resume } from '../schema';
import { adPay, type AdUnit } from '../tracker/adPay';
import { applicationsTo, recordOfPage } from '../tracker/related';
import type { ApplicationRecord } from '../tracker/schema';
import { conditionsOf, type Condition } from './conditions';

export interface JobSaid {
  text: string;
  city: string;
  salary: string;
}
export type AnswerClash = { id: string; field: FieldReport; label: string; now: string } & (
  | { kind: 'condition'; condition: Condition }
  | { kind: 'city'; asked: string }
  | { kind: 'payAbove' | 'payBelow'; asked: string }
);
export interface JobCheck {
  /** Answers that were set beside something the job asks. */
  looked: number;
  clashes: AnswerClash[];
}

const YES = /^(?:是|有|能|可以|可|能接受|可以接受|需要|接受|愿意|同意|符合|yes|y|true)(?:$|[\s,，.。(（])/i;
// "No preference" is no refusal.
const NO = /^(?:(?:否|没有|无|不|不能|不可以|不可|不接受|不能接受|无法接受|不需要|不愿意|不同意|不符合)(?:$|[\s,，.。(（])|(?:no|n|false)(?:$|\s*[,，.。(（]))/i;
/** Null for anything but a plain yes or no. */
/** 是否介意加班, "Do you object to travel?": a no there is a yes to the job. */
const ASKED_BACKWARDS = /介意|拒绝|反对|抗拒|不接受|不能|不愿|无法|排斥|\b(?:object|mind|refuse|unable|unwilling|not (?:able|willing)|cannot|can't)\b/i;
export const yesNo = (value: string): boolean | null => (NO.test(value.trim()) ? false : YES.test(value.trim()) ? true : null);

const ZH: Record<string, number> = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7 };
/** The most an answer offers: "3-4天" is 4. Null where it holds more than one amount and a dash. */
function most(value: string, unit: RegExp, label: string, bare: RegExp): number | null {
  const text = value.normalize('NFKC').trim().replace(/[一二两三四五六七](?=\s*(?:天|日|个月|月))/g, (d) => String(ZH[d]));
  const m = /^(?:(?:大?约|至少|最多|最长|每周|一周|每星期|可以?|能|保证|about|at least|up to)\s*)*(\d{1,2})(?:\s*(?:[-–~～至到]|to)\s*(\d{1,2}))?\s*(.*)$/i.exec(text);
  if (!m) return null;
  const rest = m[3]!.trim();
  if (rest ? !unit.test(rest) || /\d/.test(rest) : !bare.test(label)) return null;
  return Number(m[2] ?? m[1]);
}
const DAY_UNIT = /^(?:天|日|个工作日|days?)/i;
/** 6月 is June. */
const MONTH_UNIT = /^(?:个月|months?)/i;
export const daysAnswer = (value: string, label: string): number | null => {
  const n = most(value, DAY_UNIT, label, /天|日|days?/i);
  return n !== null && n >= 1 && n <= 7 ? n : null;
};
export const monthsAnswer = (value: string, label: string): number | null => {
  if (/^半年/.test(value.trim())) return 6;
  if (/^(?:一年|1\s*年|1 year)/i.test(value.trim())) return 12;
  const n = most(value, MONTH_UNIT, label, /月|months?/i);
  return n !== null && n >= 1 && n <= 24 ? n : null;
};

const ANY_PLACE = /不限|均可|都可以|全国|服从|任意|其他|any(?:where)?\b|flexible|open to|remote|远程|no preference/i;
// Only cities known by name are compared: 浙江 holds 杭州, 海淀 is in 北京, and nothing here would know it.
const CITIES_ZH = '北京|上海|天津|重庆|广州|深圳|珠海|佛山|东莞|中山|惠州|杭州|宁波|温州|绍兴|嘉兴|南京|苏州|无锡|常州|南通|徐州|成都|绵阳|武汉|宜昌|长沙|西安|郑州|洛阳|青岛|济南|烟台|沈阳|大连|哈尔滨|长春|石家庄|太原|合肥|芜湖|南昌|福州|厦门|泉州|昆明|贵阳|南宁|海口|三亚|兰州|西宁|银川|乌鲁木齐|呼和浩特|香港|澳门|台北|悉尼|墨尔本|珀斯|阿德莱德|堪培拉|奥克兰|新加坡|伦敦';
const CITIES_EN = 'Sydney|Melbourne|Brisbane|Perth|Adelaide|Canberra|Hobart|Darwin|Gold Coast|Newcastle|Auckland|Wellington|Christchurch|Singapore|London|Manchester|Hong Kong|Beijing|Shanghai|Guangzhou|Shenzhen|Hangzhou|Nanjing|Suzhou|Chengdu|Wuhan';
const CITY = new RegExp(`${CITIES_ZH}|\\b(?:${CITIES_EN})\\b`, 'gi');
/** A part of a city, a state or a country, beside a city named elsewhere in the same box. */
const AROUND_A_CITY = /(?:区|县|镇|街道|路|园|大厦|中心)$|^(?:nsw|vic|qld|sa|wa|tas|act|nt|cbd|australia|new zealand|nz|uk|china|中国|澳大利亚|新西兰|英国)$/i;

/** The cities one box names. Null when a part of it is no city known here. */
function citiesIn(text: string): string[] | null {
  const out: string[] = [];
  for (const piece of text.normalize('NFKC').split(/[、,，;；/|\n·]+|\s+-\s+|\s+(?:or|and)\s+/i).map((x) => x.trim()).filter(Boolean)) {
    const found = piece.match(CITY);
    if (found) out.push(...found.map((name) => (termIn('zh', name) ?? name).toLowerCase()));
    else if (!AROUND_A_CITY.test(piece)) return null;
  }
  return out.length > 0 ? out : null;
}

/** True when no city asked for is among those of the job. Null when the two cannot be set side by side. */
export function otherCity(answer: string, job: string): boolean | null {
  if (ANY_PLACE.test(answer) || ANY_PLACE.test(job)) return null;
  const [mine, theirs] = [citiesIn(answer), citiesIn(job)];
  return mine && theirs ? !mine.some((c) => theirs.includes(c)) : null;
}

const PER: Record<AdUnit, string> = { hour: '/小时', day: '/天', month: '/月', year: '/年' };
const SIGN: Record<string, string> = { AUD: 'AUD ', USD: 'USD ', NZD: 'NZD ', HKD: 'HKD ', SGD: 'SGD ', GBP: 'GBP ', EUR: 'EUR ', CNY: '' };
/** Above, below or within what the job says it pays. Null where the two are not of one kind. */
export function payBeside(answer: string, label: string, job: string): 'payAbove' | 'payBelow' | 'within' | null {
  const ad = adPay(job);
  if (!ad || !/\d/.test(answer)) return null;
  const about = `${label} ${answer}`;
  const per = /时薪|小时|hour/i.test(about) ? 'hour' : /日薪|\/\s*天|per day|daily/i.test(about) ? 'day' : /月薪|\/\s*月|每月|month/i.test(about) ? 'month' : /年薪|\/\s*年|每年|annual|year|p\.?a\b/i.test(about) ? 'year' : null;
  if (per && per !== ad.unit) return null;
  // "15" under 期望月薪（K）: the size is in the question.
  const thousands = /[(（]\s*(?:k|千元?)\s*[)）]/i.test(label) && !/k|千|万|w/i.test(answer) ? 'K' : '';
  const own = adPay(`${/[$¥£€]|[A-Z]{3}/.test(answer) ? '' : (SIGN[ad.currency] ?? '')}${answer.trim()}${thousands}${PER[ad.unit]}`);
  if (!own || own.currency !== ad.currency) return null;
  // Without a word on what the figure is for, only one of the same size: 15 may be thousands, 180000 a year.
  if (own.low < ad.low / 4 || own.high > ad.high * 4) return null;
  return own.low > ad.high ? 'payAbove' : own.high < ad.low ? 'payBelow' : 'within';
}

/** Sentences that tell of the team, of what the work is about, or of what comes later, in the words of a demand. */
const SAID_OF_OTHERS: Partial<Record<Condition['kind'], RegExp>> = {
  degree: /占比?|团队|同事|导师|成员/,
  length: /转正/,
  arrangement: /负责|制定|统计|处理|审核|开发|设计|维护|搭建|优化|补贴|补助|津贴|报销制度|了解|\b(?:allowance|manage|process|build|develop)/i,
};
const ARRANGEMENTS = ['canTravel', 'shiftWork', 'weekendWork', 'overtime', 'jobRotation', 'overseasPosting', 'ownTransport'] as const;
const RANK = ['high_school', 'associate', 'bachelor', 'master', 'phd'];

export function answersVsJob(
  fields: readonly FieldReport[],
  values: readonly { frameId: number; fieldId: string; value: string }[],
  job: JobSaid,
  resume: Resume,
  today: string,
): JobCheck {
  const read = new Map(values.map((v) => [`${v.frameId}:${v.fieldId}`, v.value.trim()]));
  const rows = fields.flatMap((field) => {
    const id = `${field.frameId ?? 0}:${field.fieldId}`;
    const now = read.get(id);
    return now && field.fieldKey ? [{ id, field, key: field.fieldKey, label: field.label.replace(/\s+/g, ' ').trim(), now }] : [];
  });
  type Row = (typeof rows)[number];
  const of = (...keys: FieldKey[]): Row[] => rows.filter((r) => keys.includes(r.key));
  const only = (key: FieldKey): Row | undefined => (of(key).length === 1 ? of(key)[0] : undefined);

  const questions = { ...resume.questions };
  const workRights = { ...resume.workRights };
  let { education } = resume;
  /** The row that answers a condition: only these are spoken of. */
  const answers = new Map<string, Row>();

  const days = only('questions.internshipDaysPerWeek');
  const perWeek = days && daysAnswer(days.now, days.label);
  if (days && perWeek) {
    questions.internshipDaysPerWeek = perWeek;
    answers.set('days', days);
  }
  const length = only('questions.internshipMonths');
  const months = length && monthsAnswer(length.now, length.label);
  if (length && months) {
    questions.internshipMonths = months;
    answers.set('length', length);
  }
  for (const key of ARRANGEMENTS) {
    const row = only(`questions.${key}` as FieldKey);
    const said = row && !ASKED_BACKWARDS.test(row.label) ? yesNo(row.now) : null;
    if (!row || said === null) continue;
    questions[key] = said;
    answers.set(`arrangement:${key}`, row);
  }
  const sponsor = only('workRights.requiresSponsorship');
  const needs = sponsor && !/without|无需|不需要|不用/i.test(sponsor.label) ? yesNo(sponsor.now) : null;
  if (sponsor && needs !== null) {
    workRights.requiresSponsorship = needs;
    answers.set('sponsorship', sponsor);
  }
  const rights = only('workRights.hasFullWorkRights');
  const full = rights && !/without|restrict|limit|condition|限制/i.test(rights.label) ? yesNo(rights.now) : null;
  if (rights && full !== null) {
    workRights.hasFullWorkRights = full;
    // What the page was told counts, not what the resume says beside it.
    if (!full) workRights.status = null;
    answers.set('workRights', rights);
  }
  const degrees = of('education.degree').map((row) => ({ row, code: resolveCode('degree', row.now) }));
  if (degrees.length > 0 && degrees.every((d) => d.code && RANK.includes(d.code))) {
    const best = degrees.reduce((a, b) => (RANK.indexOf(b.code!) > RANK.indexOf(a.code!) ? b : a));
    if (education[0]) {
      education = [{ ...education[0], degree: best.code as (typeof education)[number]['degree'] }];
      answers.set('degree', best.row);
    }
  }

  const out: JobCheck = { looked: 0, clashes: [] };
  const conditions = answers.size > 0 && job.text.trim() ? conditionsOf(job.text, { ...resume, questions, workRights, education }, today) : [];
  for (const condition of conditions) {
    if (SAID_OF_OTHERS[condition.kind]?.test(condition.said)) continue;
    const row = answers.get(condition.kind === 'arrangement' ? `arrangement:${condition.asked}` : condition.kind);
    if (!row || condition.soft || condition.state === 'unknown') continue;
    // "Residents only" is not what the question on full work rights asks.
    if (condition.kind === 'workRights' && condition.asked !== 'rights') continue;
    out.looked += 1;
    if (condition.state === 'short') out.clashes.push({ id: row.id, field: row.field, label: row.label, now: row.now, kind: 'condition', condition });
  }
  const cities = of('jobIntention.cities');
  if (cities.length > 0) {
    // A first and a second choice: one of them is enough.
    const sides = cities.map((r) => otherCity(r.now, job.city));
    if (sides.every((s) => s !== null)) {
      out.looked += 1;
      if (sides.every(Boolean)) out.clashes.push({ ...pick(cities[0]!), kind: 'city', asked: job.city.trim() });
    }
  }
  const pay = only('jobIntention.salaryRange') ?? (of('jobIntention.salaryMax').length === 0 ? only('jobIntention.salaryMin') : undefined);
  if (pay && job.salary.trim() && adPay(job.salary)) {
    const side = payBeside(pay.now, pay.label, job.salary);
    // A least amount under the job's range is no quarrel with it.
    const quarrel = side === 'payBelow' && pay.key === 'jobIntention.salaryMin' ? 'within' : side;
    if (quarrel) out.looked += 1;
    if (quarrel && quarrel !== 'within') out.clashes.push({ ...pick(pay), kind: quarrel, asked: job.salary.trim() });
  }
  return out;
}
const pick = ({ id, field, label, now }: { id: string; field: FieldReport; label: string; now: string }) => ({ id, field, label, now });

/** The job this form is for: the page's own record, or the only one still open at this company with its text kept. */
export function jobOfForm(records: readonly ApplicationRecord[], url: string, company: string): { name: string; job: JobSaid } | null {
  const has = (r: ApplicationRecord | undefined): r is ApplicationRecord & { job: JobSaid } => Boolean(r?.job && (r.job.text.trim() || r.job.city.trim() || r.job.salary.trim()));
  const named = (r: ApplicationRecord & { job: JobSaid }) => ({ name: [r.company, r.position].filter(Boolean).join(' · ') || r.host, job: r.job });
  const own = recordOfPage(records, url);
  if (has(own)) return named(own);
  // The form is often on another address than the ad: one more job open there and there is no telling which.
  const open = applicationsTo(records, own?.company || company, own?.id).filter((r) => r.status === 'wish' || r.status === 'filling');
  const [one] = open;
  if (open.length !== 1 || !has(one)) return null;
  return own?.position && one.position && own.position.trim() !== one.position.trim() ? null : named(one);
}
