// Reads an invitation the applicant pastes (an e-mail, a text message, a chat): what it is, when, how long, where, and
// which application it belongs to. Everything found is shown to the applicant to check before it is saved. Pure.
import { shiftDate } from './events';
import { companyKey } from './related';
import type { ApplicationEvent, ApplicationRecord, EventKind } from './schema';

export interface Invitation {
  kind: EventKind;
  /** YYYY-MM-DD; null when the text gives no day. */
  date: string | null;
  time: string | null;
  minutes: number | null;
  /** 一面, 在线测评, Second interview. */
  title: string;
  /** A meeting link, else a meeting number, else an address. */
  place: string;
  /** The day is the last day to do it, not the day it happens. */
  isDeadline: boolean;
  /** A time zone the text names that may not be this computer's. */
  zone: string | null;
  /** 03/04/2027 can be read two ways. */
  unsure: boolean;
  /** Further days in the text, for an invitation that lets the applicant choose. */
  others: { date: string; time: string | null }[];
  /** The text moves an appointment made before, or calls it off. */
  change: 'moved' | 'cancelled' | null;
  /** When it was to be before it moved, as far as the text says. */
  was: { date: string; time: string | null } | null;
}

const pad = (n: number) => String(n).padStart(2, '0');
const real = (y: number, m: number, d: number): string | null => {
  const date = new Date(Date.UTC(y, m - 1, d));
  return m >= 1 && m <= 12 && d >= 1 && date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null;
};

// ---- days ------------------------------------------------------------------------------------------------------------

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_WORD = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const monthOf = (word: string): number => MONTHS.indexOf(word.slice(0, 3).toLowerCase()) + 1;
const WEEK_ZH = '一二三四五六日天';
const WEEK_EN = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

interface Found {
  at: number;
  end: number;
  date: string;
  unsure: boolean;
}

/** 1 for Monday to 7 for Sunday. */
const weekday = (date: string): number => {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay() || 7;
};

export function daysIn(text: string, today: string): Found[] {
  const found: Found[] = [];
  const thisYear = Number(today.slice(0, 4));
  /** A day without its year is the next one there is. An invitation sent a few days ago may name a day just gone. */
  const nextYearOf = (m: number, d: number): string | null => {
    const date = real(thisYear, m, d);
    return date && date < shiftDate(today, -30) ? real(thisYear + 1, m, d) : (date ?? real(thisYear + 1, m, d));
  };
  const add = (match: RegExpExecArray, date: string | null, unsure = false) => {
    if (!date || found.some((f) => match.index < f.end && match.index + match[0].length > f.at)) return;
    found.push({ at: match.index, end: match.index + match[0].length, date, unsure });
  };
  const each = (re: RegExp, read: (m: RegExpExecArray) => void) => {
    for (let m = re.exec(text); m; m = re.exec(text)) read(m);
  };
  each(/(20\d{2})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]?/g, (m) => add(m, real(+m[1]!, +m[2]!, +m[3]!)));
  each(/(?<!\d)(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/g, (m) => add(m, real(+m[1]!, +m[2]!, +m[3]!)));
  each(/(?<!\d)(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]/g, (m) => add(m, nextYearOf(+m[1]!, +m[2]!)));
  each(new RegExp(`(?<![\\d:])(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH_WORD}\\b\\.?,?(?:\\s+(20\\d{2}))?`, 'gi'), (m) => add(m, m[3] ? real(+m[3], monthOf(m[2]!), +m[1]!) : nextYearOf(monthOf(m[2]!), +m[1]!)));
  each(new RegExp(`\\b${MONTH_WORD}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?!\\s*[:.]\\d)(?:,?\\s+(20\\d{2}))?`, 'gi'), (m) => add(m, m[3] ? real(+m[3], monthOf(m[1]!), +m[2]!) : nextYearOf(monthOf(m[1]!), +m[2]!)));
  each(/(?<![\d/])(\d{1,2})\/(\d{1,2})\/(20\d{2})(?![\d/])/g, (m) => {
    const [a, b, y] = [+m[1]!, +m[2]!, +m[3]!];
    // Day first, as in Australia and Europe; when that cannot be, the other way round.
    add(m, real(y, b, a) ?? real(y, a, b), a <= 12 && b <= 12 && a !== b);
  });
  // 明晚8点: the 晚 is left to the time, which needs it.
  each(/大后天|后天|今天|明天|[今明](?=[早晚])/g, (m) => add(m, shiftDate(today, m[0] === '大后天' ? 3 : m[0] === '后天' ? 2 : m[0].startsWith('明') ? 1 : 0)));
  each(/\b(?:today|tonight|tomorrow)\b/gi, (m) => add(m, shiftDate(today, m[0].toLowerCase() === 'tomorrow' ? 1 : 0)));
  // A weekday counts only where no date stands: 12月28日(周一) has one already.
  if (found.length === 0) {
    const now = weekday(today);
    each(/(本|这|下下|下)?\s*(?:周|星期|礼拜)([一二三四五六日天])/g, (m) => {
      const day = Math.min(WEEK_ZH.indexOf(m[2]!) + 1, 7);
      const weeks = m[1] === '下' ? 7 : m[1] === '下下' ? 14 : 0;
      const off = day - now + weeks;
      add(m, shiftDate(today, off < 0 ? off + 7 : off));
    });
    each(new RegExp(`\\b(next\\s+|this\\s+)?(${WEEK_EN.join('|')})\\b`, 'gi'), (m) => {
      const off = WEEK_EN.indexOf(m[2]!.toLowerCase()) + 1 - now;
      // "Next Friday" can be this week's or the one after.
      add(m, shiftDate(today, off <= 0 ? off + 7 : off), /next/i.test(m[1] ?? ''));
    });
  }
  return found.sort((a, b) => a.at - b.at);
}

