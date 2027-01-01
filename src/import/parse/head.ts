// The top of a resume read for what stands there without a label: the job someone wants, a street address, the town after
// the name, a name that comes after a side column. Pure.
import { toSimplified } from '../../dictionary/normalize';
import type { TextLine } from '../extract/types';
import { findDate } from './dates';
import type { DraftField } from './types';

const check = (path: string, value: string, line: number): DraftField => ({ path, value, certainty: 'check', line });

const ROAD = '(?:Street|St|Road|Rd|Avenue|Ave|Drive|Dr|Lane|Ln|Court|Ct|Place|Pl|Parade|Pde|Crescent|Cres|Terrace|Tce|Way|Highway|Hwy|Boulevard|Blvd|Circuit|Cct|Close|Cl|Esplanade|Grove|Gr)';
const STATE = '(NSW|VIC|QLD|SA|WA|TAS|ACT|NT|New South Wales|Victoria|Queensland|South Australia|Western Australia|Tasmania)';
const AU_ADDRESS = new RegExp(`((?:Unit|Apt|Apartment|Level|Suite|Shop)?\\s*\\d[\\w/-]*,?\\s[\\p{L}\\d .,'’/-]{2,60}?\\b${ROAD}\\b\\.?)\\s*,?\\s+(\\p{Lu}[\\p{L} ]{1,30}?),?\\s+${STATE}\\.?,?\\s*(\\d{4})?(?!\\d)`, 'u');
const TOWN_STATE = new RegExp(`^(\\p{Lu}[\\p{L} ]{1,24}?),?\\s+${STATE}(?:,?\\s+(\\d{4}))?(?:,?\\s+Australia)?$`, 'u');
const SHORT_STATE: Record<string, string> = { 'New South Wales': 'NSW', Victoria: 'VIC', Queensland: 'QLD', 'South Australia': 'SA', 'Western Australia': 'WA', Tasmania: 'TAS' };

const australia = (town: string, state: string, postcode: string | undefined, line: number): DraftField[] => [
  check('contact.address.city', town, line),
  check('contact.address.province', SHORT_STATE[state] ?? state, line),
  ...(postcode ? [check('contact.address.postcode', postcode, line)] : []),
  check('contact.address.country', 'Australia', line),
];

const AMOUNT = '(\\d{1,3}(?:[,，]\\d{3})+|\\d+(?:\\.\\d+)?)\\s*(k|K|千|万|w|W)?';
const PAY = new RegExp(`^(?:(?:AUD|A\\$|USD|US\\$|RMB|CNY|[$¥￥])\\s*)?${AMOUNT}(?:\\s*元)?(?:\\s*[-–—~～至到]\\s*(?:(?:AUD|A\\$|USD|US\\$|RMB|CNY|[$¥￥])\\s*)?${AMOUNT})?`);
const TIMES: Record<string, number> = { k: 1000, K: 1000, 千: 1000, 万: 10000, w: 10000, W: 10000 };

/** 10-15K, 8000-12000元/月, "$75,000 – $85,000 per year": what someone hopes for. 面议 names no figure. */
export function readWantedPay(raw: string, line: number, locale: 'zh-CN' | 'en-AU'): DraftField[] {
  const text = raw.trim();
  const m = PAY.exec(text);
  if (!m) return [];
  const figure = (n: string, unit: string | undefined): number => Math.round(Number(n.replace(/[,，]/g, '')) * (TIMES[unit ?? ''] ?? 1));
  // 10-15K: the K is for both.
  const low = figure(m[1]!, m[2] ?? (m[3] ? m[4] : undefined));
  const high = m[3] ? figure(m[3], m[4]) : null;
  if (low < 10 || (high !== null && high < low)) return [];
  const rest = text.slice(m[0].length);
  const period = /年|year|annum|p\.?a/i.test(rest) ? 'year' : /天|日|day/i.test(rest) ? 'day' : /时|hour|hr/i.test(rest) ? 'hour' : /月|month/i.test(rest) ? 'month' : low >= 60000 ? 'year' : locale === 'zh-CN' && low >= 1000 ? 'month' : null;
  const currency = /US\$|USD/i.test(text) ? 'USD' : /A\$|AUD/i.test(text) || (locale === 'en-AU' && text.includes('$')) ? 'AUD' : locale === 'zh-CN' ? 'CNY' : null;
  return [
    check('jobIntention.salaryMin', String(low), line),
    ...(high !== null ? [check('jobIntention.salaryMax', String(high), line)] : []),
    ...(currency ? [check('jobIntention.salaryCurrency', currency, line)] : []),
    ...(period ? [check('jobIntention.salaryPeriod', period, line)] : []),
  ];
}

