// Reads an offer letter or a contract the applicant pastes: the pay and the days for the offer's own boxes, the terms worth
// reading twice with the words they stand in, and what the text never mentions. A note beside a term says what mainland
// Chinese or Australian law sets for it, where that is one plain figure. Shown to be checked before anything is saved. Pure.
import { sentenceAt } from '../tailor/sentenceAt';
import { daysIn } from './invitation';
import type { Offer } from './schema';

export type OfferTermId =
  | 'probation' | 'probationPay' | 'contractLength' | 'notice' | 'nonCompete' | 'penalty' | 'servicePeriod' | 'deposit' | 'superIncluded'
  | 'overtime' | 'leave' | 'insurance' | 'subjectTo' | 'relocate' | 'changeable' | 'ownWork' | 'bonusUnsure';

/** A short legal note, by its key: only where the law gives a figure that can be held against the text. */
export type OfferNoteId = 'probationLong' | 'probationPayLow' | 'penaltyLimits' | 'nonCompetePay' | 'depositBanned' | 'super';

export interface OfferTerm {
  id: OfferTermId;
  /** The sentence it stands in, as written. */
  said: string;
  note?: OfferNoteId;
}

export const OFFER_MISSING = ['base', 'probation', 'place', 'hours', 'insurance', 'leave', 'overtime', 'reply', 'startDate'] as const;
export type OfferMissingId = (typeof OFFER_MISSING)[number];

export interface OfferReading {
  change: Partial<Pick<Offer, 'currency' | 'period' | 'base' | 'months' | 'bonus' | 'allowance' | 'signOn' | 'startDate' | 'hours'>>;
  /** The last day to answer. */
  reply: string | null;
  terms: OfferTerm[];
  missing: OfferMissingId[];
}

export const OFFER_TEXT_MAX = 40_000;

const NUM = '(\\d{1,3}(?:[,，]\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)';
const MONEY = `(?:(?:RMB|CNY|AUD|USD|SGD|HKD|NZD|GBP|EUR|CAD|A\\$|US\\$|S\\$|HK\\$|人民币|港币|美元)\\s*)?[¥￥$£€]?\\s*${NUM}\\s*(?:(k|K|千|万|w|W)(?![A-Za-z]))?`;

const amount = (n: string, unit: string | undefined): number => {
  const plain = Number(n.replace(/[,，]/g, ''));
  return Math.round(plain * (/[kK千]/.test(unit ?? '') ? 1000 : /[万wW]/.test(unit ?? '') ? 10_000 : 1) * 100) / 100;
};

function currencyOf(text: string, zh: boolean): string | null {
  const named: [string, RegExp][] = [
    ['AUD', /\bAUD\b|A\$|澳元|Australian dollars?/i], ['HKD', /\bHKD\b|HK\$|港币|港元/i], ['SGD', /\bSGD\b|S\$|新币|新加坡元/i], ['NZD', /\bNZD\b|NZ\$/i],
    ['CAD', /\bCAD\b|C\$|加元/i], ['USD', /\bUSD\b|US\$|美元/i], ['GBP', /\bGBP\b|£|英镑/i], ['EUR', /\bEUR\b|€|欧元/i], ['CNY', /\bRMB\b|\bCNY\b|人民币|[¥￥]/i],
  ];
  const hit = named.find(([, re]) => re.test(text));
  if (hit) return hit[0];
  if (zh) return /元|薪/.test(text) ? 'CNY' : null;
  // A bare dollar sign is Australia's where the letter speaks of superannuation or its states.
  return /\$/.test(text) && /superannuation|\bsuper\b|\bABN\b|Fair Work|\b(?:NSW|VIC|QLD|TAS|ACT)\b/.test(text) ? 'AUD' : null;
}

/** The first of these that is said, with the figure in it. */
function moneyAfter(text: string, before: string, after = ''): { value: number; at: number; whole: string } | null {
  const m = new RegExp(`(?:${before})${MONEY}${after}`, 'i').exec(text);
  return m ? { value: amount(m[1]!, m[2]), at: m.index, whole: m[0] } : null;
}