// ---- times -----------------------------------------------------------------------------------------------------------

interface Clock {
  at: number;
  end: number;
  h: number;
  m: number;
}

const ZH_NUM: Record<string, number> = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 十一: 11, 十二: 12 };

function clocksIn(text: string): Clock[] {
  const out: Clock[] = [];
  const add = (m: RegExpExecArray, h: number, min: number) => {
    if (h > 23 || min > 59 || out.some((c) => m.index < c.end && m.index + m[0].length > c.at)) return;
    out.push({ at: m.index, end: m.index + m[0].length, h, m: min });
  };
  const each = (re: RegExp, read: (m: RegExpExecArray) => void) => {
    for (let m = re.exec(text); m; m = re.exec(text)) read(m);
  };
  const half = (part: string | undefined, h: number): number => (/下午|晚|傍晚/.test(part ?? '') && h < 12 ? h + 12 : /中午/.test(part ?? '') && h < 11 ? h + 12 : /凌晨|早|上午/.test(part ?? '') && h === 12 ? 0 : h);
  each(/(凌晨|早上|早晨|上午|中午|下午|傍晚|晚上|晚)?\s*(?<![\d:：./])([01]?\d|2[0-4])\s*[:：]\s*([0-5]\d)(?![\d:：])(\s*(?:a\.?m\.?|p\.?m\.?)(?![a-z]))?/gi, (m) => {
    let h = half(m[1], +m[2]!);
    if (/p/i.test(m[4] ?? '') && h < 12) h += 12;
    if (/a/i.test(m[4] ?? '') && h === 12) h = 0;
    // 24:00 is the end of that day.
    if (h === 24) add(m, 23, 59);
    else add(m, h, +m[3]!);
  });
  each(/(凌晨|早上|早晨|上午|中午|下午|傍晚|晚上|晚)?\s*(?<![\d:：./-])(\d{1,2}|十[一二]?|[一二两三四五六七八九])\s*[点點时](?!间|长)\s*(?:(半)|([0-5]?\d)\s*分?|(一刻)|(三刻))?/g, (m) => {
    const n = /\d/.test(m[2]!) ? +m[2]! : (ZH_NUM[m[2]!] ?? 99);
    add(m, half(m[1], n), m[3] ? 30 : m[4] ? +m[4] : m[5] ? 15 : m[6] ? 45 : 0);
  });
  each(/(?<![\d:.])(1[0-2]|0?[1-9])(?:[.:]([0-5]\d))?\s*(a\.?m\.?|p\.?m\.?)(?![a-z])/gi, (m) => {
    const h = +m[1]! % 12;
    add(m, /p/i.test(m[3]!) ? h + 12 : h, m[2] ? +m[2] : 0);
  });
  // "2 - 3 pm": the first of a pair borrows the second's half of the day.
  each(/(?<![\d:.])(1[0-2]|[1-9])(?:[.:]([0-5]\d))?\s*(?:-|–|—|to)\s*(1[0-2]|[1-9])(?:[.:]([0-5]\d))?\s*(a\.?m\.?|p\.?m\.?)(?![a-z])/gi, (m) => {
    const end = (+m[3]! % 12) + (/p/i.test(m[5]!) ? 12 : 0);
    const start = +m[1]! % 12;
    const h = start + 12 < end || (start + 12 === end && +(m[2] ?? 0) < +(m[4] ?? 0)) ? start + 12 : start;
    if (h <= end) out.push({ at: m.index, end: m.index + m[1]!.length, h, m: +(m[2] ?? 0) });
  });
  return out.sort((a, b) => a.at - b.at);
}