/** 到岗时间：一周内 is a notice; 2027.07 is a day. */
export function readStart(raw: string, line: number): DraftField[] {
  const text = raw.trim();
  const m = /((?:19|20)\d{2})\s*[./年-]\s*(\d{1,2})(?:\s*[./月-]\s*(\d{1,2}))?/.exec(text);
  const word = m ? null : findDate(text);
  const day = m && Number(m[2]) >= 1 && Number(m[2]) <= 12 ? `${m[1]}-${m[2]!.padStart(2, '0')}${m[3] ? `-${m[3].padStart(2, '0')}` : ''}` : word && !word.monthGuessed ? word.value : null;
  if (day) return [check('jobIntention.availableFrom', day, line)];
  return text.length <= 30 && /天|周|月|随时|立即|即刻|day|week|month|immediate|now/i.test(text) ? [check('jobIntention.noticePeriod', text.replace(/^(?:在职|离职|已离职|应届)[^,，;；–—-]{0,6}[,，;；–—-]\s*/, ''), line)] : [];
}

const BARE: readonly [RegExp, string][] = [
  [/^(?:男|女)$/, 'basics.gender'],
  [/^(?:中共党员|党员|共青团员|团员|群众|中共预备党员|预备党员)$/, 'basics.politicalStatus'],
  [/^(?:未婚|已婚)$/, 'basics.maritalStatus'],
  [/^(?:汉|壮|满|回|苗|维吾尔|土家|彝|蒙古|藏|布依|侗|瑶|朝鲜|白|哈尼|哈萨克|黎|傣|畲|傈僳|东乡|仡佬|拉祜|佤|水|纳西|羌|土|仫佬|锡伯|柯尔克孜|达斡尔|景颇|毛南|撒拉)族$/, 'basics.ethnicity'],
];
/** Said of oneself in full. "Citizen" alone could be anything. */
const RIGHTS = /^(?:(?:australian|au)\s+(?:permanent resident|pr|citizen)|permanent resident(?: of australia)?|(?:temporary )?graduate visa\b.{0,20}|student visa\b.{0,20}|full (?:australian )?work(?:ing)? rights(?:\s*[(（](?:pr|(?:australian )?(?:citizen|permanent resident))[)）])?|australian citizen,?(?: with| and| [-–])? full (?:unrestricted )?work(?:ing)? rights)$/i;
const BORN = /^((?:19|20)\d{2}\s*[./／年-]\s*\d{1,2}(?:\s*[./／月-]\s*\d{1,2})?\s*[月日]?)\s*(出?生)?$/;