function payIn(text: string, zh: boolean): Pick<OfferReading['change'], 'base' | 'period'> {
  const gap = '[^\\d\\n。；;]{0,14}';
  if (zh) {
    const month = moneyAfter(text, `(?<!试用期)(?:税前)?(?:月(?:基本)?(?:工资|薪酬|薪资|薪)|基本工资|固定工资|每月(?:工资|薪资|薪酬|税前)?)${gap}`);
    // 每月餐补 500 元 is no wage.
    if (month && month.value >= 1000 && !/补|津贴|奖/.test(month.whole)) return { base: month.value, period: 'month' };
    const year = moneyAfter(text, `(?:税前)?(?:年薪|年度(?:总)?(?:薪酬|薪资|工资|现金)|年(?:总)?包)${gap}`);
    if (year && year.value >= 10_000) return { base: year.value, period: 'year' };
    const each = new RegExp(`${MONEY}\\s*元?\\s*[/／每]\\s*(月|年)`, 'i').exec(text);
    if (each && !/补|津贴|奖/.test(text.slice(Math.max(0, each.index - 10), each.index))) {
      const value = amount(each[1]!, each[2]);
      if (value >= 1000) return { base: value, period: each[3] === '月' ? 'month' : 'year' };
    }
    return {};
  }
  const per = '\\s*(?:gross|before tax|plus super(?:annuation)?|,|\\(gross\\)|AUD|USD|SGD|GBP|\\s)*(?:per|a|an|each|\\/|p\\.?)\\s*(year|annum|month|a\\.?\\b|pa\\b)';
  const m = new RegExp(`(?:salary|remuneration|compensation|base pay|pay|package|wage)[^\\d\\n]{0,40}?${MONEY}${per}`, 'i').exec(text) ?? new RegExp(`${MONEY}${per}`, 'i').exec(text);
  if (m) {
    const value = amount(m[1]!, m[2]);
    if (value >= 500) return { base: value, period: /month/i.test(m[3]!) ? 'month' : 'year' };
  }
  const annual = moneyAfter(text, 'annual (?:base |gross )?(?:salary|remuneration|package|compensation)[^\\d\\n]{0,24}?');
  if (annual && annual.value >= 5000) return { base: annual.value, period: 'year' };
  // "Total package $95k including super": so much money is for a year.
  const total = moneyAfter(text, '\\b(?:package|salary|remuneration|TRP|base)\\b[^\\d\\n%]{0,16}?');
  return total && total.value >= 20_000 ? { base: total.value, period: 'year' } : {};
}

/** 试用期三个月, "a probation period of six (6) months": how long, in months. */
const ZH_NUMBER: Record<string, number> = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 十二: 12 };
const EN_NUMBER: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, twelve: 12 };
const numberOf = (word: string): number | null => (/^\d+$/.test(word) ? Number(word) : (ZH_NUMBER[word] ?? EN_NUMBER[word.toLowerCase()] ?? null));