// ---- the rest --------------------------------------------------------------------------------------------------------

const TITLES: readonly [RegExp, EventKind][] = [
  [/(?:在线|线上)?(?:测评|测试|笔试|机试|编程(?:测试|题))/, 'test'],
  [/\b(?:online |coding |technical |psychometric |aptitude )?(?:assessment|coding test|coding challenge|psychometric test|aptitude test)\b(?! cent)/i, 'test'],
  [/(?<![下上])第?[一二三四五1-5]\s*[轮次]?\s*(?:技术|业务|综合|视频|电话)?面(?:试)?|[初复终]\s*[试面](?:试)?|(?:HR|现场|线上|远程|人事|主管|总监|技术|业务|群|电话|视频|AI)\s*面(?:试)?|无领导小组(?:讨论|面试)?/i, 'interview'],
  [/\b(?:first|second|third|final|1st|2nd|3rd)[- ](?:round )?(?:stage )?(?:phone |video |technical |panel )?(?:interview|round)\b|\b(?:phone|video|technical|panel|group|behaviou?ral|hr) (?:interview|screen(?:ing)?|call)\b|\bassessment cent(?:re|er)\b/i, 'interview'],
  [/\bone[- ]way (?:video )?interview\b|\b(?:pre-?recorded|on-?demand) (?:video )?interview\b/i, 'interview'],
  [/电话(?:沟通|联系|交流|聊)|\b(?:phone|quick|introductory|intro|teams|zoom) (?:chat|call|conversation)\b/i, 'interview'],
  [/面试|\binterview\b/i, 'interview'],
  [/录用(?:通知|意向)|(?:被|获得?)\s*(?:录用|录取)|确认\s*offer|\boffer (?:letter|of employment)\b|\b(?:pleased|delighted) to offer\b/i, 'offer'],
];

const MEETING = /(?:zoom\.us|zoomgov|teams\.(?:microsoft|live)\.com|meet\.google\.com|webex\.com|meeting\.tencent\.com|voovmeeting\.com|vc\.feishu\.cn|larksuite\.com|dingtalk\.com|nowcoder\.com|hirevue\.com|codility\.com|hackerrank\.com|testgorilla|shl\.com|calendly\.com|sparkhire|vidcruiter|beisen\.com|italent\.cn|mokahr\.com|acmcoder|yunxiao|cubiks)/i;