/** 男 | 2003.04 | 中共党员: facts with no label, on a line that holds such facts and nothing longer. */
export function readBareFacts(lines: readonly TextLine[], own: readonly number[]): DraftField[] {
  const out: DraftField[] = [];
  for (const i of own) {
    const pieces = lines[i]!.cells.flatMap((c) => c.split(/\s*(?:[|｜·•,，、]|(?<!\d)[/／]|[/／](?!\d))\s*|\s{2,}|　+|(?<=\p{Script=Han}) (?=[\p{Script=Han}\d])/u)).map((p) => toSimplified(p.trim())).filter(Boolean);
    // On a line of its own nothing but the right to work says what it is.
    if (pieces.length < 2 && !RIGHTS.test(pieces[0] ?? '')) continue;
    const found = pieces.flatMap((p) => {
      const path = BARE.find(([re]) => re.test(p))?.[1];
      return path ? [check(path, p === '中共预备党员' ? '预备党员' : p, i)] : [];
    });
    const size = (re: RegExp, path: string): void => {
      const m = pieces.map((p) => re.exec(p)).find(Boolean);
      if (m) found.push(check(path, m[1]!, i));
    };
    size(/^(1[4-9]\d|20\d)\s*(?:cm|厘米)$/i, 'basics.height');
    size(/^(\d{2,3})\s*(?:kg|公斤)$/i, 'basics.weight');
    const rights = pieces.find((p) => RIGHTS.test(p) && !/^full[^()（）]*$/i.test(p));
    if (rights) found.push(check('workRights.status', rights, i));
    // A date says it is a birthday, or stands beside 男 or 女.
    const born = pieces.map((p) => BORN.exec(p)).find((m) => m && (m[2] || found.some((f) => f.path === 'basics.gender')));
    if (born) found.push(check('basics.birthDate', born[1]!, i));
    out.push(...found.filter((f) => !out.some((o) => o.path === f.path)));
  }
  return out;
}

/** "Unit 4, 12 Sample Street, Newtown NSW 2042", or a town with its state. */
/** "14 Sample Road, Leeds LS1 1AA". */
const UK_ADDRESS = new RegExp(`(\\d[\\w/-]*,?\\s[\\p{L}\\d .'’-]{2,60}?\\b${ROAD}\\b\\.?)\\s*,\\s*(\\p{Lu}[\\p{L} -]{1,30}?),?\\s+([A-Z]{1,2}\\d[A-Z\\d]?\\s?\\d[A-Z]{2})(?![A-Za-z\\d])`, 'u');

/** Brisk Quay 7, 20457 Hamburg, Germany: the number after the street and the postcode before the town. */
const CONTINENT = 'Germany|Deutschland|Austria|Österreich|Switzerland|Schweiz|France|Netherlands|Belgium|Luxembourg|Denmark|Sweden|Norway|Finland|Italy|Spain|Portugal|Poland|Czechia|Czech Republic|Hungary|Greece';
const CONTINENTAL_ADDRESS = new RegExp(`^(\\p{L}[\\p{L} .'’-]{2,40}\\s\\d{1,4}\\s?[a-z]?|\\d{1,4}\\s?(?:bis|ter)?,?\\s\\p{L}[\\p{L} .'’-]{2,40}),\\s*(?:[A-Z]{1,2}-)?(\\d{4,5}(?:\\s?[A-Z]{2})?|\\d{2}-\\d{3}|\\d{3}\\s\\d{2})\\s+(\\p{Lu}[\\p{L} -]{1,30}?),\\s*(${CONTINENT})$`, 'u');

export function readAddress(lines: readonly TextLine[], own: readonly number[]): DraftField[] {
  for (const i of own) {
    for (const part of lines[i]!.text.split(/\s*[|｜•·]\s*|\s{2,}/)) {
      const m = CONTINENTAL_ADDRESS.exec(part.trim().replace(/^address\s*:\s*/i, ''));
      if (m) return [check('contact.address.street', m[1]!.trim(), i), check('contact.address.city', m[3]!.trim(), i), check('contact.address.postcode', m[2]!, i), check('contact.address.country', m[4]!, i)];
    }
  }
  for (const i of own) {
    const m = UK_ADDRESS.exec(lines[i]!.text);
    if (m) return [check('contact.address.street', m[1]!.trim(), i), check('contact.address.city', m[2]!.trim(), i), check('contact.address.postcode', m[3]!, i), check('contact.address.country', 'United Kingdom', i)];
  }
  for (const i of own) {
    const m = AU_ADDRESS.exec(lines[i]!.text);
    if (m) return [check('contact.address.street', m[1]!.trim(), i), ...australia(m[2]!.trim(), m[3]!, m[4], i)];
  }
  for (const i of own) {
    for (const part of lines[i]!.text.split(/\s*[|｜•·]\s*|\s{2,}/)) {
      const m = TOWN_STATE.exec(part.trim());
      if (m) return australia(m[1]!, m[2]!, m[3], i);
    }
  }
  return [];
}