function probationMonths(text: string): { months: number; at: number } | null {
  const zh = /试用期[^\d一二两三四五六七八九十。\n]{0,10}(\d{1,2}|十二|[一二两三四五六])\s*个?月/.exec(text);
  const en = /probation(?:ary)?(?: period)?[^.\n]{0,40}?\b(\d{1,2}|one|two|three|four|five|six|twelve)\b(?:\s*\(\d{1,2}\))?[\s-]*months?/i.exec(text) ?? /\b(\d{1,2}|one|two|three|four|five|six|twelve)(?:\s*\(\d{1,2}\))?[\s-]*months?[' ’s]*\s*probation/i.exec(text);
  const m = zh ?? en;
  const months = m ? numberOf(m[1]!) : null;
  return m && months ? { months, at: m.index } : null;
}

/** 合同期限三年. Zero for one with no end. */
function contractMonths(text: string): { months: number; at: number } | null {
  const open = /无固定期限/.exec(text);
  if (open) return { months: 0, at: open.index };
  const m = /(?:合同期(?:限)?|劳动合同|签订|签署)[^\d一二两三四五六。\n]{0,14}(\d{1,2}|十二|[一二两三四五六])\s*(年|个月)/.exec(text);
  const n = m ? numberOf(m[1]!) : null;
  return m && n ? { months: m[2] === '年' ? n * 12 : n, at: m.index } : null;
}

/** 劳动合同法第十九条: under three months none, under a year one, under three years two, else six. */
const probationLimit = (contract: number): number => (contract === 0 || contract >= 36 ? 6 : contract >= 12 ? 2 : contract >= 3 ? 1 : 0);

const TERMS: readonly (readonly [OfferTermId, RegExp, OfferNoteId?])[] = [
  ['notice', /提前[^。\n]{0,12}(?:日|天|个?月)[^。\n]{0,12}(?:书面|通知)|\bnotice (?:period|of termination)\b|\b(?:weeks?|months?)[' ’s]*\s*(?:written )?notice\b/i],
  ['nonCompete', /竞业(?:限制|禁止)|\bnon-?compet(?:e|ition)\b|\brestraint of trade\b|\bpost-employment restraint/i, 'nonCompetePay'],
  ['penalty', /违约金|赔偿金|\bliquidated damages\b/i, 'penaltyLimits'],
  ['servicePeriod', /服务期|\bminimum (?:period of service|service period)\b|\brepay\b[^.\n]{0,60}\b(?:training|sign-?on|relocation|bonus)\b/i],
  ['deposit', /押金|保证金|扣押[^。\n]{0,8}(?:证件|身份证)|(?:服装|培训|工装|资料)费/, 'depositBanned'],
  ['superIncluded', /(?:inclusive of|including|includes?|incl\.?)\s+(?:the\s+)?(?:statutory |compulsory )?super(?:annuation)?\b|\btotal (?:remuneration|package)[^.\n]{0,30}super/i, 'super'],
  ['overtime', /加班|不定时工作制|综合计算工时|大小周|单休|\bovertime\b|\breasonable additional hours\b/i],
  ['leave', /年(?:休)?假|带薪(?:年)?假|\bannual leave\b|\bpaid (?:time off|leave|holidays?)\b|\bPTO\b/i],
  ['insurance', /五险一金|六险|社(?:会)?保(?:险)?|公积金|\bsuperannuation\b|\bhealth insurance\b/i],
  ['subjectTo', /背景调查|背调|(?:以|须|需)[^。\n]{0,10}体检|\bsubject to\b[^.\n]{0,80}\b(?:check|clearance|reference|visa|right to work|medical)|\bconditional (?:up)?on\b/i],
  ['relocate', /(?:调整|变更|调动)[^。\n]{0,10}(?:工作地点|岗位|工作岗位|职位)|服从(?:公司)?(?:安排|调配|调动)|\b(?:other|different) locations?\b[^.\n]{0,40}\brequire|\brequired to (?:work at|relocate|travel)\b/i],
  ['changeable', /(?:公司|甲方)(?:有权|保留)[^。\n]{0,20}(?:调整|修改|变更|解释)|最终解释权|\b(?:reserves? the right|sole discretion|absolute discretion)\b/i],
  ['ownWork', /知识产权|职务(?:成果|作品|发明)|兼职[^。\n]{0,8}(?:同意|禁止|不得)|\bintellectual property\b|\b(?:outside|secondary|other) employment\b/i],
];

const UNSURE_BONUS = /(?:年终奖|绩效|奖金)[^。\n]{0,24}(?:根据|视|取决于|浮动|酌情|公司(?:经营|业绩))|\b(?:discretionary|performance-based)\b[^.\n]{0,20}\bbonus|\bbonus\b[^.\n]{0,40}\bdiscretion/i;

export function readOffer(raw: string, today: string): OfferReading {
  const own = raw.slice(0, OFFER_TEXT_MAX).replace(/\r\n?/g, '\n');
  const text = own.normalize('NFKC');
  // Shown in the letter's own marks, where both run side by side.
  const shown = own.length === text.length ? own : text;
  const zh = (text.match(/\p{Script=Han}/gu) ?? []).length * 3 > (text.match(/[A-Za-z]/g) ?? []).length;
  const change: OfferReading['change'] = {};
  const terms: OfferTerm[] = [];
  const add = (id: OfferTermId, at: number, note?: OfferNoteId) => {
    if (!terms.some((x) => x.id === id)) terms.push({ id, said: sentenceAt(shown, at), ...(note ? { note } : {}) });
  };

  const pay = payIn(text, zh);
  Object.assign(change, pay);
  const currency = currencyOf(text, zh);
  if (currency && pay.base !== undefined) change.currency = currency;
  if (pay.period === 'month') {
    const months = /(?<!\d)(1[2-9]|2[0-4])(?:\.5)?\s*薪|(?:一年|每年|全年)[^\d。\n]{0,6}(1[2-9]|2[0-4])\s*个月/.exec(text);
    if (months) change.months = Number.parseFloat(months[0].replace(/^[^\d]+/, ''));
    else if (/(?:年底|年终|年末)双薪|第?十三薪/.test(text)) change.months = 13;
  }
  const signOn = moneyAfter(text, zh ? '(?:签字费|签约(?:奖金|奖|金)|入职奖金?)[^\\d\\n。]{0,10}' : 'sign(?:ing|-on| on)(?: bonus)?[^\\d\\n%]{0,24}?');
  if (signOn && signOn.value >= 100) change.signOn = signOn.value;
  const bonus = moneyAfter(text, zh ? '(?:年终奖|年度奖金|绩效奖金?)[^\\d\\n。]{0,10}' : '(?<!sign-on |signing |sign on )(?:annual|performance|yearly|target) bonus[^\\d\\n%]{0,24}?', zh ? '\\s*元' : '(?!\\s*%)');
  if (bonus && bonus.value >= 100) change.bonus = bonus.value;
  // 餐补 500 元/月、房补 1000 元/月: paid every month, and added up.
  let allowance = 0;
  for (const m of text.matchAll(new RegExp(`(?:餐|饭|房|住房|租房|交通|通讯|话费|高温)(?:费)?(?:补贴?|津贴)[^\\d\\n。]{0,8}${NUM}\\s*元?\\s*(?:[/／每]\\s*(月|天|日|年))?`, 'g'))) {
    if (m[2] === '月' || (!m[2] && /每月|月度/.test(m[0]))) allowance += amount(m[1]!, undefined);
  }
  if (allowance > 0) change.allowance = allowance;

  const dayAfter = (words: RegExp): string | null => {
    for (const m of text.matchAll(words)) {
      const near = text.slice(m.index + m[0].length, m.index + m[0].length + 60).split(/[。；;\n]/)[0]!;
      const day = daysIn(near, today)[0];
      if (day && day.at <= 24) return day.date;
    }
    return null;
  };
  const start = dayAfter(/(?:入职|报到|到岗|上班)(?:日期|时间)?(?:为|是|定于|暂定)?|(?:start(?:ing)? date|commence(?:s|ment)?(?: date)?(?: on)?|\b(?:start(?:s|ing)?|begins?)(?: work| employment)?(?: with us)? on|first day(?: of (?:work|employment))?(?: (?:is|will be))?)/gi);
  if (start) change.startDate = start;
  // 1月8日前确认: the day comes first.
  const before = daysIn(text, today).find((d) => /^\s*(?:\d{1,2}[:：点]\d{0,2}\s*)?(?:之|以)?前[^。\n]{0,16}(?:回复|确认|答复|签署|签回|接受|反馈)/.test(text.slice(d.end, d.end + 40)));
  const reply =
    before?.date ??
    dayAfter(/(?:请|需|须|务必)?(?:于|在)(?=[^。\n]{2,24}(?:之前|以前|前)[^。\n]{0,12}(?:回复|确认|答复|签署|签回|接受))|(?:回复|确认|答复|接受)(?:截止)?(?:日期|时间)|有效期至/g) ??
    dayAfter(/\b(?:accept|respond|reply|sign(?:ed)?|return|confirm|open|valid|expires?)\b[^.\n]{0,60}?\b(?:by|before|until|on)\b/gi);
  const hours = /(?:工作时间|上班时间|工时)\s*(?:为|是)?\s*[:：]?\s*([^。\n；;]{4,60})/.exec(text) ?? /\b((?:ordinary )?(?:hours of work[^.\n]{0,60}|\d{2}(?:\.\d)? hours (?:per|a|each) week[^.,\n]{0,40}))/i.exec(text);
  if (hours) change.hours = hours[1]!.trim();

  const probation = probationMonths(text);
  const contract = contractMonths(text);
  if (contract) add('contractLength', contract.at);
  if (probation) add('probation', probation.at, zh && contract && probation.months > probationLimit(contract.months) ? 'probationLong' : undefined);
  const part = /试用期[^。\n]{0,24}?(\d{2,3})\s*%/.exec(text) ?? /试用期[^。\n]{0,24}?([五六七八九])折/.exec(text);
  if (part) add('probationPay', part.index, (/\d/.test(part[1]!) ? Number(part[1]) : ZH_NUMBER[part[1]!]! * 10) < 80 ? 'probationPayLow' : undefined);
  const unsure = UNSURE_BONUS.exec(text);
  if (unsure) add('bonusUnsure', unsure.index);
  for (const [id, re, note] of TERMS) {
    const m = re.exec(text);
    if (!m) continue;
    // What Chinese law says is said beside a Chinese text only, and Australia's beside an Australian one.
    const holds = note === 'super' ? change.currency === 'AUD' || /superannuation/i.test(text) : note ? zh : false;
    add(id, m.index, holds ? note : undefined);
  }

  const said = new Set<OfferTermId>(terms.map((x) => x.id));
  const known: Record<OfferMissingId, boolean> = {
    base: change.base !== undefined,
    probation: said.has('probation') || /probation|试用期/i.test(text),
    place: /工作地点|工作地址|办公地点|\b(?:located|based) (?:at|in)\b|\b(?:place|location) of (?:work|employment)\b|\bwork(?:place)? location\b|\boffice\b|\blocation\s*:|\byou will (?:work|be working) (?:at|from|in)\b/i.test(text),
    hours: change.hours !== undefined,
    insurance: said.has('insurance') || said.has('superIncluded') || /\bsuper\b/i.test(text),
    leave: said.has('leave'),
    overtime: said.has('overtime'),
    reply: reply !== null,
    startDate: change.startDate !== undefined,
  };
  return { change, reply, terms, missing: OFFER_MISSING.filter((id) => !known[id]) };
}

/** Whether it read anything at all. */
export const readsNothing = (r: OfferReading): boolean => Object.keys(r.change).length === 0 && r.reply === null && r.terms.length === 0;
