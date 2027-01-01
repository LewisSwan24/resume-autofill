// A job passed on as text: a group message, a friend's referral, a post copied from a public account. Company, position,
// place, pay, closing date and link, read from its lines; the whole text is kept as the job's description. What it does
// not say stays empty. Pure.
import { JOB_PAGE_TEXT_MAX, PAY_RANGE, labelled, readDate } from './jobPage';

export interface JobPost {
  company: string;
  position: string;
  city: string;
  salary: string;
  deadline?: { date: string; time?: string };
  /** The link to apply, else the first one there is; empty when there is none. */
  url: string;
  text: string;
}

const LINK = /https?:\/\/[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]+/g;
const APPLY_LINE = /投递|网申|申请|报名|官网|链接|apply|application|careers?/i;
const CLOSING = /截止|截至|deadline|closes?\b|closing|apply by/i;
const cut = (text: string, max: number): string => text.replace(/\s+/g, ' ').trim().slice(0, max).replace(/[\ud800-\udbff]$/, '');
/** Decoration a message carries around its words. */
const bare = (line: string): string => line.replace(/^[\s\p{Extended_Pictographic}\uFE0F\u200D*•·▪◆●■★☆✅➤►#>\-–—]+/u, '').replace(/[\s*★☆]+$/u, '').trim();

function linkIn(lines: readonly string[]): string {
  const found = lines.flatMap((line, i) => (line.match(LINK) ?? []).map((url) => ({ url: url.replace(/[).,;:!?'\]]+$/, ''), near: APPLY_LINE.test(`${lines[i - 1] ?? ''} ${line.replace(LINK, '')}`) })));
  return (found.find((f) => f.near) ?? found[0])?.url ?? '';
}

/** 12月31日 in a message of November is this year's; in one of late December, 1月5日 is next year's. */
function withoutYear(text: string, today: string): string | null {
  const m = /(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]|(?<![\d/.-])(\d{1,2})[/.](\d{1,2})(?![\d/.-])/.exec(text);
  if (!m) return null;
  const month = Number(m[1] ?? m[3]);
  const day = Number(m[2] ?? m[4]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const year = Number(today.slice(0, 4));
  const on = (y: number) => readDate(`${y}-${month}-${day}`)?.date ?? null;
  const own = on(year);
  // Up to a month back is a date gone by, not one eleven months ahead.
  const monthsBack = Number(today.slice(5, 7)) - month;
  return own && own < today && monthsBack > 1 ? on(year + 1) : own;
}

function closing(lines: readonly string[], today: string): JobPost['deadline'] {
  for (const line of lines) {
    const at = line.search(CLOSING);
    if (at < 0) continue;
    // 截止时间：12月31日, and also 12月31日截止.
    for (const part of [line.slice(at, at + 60), line.slice(Math.max(0, at - 30), at)]) {
      const whole = readDate(part);
      if (whole) return whole;
      const date = /[月/.]/.test(part) ? withoutYear(part, today) : null;
      if (!date) continue;
      const late = /(?<!\d)24[:：]00/.test(part);
      const time = late ? ['', '23', '59'] : /(?<!\d)([01]?\d|2[0-3])[:：]([0-5]\d)/.exec(part);
      return { date, ...(time ? { time: `${time[1]!.padStart(2, '0')}:${time[2]}` } : {}) };
    }
  }
  return undefined;
}

const COMPANY_NAME = /([\p{Script=Han}A-Za-z0-9（）()·&]{2,30}?(?:公司|集团|银行|研究院|研究所|事务所|证券|基金|保险|科技|大学|医院))/u;
const HIRING = /^(?:【([^】]{2,30})】|\[([^\]]{2,30})\]|([\p{Script=Han}A-Za-z0-9&.· ]{2,24}?))\s*(?:20\d{2}|\d{2})?(?:届)?\s*(?:校园|社会|春季|秋季|春|秋|暑期|日常|实习生?|内部)?\s*(?:招聘|校招|社招|内推|诚聘|急招|招募|招)/u;
const NOT_A_NAME = /^(?:内推|招聘|校招|实习|社招|急招|转发|扩散|重磅|最新|岗位|职位|全职|兼职|秋招|春招|远程|北京|上海|广州|深圳|杭州|成都)$/;

const EN_TITLE = /\b(?:analyst|engineer|developer|manager|designer|officer|coordinator|consultant|assistant|specialist|intern(?:ship)?|graduate|trainee|accountant|administrator|scientist|architect|adviser|advisor|representative|technician|teacher|nurse|tutor|associate|producer|editor|writer|researcher|cadet)\b/i;
const EN_PLACE = /\b(?:Sydney|Melbourne|Brisbane|Perth|Adelaide|Canberra|Hobart|Darwin|Gold Coast|Newcastle|Auckland|Wellington|Singapore|London|Hong Kong)\b|\b(?:NSW|VIC|QLD|SA|WA|TAS|ACT|NT)\b/;
const EN_PAY = /(?:A|AU|US)?\$\s?\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?\s?k?(?:\s?(?:-|–|—|to)\s?\$?\s?\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?\s?k?)?(?:\s?(?:p\.?a\.?|per (?:annum|year|hour|day|week)|an hour|\/ ?(?:hr|hour|day|year)))?(?:\s?(?:\+|plus)\s?super(?:annuation)?)?/i;
const ZH_DAY_PAY = /\d{2,4}(?:\s?[-–~]\s?\d{2,4})?\s?(?:元|块)?\s?[/每]\s?(?:天|日|小时|h)(?![a-z])/i;

interface Card {
  position: string;
  company: string;
  city: string;
}

/** A post in English with no labels: the title on a line of its own, then the company and the town. */
function cardOf(lines: readonly string[]): Card {
  const at = lines.slice(0, 5).findIndex((l) => l.length <= 70 && EN_TITLE.test(l) && !/[.!?:]$|\p{Script=Han}/u.test(l));
  if (at < 0) return { position: '', company: '', city: '' };
  // "Graduate Analyst | Harbour Labs | Sydney", or the same over two lines.
  const [title = '', ...beside] = lines[at]!.split(/\s+[|·•–—-]\s+/);
  const next = beside.length > 0 ? beside : (lines[at + 1] ?? '').length <= 70 && !/[.!?:]$/.test(lines[at + 1] ?? '') ? (lines[at + 1] ?? '').split(/\s*[|·•]\s*|\s+[–—-]\s+/) : [];
  const city = next.find((p) => EN_PLACE.test(p)) ?? '';
  const company = next.find((p) => p !== city && /^\p{Lu}/u.test(p) && !EN_PAY.test(p) && !/\b(?:hybrid|remote|on-?site|full[- ]time|part[- ]time|casual|contract|permanent)\b/i.test(p)) ?? '';
  return { position: title.trim(), company: company.trim(), city: city.trim() };
}

function companyIn(lines: readonly string[], text: string): string {
  const said = labelled(text, /公司(?:名称|简称)?|企业(?:名称)?|单位(?:名称)?|company|employer|organi[sz]ation/, 60);
  if (said) return said;
  for (const line of lines.slice(0, 6)) {
    const hiring = HIRING.exec(line);
    const name = (hiring?.[1] ?? hiring?.[2] ?? hiring?.[3] ?? '').trim();
    if (name && !NOT_A_NAME.test(name)) return name;
    const legal = COMPANY_NAME.exec(line)?.[1];
    if (legal && line.length <= 60) return legal;
  }
  return /\b(?:at|join)\s+([A-Z][\w&.' ]{1,40}?)(?=[,.!\n]| is\b| as\b|$)/m.exec(text)?.[1]?.trim() ?? '';
}

function positionIn(lines: readonly string[], text: string): string {
  const said = labelled(text, /(?:招聘|应聘|内推|实习|开放)?(?:岗位|职位)(?:名称)?|position|job title|role|title/, 80);
  if (said) return said.split(/[、,，;；/]\s*/)[0]!.trim();
  const words = /[\p{Script=Han}A-Za-z0-9+#/&（）() -]{2,30}(?:工程师|实习生|管培生|专员|经理|助理|分析师|设计师|顾问|运营|开发|产品|会计|教师|研究员|代表|主管)/u;
  for (const whole of lines.slice(0, 12)) {
    // Everything on one line: the title stands before the closing date and the link.
    const line = whole.replace(/\s*(?:截止|报名|投递|网申|链接|https?:\/\/|\b(?:apply|clos(?:es|ing)))[^]*$/i, '');
    const hit = line.length <= 60 ? words.exec(line)?.[0] : undefined;
    if (hit) return hit.replace(/^.*(?:招聘|内推|诚聘|急招|招)\s*/u, '').trim();
  }
  return /\b(?:hiring|looking for|seeking)\s+(?:an?\s+)?([A-Z][\w/+& -]{2,60}?)(?=\s+(?:to|in|at|for|who)\b|[,.!\n]|$)/m.exec(text)?.[1]?.trim() ?? '';
}

/** Null for text too short to be about a job. `today` is a local day. */
export function readJobPost(raw: string, today: string): JobPost | null {
  const text = raw.replace(/\r\n?/g, '\n').trim();
  if (text.length < 12) return null;
  const lines = text.normalize('NFKC').split('\n').map(bare).filter(Boolean);
  const plain = lines.join('\n');
  const deadline = closing(lines, today);
  const card = cardOf(lines);
  return {
    company: cut(companyIn(lines, plain) || card.company, 80),
    position: cut(positionIn(lines, plain) || card.position, 80),
    city: cut(labelled(plain, /(?:工作|办公|实习)?(?:地点|城市|地址)|base|(?:work )?location/, 60) || (/(?:^|[\s，,；;])base(?:地)?\s*(?:在|[:：])?\s*([\p{Script=Han}]{2,8}(?:[/、][\p{Script=Han}]{2,8}){0,4})/iu.exec(plain)?.[1] ?? '') || card.city, 80),
    salary: cut(labelled(plain, /薪资(?:范围|待遇)?|薪酬|待遇|月薪|年薪|日薪|salary|pay/, 60) || (PAY_RANGE.exec(plain)?.[0] ?? EN_PAY.exec(plain)?.[0] ?? ZH_DAY_PAY.exec(plain)?.[0] ?? ''), 80),
    ...(deadline ? { deadline } : {}),
    url: linkIn(lines),
    text: text.slice(0, JOB_PAGE_TEXT_MAX),
  };
}