const MUNICIPALITY = '北京|上海|天津|重庆';
const CHINA_ADDRESS = new RegExp(`^(?:中国)?((?:河北|山西|辽宁|黑龙江|江苏|浙江|安徽|福建|江西|山东|河南|湖北|湖南|广东|海南|四川|贵州|云南|陕西|甘肃|青海)省|(?:内蒙古|广西|西藏|宁夏|新疆)(?:\\p{Script=Han}{0,3}自治区)?)?((?:${MUNICIPALITY})市?|\\p{Script=Han}{2,5}?市)(\\p{Script=Han}{1,5}?[区县]|\\p{Script=Han}{2,4}?市)?(.{2,60})$`, 'u');

/** 浙江省杭州市西湖区样例路 8 号, in the parts a form asks for. Empty when it does not start with a city. */
export function addressInChina(raw: string, line: number): DraftField[] {
  const m = CHINA_ADDRESS.exec(raw.trim());
  if (!m) return [];
  // 广州市天河区: a district, and no street.
  if (!m[3] && /^\p{Script=Han}{1,6}[区县]$/u.test(m[4]!.trim())) return [...(m[1] ? [check('contact.address.province', m[1], line)] : []), check('contact.address.city', m[2]!, line), check('contact.address.district', m[4]!.trim(), line)];
  return [
    ...(m[1] ? [check('contact.address.province', m[1], line)] : []),
    check('contact.address.city', m[2]!, line),
    ...(m[3] ? [check('contact.address.district', m[3], line)] : []),
    check('contact.address.street', m[4]!.trim(), line),
  ];
}

const CITIES =
  /^(?:北京|上海|天津|重庆|广州|深圳|珠海|佛山|东莞|中山|惠州|杭州|宁波|温州|绍兴|嘉兴|南京|苏州|无锡|常州|南通|徐州|成都|绵阳|武汉|宜昌|长沙|西安|郑州|洛阳|青岛|济南|烟台|沈阳|大连|哈尔滨|长春|石家庄|太原|合肥|芜湖|南昌|福州|厦门|泉州|昆明|贵阳|南宁|海口|三亚|兰州|西宁|银川|乌鲁木齐|呼和浩特|香港|澳门|台北)市?$/;
const PROVINCE_FIRST = /^((?:河北|山西|辽宁|吉林|黑龙江|江苏|浙江|安徽|福建|江西|山东|河南|湖北|湖南|广东|海南|四川|贵州|云南|陕西|甘肃|青海|内蒙古|广西|西藏|宁夏|新疆)省?)\s*(\p{Script=Han}{2,5})$/u;
/** "Greater Melbourne Area", as a LinkedIn profile saved as a file has it. */
const GREATER = /^(?:Greater )?(\p{Lu}[\p{L} ]{2,24}?) (?:Metropolitan )?Area$/u;

const TOWN_COUNTRY = /^(\p{Lu}[\p{L} ]{2,24}?),\s*(New Zealand|NZ|Singapore|United Kingdom|UK|Australia|China|India|Malaysia|Canada|Ireland|Indonesia|Vietnam|Japan|Germany|France|Netherlands|Switzerland|Austria|Belgium|Sweden|Norway|Denmark|Finland|Italy|Spain|Portugal|Poland|South Korea|Thailand|Philippines|United States|USA|United Arab Emirates|UAE)$/u;