/** A street address someone is asked to come to, inside a sentence. */
const GO_TO = /(?:到|至|前往|来到?|在)\s*((?![^\s，。；,;]*(?:公众号|官网|邮箱|平台))[^\s，。；,;\n]{2,60}?(?:大厦|大楼|园区|中心|广场|酒店|校区|会议室|\d+\s*[号楼层室座])[^\s，。；,;\n]{0,20}?)(?=参加|进行|面试|笔试|[，。；,;\s]|$)/;
/** "is now in Level 4, 12 Example Street, Footscray VIC 3011", and not the address in a signature or the old one. */
const GO_TO_EN = new RegExp(
  String.raw`(?<!\b(?:instead of|rather than|not|no longer|previously|originally|was)\s{1,3}(?:held\s)?)\b(?:at|in|to|is now|is|visit)\s+(?:(?:our|the)\s\w+,?\s(?:at|on)\s)?` +
    String.raw`((?:(?:[Ll]evel|[Ss]uite|[Uu]nit|[Ss]hop|[Ff]loor|[Rr]oom|[Bb]uilding|[Gg]round [Ff]loor)\s?[A-Z]?\d{0,4}[A-Z]?\s?[,/]\s?){0,3}\d{1,5}[A-Za-z]?(?:\s?[-–/]\s?\d{1,5})?\s(?:\p{Lu}[\p{L}'’.-]*\s){1,4}` +
    String.raw`(?:Street|St|Road|Rd|Avenue|Ave|Lane|Ln|Drive|Dr|Parade|Pde|Highway|Hwy|Boulevard|Blvd|Place|Pl|Terrace|Tce|Court|Ct|Crescent|Cres|Quay|Square|Way|Close|Esplanade)\b(?:(?:\.?,)?\s\p{Lu}[\p{L}'’-]+(?:\s\p{Lu}[\p{L}'’-]+){0,2}(?:,?\s\d{4,5}\b)?)?)`,
  'u',
);
/** Answered alone, to a camera, by a last day. */
const ALONE = /\bone[- ]way\b|hirevue|spark ?hire|vidcruiter|\b(?:pre-?recorded|on-?demand)\b|录(?:播|制)|AI\s*面/i;
/** The day to answer by, or to ask for another one: no choice of appointment. */
const TO_ANSWER_BY = /(?:改期|回复|确认|答复|\breply|\brespond|\blet us know|\breschedul)[^。\n]{0,16}$/i;