const CA_PROVINCE = 'AB|BC|MB|NB|NL|NS|NT|NU|ON|PE|PEI|QC|SK|YT';
const US_STATE = 'AL|AK|AZ|AR|CA|CO|CT|DE|DC|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WV|WI|WY';
/** "Toronto, ON, Canada", "Austin, TX 78701". */
export const NORTH_AMERICA = new RegExp(`^(\\p{Lu}[\\p{L} .'-]{1,28}?),\\s*(?:(${CA_PROVINCE})|(${US_STATE}))(?:,?\\s+((?:[A-Z]\\d[A-Z]\\s?\\d[A-Z]\\d)|\\d{5}))?(?:,?\\s*(?:Canada|USA|United States))?$`, 'u');

/** 求职意向：财务会计 | 南京 | 6000-8000元/月 | 一周内到岗: what follows the job, with no label of its own. */
export const isWish = (text: string): boolean => /^\s*(?:求职意向|求职岗位|应聘职位|应聘岗位|意向岗位|意向职位|期望职位|期望岗位|目标岗位|目标职位)\s*[:：]/.test(toSimplified(text));
export function wishesAfter(lines: readonly TextLine[], own: Iterable<number>, locale: 'zh-CN' | 'en-AU'): DraftField[] {
  for (const i of own) {
    if (!isWish(lines[i]!.text)) continue;
    const parts = lines[i]!.text.split(/\s*[|｜]\s*|\s[/／]\s|\s{2,}|　+/).slice(1).map((p) => p.trim()).filter((p) => p && !/[:：]/.test(p));
    const out: DraftField[] = [];
    for (const part of parts) {
      const t = toSimplified(part);
      if (t.split(/[/、,，]/).every((c) => CITIES.test(c.trim()))) out.push(check('jobIntention.cities', part, i));
      else if (/^(?:全职|兼职|实习)$/.test(t)) continue;
      else if (/到岗|入职|随时/.test(t)) out.push(...readStart(part.replace(/\s*(?:可|内)?(?:到岗|入职)$/, (m) => (m.includes('内') ? '内' : '')), i));
      else if (/\d\s*[kK千万]|元|[/／]\s*月/.test(t)) out.push(...readWantedPay(part, i, locale));
    }
    return out;
  }
  return [];
}

/** A town by itself among the contact details, or on a line right after the name. */
export function readTown(lines: readonly TextLine[], own: readonly number[], nameLine: number): DraftField[] {
  for (const i of own) {
    for (const part of lines[i]!.text.split(/\s*[|｜•·,，]\s*|\s{2,}|　+/)) {
      const t = toSimplified(part.trim());
      if (CITIES.test(t)) return [check('contact.address.city', part.trim(), i)];
      // 山东青岛: the city is known, so what stands before it is its province.
      const far = PROVINCE_FIRST.exec(t);
      if (far && CITIES.test(far[2]!)) return [check('contact.address.province', far[1]!, i), check('contact.address.city', far[2]!, i)];
    }
  }
  for (const i of own) {
    for (const part of lines[i]!.text.split(/\s*[|｜•·]\s*|\s{2,}|　+/)) {
      const m = NORTH_AMERICA.exec(part.trim());
      if (m) return [check('contact.address.city', m[1]!, i), check('contact.address.province', (m[2] ?? m[3])!, i), ...(m[4] ? [check('contact.address.postcode', m[4], i)] : []), check('contact.address.country', m[2] ? 'Canada' : 'United States', i)];
    }
  }
  if (nameLine < 0) return [];
  // "Auckland, New Zealand" on the name's line or just under it.
  for (let i = nameLine; i <= nameLine + 3 && i < lines.length; i++) {
    for (const part of lines[i]!.text.split(/\s*[|｜•·]\s*|\s{2,}|　+/)) {
      const m = TOWN_COUNTRY.exec(part.trim());
      if (m) return [check('contact.address.city', m[1]!, i), check('contact.address.country', m[2] === 'NZ' ? 'New Zealand' : m[2] === 'UK' ? 'United Kingdom' : m[2]!, i)];
    }
  }
  for (let i = nameLine + 1; i <= nameLine + 3 && i < lines.length; i++) {
    const m = GREATER.exec(lines[i]!.text.trim());
    if (m) return [check('contact.address.city', m[1]!, i)];
  }
  return [];
}

export const JOB_END = /(?:工程师|经理|专员|助理|设计师|分析师|顾问|实习生|架构师|运营|开发|会计|出纳|教师|编辑|文员|管培生|研究员)$/;
const JOB_EN = /^(?:(?:Senior|Junior|Graduate|Lead|Principal|Assistant|Associate) )?(?:\p{Lu}[\p{L}&/-]* ){0,3}(?:Engineer|Developer|Analyst|Designer|Manager|Consultant|Accountant|Coordinator|Officer|Specialist|Administrator|Teacher|Nurse|Educator|Technician|Architect|Scientist)$/u;

/** "陈一诺 | 前端开发工程师", or the line under the name: the job a resume is written for. */
export function readWantedJob(lines: readonly TextLine[], nameLine: number, firstHeading: number): DraftField[] {
  if (nameLine < 0) return [];
  for (let i = nameLine; i <= nameLine + 1 && i < lines.length && (firstHeading < 0 || i < firstHeading || nameLine > firstHeading); i++) {
    for (const part of lines[i]!.text.split(/\s*[|｜•·]\s*|\s{2,}|　+|\s+[–—-]\s+|(?<=^\p{Script=Han}{2,4})\s+(?=\p{Script=Han})/u)) {
      const t = part.trim();
      if (t.length > 40 || /[\d@:：]/.test(t)) continue;
      if ((/^\p{Script=Han}[\p{Script=Han}A-Za-z/]{1,13}$/u.test(t) && JOB_END.test(toSimplified(t))) || JOB_EN.test(t)) return [check('jobIntention.positions', t, i)];
    }
  }
  return [];
}

/** 求职意向 as a heading, and 后端开发工程师 · 深圳、杭州 · 到岗时间：2026-07 under it: the part made of jobs only. */
export function jobsUnderWish(lines: readonly TextLine[], section: readonly number[]): DraftField[] {
  for (const i of section.slice(0, 2)) {
    for (const part of lines[i]!.text.split(/\s*[|｜•·]\s*|\s{2,}|　+/)) {
      const jobs = part.split(/\s*[、,，]\s*|\s+[/／]\s+/).map((x) => x.trim()).filter(Boolean);
      if (jobs.length > 0 && jobs.length <= 5 && jobs.every((t) => t.length <= 40 && !/[\d@:：]/.test(t) && (JOB_END.test(toSimplified(t)) || JOB_EN.test(t)))) return [check('jobIntention.positions', jobs.join('、'), i)];
    }
  }
  return [];
}

/**
 * The name in a file whose side column comes first: the line whose words are all in the applicant's own e-mail or profile
 * address, or the largest line there is.
 */
export function nameAfterSideColumn(lines: readonly TextLine[], links: readonly string[], looksLikeName: (text: string) => boolean): { text: string; line: number } | null {
  const slug = links.map((l) => l.toLowerCase().replace(/@.*$/, '').replace(/^.*linkedin\.com\/in\//, '')).join(' ');
  const top = lines.slice(0, 80).map((l, line) => ({ text: (l.cells[0] ?? l.text).trim(), line, size: l.fontSize })).filter((x) => looksLikeName(x.text));
  const named = slug ? top.find((x) => /[A-Za-z]/.test(x.text) && x.text.toLowerCase().split(/\s+/).every((w) => w.length > 1 && slug.includes(w.replace(/[^a-z]/g, '')))) : undefined;
  if (named) return named;
  const largest = Math.max(0, ...lines.map((l) => l.fontSize));
  const alone = lines.filter((l) => l.fontSize >= largest - 0.1).length <= 2;
  return alone ? (top.find((x) => x.size >= largest - 0.1) ?? null) : null;
}