function placeIn(text: string): string {
  const links = (text.match(/https?:\/\/[^\s<>"'，。；、）)\]】\p{Script=Han}]+/giu) ?? []).map((l) => l.replace(/[.,;:!?]+$/, ''));
  const meeting = links.find((l) => MEETING.test(l));
  if (meeting) return meeting;
  const number = /(?:会议(?:号码?|\s*ID)|(?:腾讯|飞书|钉钉|zoom|voov)\s*(?:视频)?会议|meeting\s*(?:id|number))\s*(?:为|是|is)?\s*[:：]?\s*(\d[\d\s-]{6,16}\d)/i.exec(text);
  const code = /(?:会议|入会)?\s*(?:密码|passcode|password)\s*(?:为|是|is)?\s*[:：]\s*([A-Za-z0-9]{3,12})/i.exec(text);
  if (number) return `${number[1]!.trim()}${code ? ` / ${code[1]}` : ''}`;
  const address = /(?:面试|笔试|考试)?(?:地址|地点)(?:\s*(?:为|是|在)?\s*[:：]\s*|[ \t]{1,4}(?=\p{Script=Han}))([^\n]{3,200}?)(?=\s{2,}|\n|$)|\b(?:location|venue|address|where)\s*[:：]\s*([^\n]{3,200})/iu.exec(text);
  const said = (address?.[1] ?? address?.[2] ?? '').replace(/\s*[,;。；(（]\s*(?:请|带上|携带|联系|电话|收到|届时|如[需有]|please|bring|ask for|contact).*$/i, '').trim().replace(/[。；;]+$/, '');
  if (said) return said;
  // 请于1月8日上午10点到文一路100号蓝海大厦3楼参加面试.
  const goTo = GO_TO.exec(text)?.[1];
  if (goTo) return goTo;
  const street = GO_TO_EN.exec(text)?.[1];
  if (street) return street.trim();
  return links[0] ?? '';
}

function minutesIn(text: string): number | null {
  const m =
    /(?:时长|时间|预计|大约|大概|约|全程|持续)[^\d\n提]{0,8}(\d{1,3})\s*(?:-|~|到|至)?\s*(\d{1,3})?\s*(分钟|小时|min)/i.exec(text) ??
    /\b(\d{1,3})(?:\s*(?:-|–|to)\s*(\d{1,3}))?[- ]?(minutes?|mins?|hours?)\b(?!\s*(?:early|before|prior|in advance|ahead))/i.exec(text);
  if (!m) {
    const said = /(?<!提前\s?|提早\s?)(半|[一1两2]\s*个?半?)\s*个?\s*(?:小时|钟头)|\b(half an|an) hour\b/i.exec(text);
    if (!said) return null;
    if (said[2]) return /half/i.test(said[2]) ? 30 : 60;
    return (/[一1]/.test(said[1]!) ? 60 : /[两2]/.test(said[1]!) ? 120 : 0) + (said[1]!.includes('半') ? 30 : 0);
  }
  const n = +(m[2] ?? m[1]!) * (/小时|hour/i.test(m[3]!) ? 60 : 1);
  return n >= 5 && n <= 480 ? n : null;
}

const LAST_DAY = /(?:截止|之前|以前|前(?:完成|提交|参加|作答|回复|确认)|前\s*[,，。]|有效期至|\bby\b|\bbefore\b|\bdeadline\b|\bno later than\b|\bexpires?\b|\bdue\b)/i;

const ZONE = /(?<=^Time zone: )[^\n]{2,60}|北京时间|东京时间|(?:GMT|UTC)\s*[+-]?\s*\d{0,2}(?::?\d{2})?|\b(?:A[EWC](?:S|D)T|NZ[SD]T|[EPCM][SD]T|BST|CET|CEST|SGT|HKT|JST)\b|\b(?:Sydney|Melbourne|Perth|London|Singapore|Hong Kong|New York|Beijing) time\b/m;

/** 如需改期请回复, "if you need to reschedule": what could happen, not what did. */
const ONLY_IF = /如(?:需|果|若|要|有)?|若|是否|可以|可(?=申请|联系)|无法|不能|\b(?:if|should you|need to|would like to|want to|unable to|can(?:not|'t)?|may|to request)\b/i;
const MOVED = /(?:改期|调整|变更|更改|修改|推迟|延期|延后|顺延|提前)\s*(?:至|到|为)|改\s*(?:到|至|为|在)|改期|新的?\s*(?:面试|笔试)?时间|\b(?:reschedul|postpon)ed(?:\s+(?:to|for|until))?\b|\bmoved\s+(?:to|from)\b|\bnew (?:interview )?(?:date|time)\b/gi;
const CANCELLED = /(?:面试|笔试|测评|安排|[一二三四五初复终]面|[初复]试)[^。\n]{0,24}取消|取消[^。\n]{0,16}(?:面试|笔试|测评|[一二三四五初复终]面|[初复]试)|\b(?:interview|assessment|call|meeting)\b[^.\n]{0,60}\b(?:cancell?ed|called off)\b|\bcancel(?:l?ing)?\s+(?:your|the|our)\s+(?:\w+\s+){0,3}(?:interview|assessment|call|meeting)\b/gi;
/** The day that no longer holds: 原定于1月6日, "originally on 6 January". */
const WAS = /(?:原(?:定|来|本|计划|安排)?|之前|此前|\bfrom|\boriginal(?:ly)?|\bwas)[^。\n\d]{0,24}$/i;

/** Where the text says so, and not as something the applicant may ask for; -1 when it does not. */
function saidAt(re: RegExp, text: string): number {
  let at = -1;
  for (const m of text.matchAll(re)) {
    const from = Math.max(text.lastIndexOf('。', m.index), text.lastIndexOf('\n', m.index), text.lastIndexOf(', ', m.index), text.lastIndexOf('. ', m.index), text.lastIndexOf(',', m.index)) + 1;
    if (!ONLY_IF.test(text.slice(from, m.index + 2))) at = Math.max(at, m.index + m[0].length);
  }
  return at;
}

export function readInvitation(raw: string, today: string): Invitation {
  const text = raw.normalize('NFKC').replace(/\r\n?/g, '\n');
  const everyDay = daysIn(text, today);
  const movedAt = saidAt(MOVED, text);
  const change: Invitation['change'] = movedAt >= 0 ? 'moved' : saidAt(CANCELLED, text) >= 0 ? 'cancelled' : null;
  const isOld = (d: Found): boolean => WAS.test(text.slice(Math.max(0, d.at - 30), d.at));
  const after = everyDay.filter((d) => d.at >= movedAt && !isOld(d));
  // 改到下午4点 keeps the day and gives a new time.
  const newDays = change === 'moved' ? (after.length > 0 ? after : everyDay.filter((d) => !isOld(d))) : everyDay;
  const days = newDays.length > 0 ? newDays : everyDay;
  const clocks = clocksIn(text);
  // The day that has a time beside it is the appointment; a date in a signature or a sent line rarely has one.
  const timeFor = (d: Found): Clock | undefined =>
    clocks.find((c) => c.at >= d.end && c.at - d.end <= 40 && !text.slice(d.end, c.at).includes('\n\n')) ?? clocks.find((c) => c.end <= d.at && d.at - c.end <= 12);
  const invites = (d: Found): number => {
    const around = text.slice(Math.max(0, d.at - 40), d.end + 40);
    const line = text.slice(text.lastIndexOf('\n', d.at) + 1, d.at);
    return (timeFor(d) ? 3 : 0) + (/面试|笔试|测评|时间|interview|assessment|when|date|time/i.test(around) ? 1 : 0) + (d.date >= today ? 2 : 0) - (/^\s*(?:发件|发送|日期|sent|on\b.*wrote|from)/i.test(line) ? 3 : 0);
  };
  const best = [...days].sort((a, b) => invites(b) - invites(a) || a.at - b.at)[0];
  const sameDay = change === 'moved' && after.length === 0 ? clocks.find((c) => c.at >= movedAt - 1) : undefined;
  const clock = sameDay ?? (best ? timeFor(best) : clocks[0]);
  const old = change === 'moved' ? (sameDay ? best : everyDay.find((d) => !days.includes(d))) : undefined;
  const at = (c: Clock | undefined): string | null => (c ? `${pad(c.h)}:${pad(c.m)}` : null);
  // 14:00-15:00 gives the length.
  const until = clock ? clocks.find((c) => c.at >= clock.end && /^\s*(?:-|–|—|~|～|至|到|to|until)\s*(?:下午|上午|晚上)?\s*$/i.test(text.slice(clock.end, c.at))) : undefined;
  const apart = clock && until ? until.h * 60 + until.m - clock.h * 60 - clock.m : 0;
  // 下午2:30-3:15 says 下午 once, for both.
  const span = apart < 0 ? apart + 720 : apart;
  const near = best ? text.slice(Math.max(0, Math.min(best.at, clock?.at ?? best.at) - 16), (clock && clock.at > best.at ? clock.end : best.end) + 14) : '';
  const [word, kind] = (() => {
    for (const [re, k] of TITLES) {
      const m = re.exec(text);
      if (m) return [m[0].replace(/\s+/g, ' ').trim(), k] as const;
    }
    return ['', 'interview' as EventKind] as const;
  })();
  const isDeadline = LAST_DAY.test(near) && (kind !== 'interview' || ALONE.test(text));
  const answersBy = (d: Found): boolean => TO_ANSWER_BY.test(text.slice(Math.max(0, d.at - 24), d.at));
  const seen = new Set([best?.date]);
  const others = days
    .filter((d) => d !== best && d.date >= today && timeFor(d) && !answersBy(d) && !seen.has(d.date) && seen.add(d.date) !== undefined)
    .slice(0, 5)
    .map((d) => ({ date: d.date, time: ((c) => (c ? `${pad(c.h)}:${pad(c.m)}` : null))(timeFor(d)) }));
  return {
    kind,
    date: best?.date ?? null,
    time: at(clock),
    minutes: span >= 5 && span <= 480 ? span : minutesIn(text),
    title: /^(?:面试|interview|(?:pleased|delighted) to offer|(?:被|获得?)\s*(?:录用|录取)|确认\s*offer)$/i.test(word) ? '' : word.slice(0, 80),
    place: placeIn(text).slice(0, 500),
    isDeadline,
    zone: ZONE.exec(text)?.[0].trim() ?? null,
    unsure: best?.unsure ?? false,
    others: change ? [] : others,
    change,
    was: old ? { date: old.date, time: at(timeFor(old)) } : null,
  };
}

const INVITES = /邀请|诚邀|邀约|恭喜|(?:想|希望)[^。\n]{0,4}约(?:您|你|一)|(?:您|你)[^。\n]{0,6}方便吗|\b(?:are|would) you (?:be )?(?:free|available)\b|\bplease complete\b|请(?:您|你|准时|按时|提前|于|在)|(?:您|你)的?(?:简历)?(?:已)?通过|\binvit(?:e|ed|ation|ing)\b|\b(?:schedul|confirm)\w*\b.{0,40}\b(?:interview|call|assessment)\b|\byour\s+(?:\w+\s+){0,3}(?:interview|assessment)\b/i;
const ADVERT = /网申|投递(?:链接|方式|入口|时间)|内推码|招聘(?:岗位|对象|简章)|岗位职责|任职(?:要求|资格)|\bapply (?:now|by|here|at|via)\b|\bresponsibilities\b|\bwe(?:'re| are) hiring\b/i;

/** Shared text that asks the applicant to come, not one that tells of a job: it names a day and it speaks to them. */
export function soundsLikeInvitation(text: string, today: string): boolean {
  if (!INVITES.test(text) || ADVERT.test(text)) return false;
  return TITLES.some(([re]) => re.test(text)) && readInvitation(text, today).date !== null;
}

/** The applications an invitation may be for: those whose company or job it names, best first. */
export function recordsNamed<T extends Pick<ApplicationRecord, 'id' | 'company' | 'position' | 'status' | 'updatedAt'>>(records: readonly T[], text: string): T[] {
  const plain = companyKey(text);
  return records
    .map((record) => {
      const key = companyKey(record.company);
      const company = key.length >= 2 && plain.includes(key) ? 2 + Math.min(1, key.length / 12) : 0;
      const job = companyKey(record.position);
      return { record, score: company + (job.length >= 3 && plain.includes(job) ? 1 : 0) - (record.status === 'closed' ? 0.5 : 0) };
    })
    .filter((x) => x.score >= 1)
    .sort((a, b) => b.score - a.score || b.record.updatedAt - a.record.updatedAt)
    .map((x) => x.record);
}

/** The date on the record that a message moves or calls off: the one on the day it names, else the only one ahead. */
export function eventMeant(events: readonly ApplicationEvent[] | undefined, invitation: Invitation, today: string): ApplicationEvent | null {
  if (!invitation.change) return null;
  const ahead = (events ?? []).filter((e) => !e.done && e.date >= today);
  const day = invitation.change === 'moved' ? invitation.was?.date : invitation.date;
  const same = ahead.filter((e) => e.date === day);
  const kind = (list: ApplicationEvent[]) => list.filter((e) => e.kind === invitation.kind);
  if (day && same.length > 0) return kind(same)[0] ?? same[0]!;
  // A day was named and nothing is on it: better to say so than to change another one.
  if (day) return null;
  const only = kind(ahead);
  return only.length === 1 ? only[0]! : null;
}

/** The same appointment at its new time. What was prepared for it stays. */
export function movedTo(old: ApplicationEvent, next: ApplicationEvent): ApplicationEvent {
  const { time: _time, there: _there, minutes, ...rest } = old;
  const notes = [old.notes, next.notes].filter(Boolean).join('\n\n').slice(0, 4000);
  return {
    ...rest,
    date: next.date,
    title: next.title || old.title,
    place: next.place || old.place,
    notes,
    ...(next.time ? { time: next.time, minutes: next.minutes ?? minutes ?? 60, ...(next.there ? { there: next.there } : {}) } : {}),
  };
}

/** The calendar entry an invitation makes, for the applicant to check; the date is empty when none was found. */
export function eventOf(invitation: Invitation, text: string, id: string, keepText: boolean): ApplicationEvent {
  return {
    id,
    kind: invitation.kind,
    date: invitation.date ?? '',
    ...(invitation.time ? { time: invitation.time, minutes: invitation.minutes ?? 60 } : {}),
    title: invitation.title,
    place: invitation.place,
    notes: keepText ? text.trim().slice(0, 4000) : '',
    done: false,
  };
}
