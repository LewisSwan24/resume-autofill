// The job a page describes: its title, company, place, pay, closing date and description. Many careers sites state it as
// data for search engines (schema.org JobPosting); elsewhere it is read from the page around its headings. Only what the
// page says, and only text: nothing on the page is followed or run.
import { jobContextOf } from './jobContext';
import type { JobLink } from './jobLinks';

export interface JobPage {
  company: string;
  position: string;
  city: string;
  salary: string;
  /** Local wall clock, as the tracker keeps it. */
  deadline?: { date: string; time?: string };
  text: string;
}

/** One frame's answer; `job` is null when it describes none. */
export interface FrameJobPage {
  url: string;
  title: string;
  job: JobPage | null;
  /** The jobs it links to, when it is a list (jobLinks.ts). */
  links?: JobLink[];
  /** The page says an application went in (sentPage.ts). */
  sent?: boolean;
}

export const JOB_PAGE_TEXT_MAX = 8000;
const MIN_TEXT = 80;

// ---- text of a piece of page -----------------------------------------------------------------------------------------

const SKIP = 'script, style, noscript, template, nav, footer, form, button, select, textarea, input, svg, iframe, [hidden], [aria-hidden="true"]';
const BLOCK = /^(?:ADDRESS|ARTICLE|ASIDE|BLOCKQUOTE|DD|DIV|DL|DT|FIGURE|H[1-6]|HEADER|HR|LI|MAIN|OL|P|PRE|SECTION|TABLE|TR|UL)$/;

/** Its words with their line breaks, a dash before each list item, without the page's controls and hidden parts. */
export function blockText(root: Node): string {
  let out = '';
  const walk = (node: Node) => {
    if (node.nodeType === 3) {
      out += (node.nodeValue ?? '').replace(/\s+/g, ' ');
      return;
    }
    if (node.nodeType !== 1 && node.nodeType !== 9 && node.nodeType !== 11) return;
    const el = node as Element;
    if (node.nodeType === 1) {
      if (el.matches(SKIP)) return;
      if (el.tagName === 'BR') {
        out += '\n';
        return;
      }
    }
    const block = node.nodeType === 1 && BLOCK.test(el.tagName);
    if (block) out += el.tagName === 'LI' ? '\n- ' : '\n';
    node.childNodes.forEach(walk);
    if (block) out += '\n';
  };
  walk(root);
  return out
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line, i, all) => line !== '-' && (line !== '' || (i > 0 && all[i - 1] !== '')))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const cut = (text: string, max: number): string => (text.length <= max ? text : text.slice(0, max).replace(/[\ud800-\udbff]$/, '').trimEnd());
const oneLine = (text: string, max: number): string => cut(text.replace(/\s+/g, ' ').trim(), max);

function textOfHtml(html: string): string {
  if (!/[<&]/.test(html)) return html.replace(/\r\n?/g, '\n').trim();
  const parse = (source: string) => new DOMParser().parseFromString(source, 'text/html').body;
  const body = parse(html);
  // Some sites escape the markup once more, so the first reading is the markup itself.
  const text = body.textContent ?? '';
  return blockText(/^\s*<\w+[\s>]/.test(text) ? parse(text) : body);
}

// ---- the page's own data ---------------------------------------------------------------------------------------------

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const asList = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);
const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');

function findPosting(value: unknown, depth = 0): Json | null {
  if (depth > 6) return null;
  if (Array.isArray(value)) {
    for (const v of value.slice(0, 100)) {
      const found = findPosting(v, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (!isObject(value)) return null;
  if (asList(value['@type']).some((t) => /(?:^|\/)JobPosting$/i.test(str(t)))) return value;
  for (const key of ['@graph', 'mainEntity', 'itemListElement', 'item']) {
    const found = findPosting(value[key], depth + 1);
    if (found) return found;
  }
  return null;
}

function placeOf(posting: Json): string {
  const places = asList(posting.jobLocation).flatMap((l) => {
    const address = isObject(l) ? l.address : l;
    if (typeof address === 'string') return [address];
    if (!isObject(address)) return [];
    return [[str(address.addressLocality), str(address.addressRegion)].filter(Boolean).filter((p, i, all) => all.indexOf(p) === i).join(', ')];
  });
  const named = [...new Set(places.map((p) => p.trim()).filter(Boolean))].slice(0, 4).join(' / ');
  return named || (/TELECOMMUTE/i.test(str(posting.jobLocationType)) ? 'Remote' : '');
}

const PER: Record<string, string> = { HOUR: 'hour', DAY: 'day', WEEK: 'week', MONTH: 'month', YEAR: 'year' };

function payOf(posting: Json): string {
  const base = posting.baseSalary;
  if (typeof base === 'string' || typeof base === 'number') return str(base);
  if (!isObject(base)) return '';
  const value = isObject(base.value) ? base.value : base;
  const low = Number(str(value.minValue) || str(value.value) || NaN);
  const high = Number(str(value.maxValue) || NaN);
  if (!(low > 0) && !(high > 0)) return '';
  const amount = [low, high].filter((n) => n > 0).filter((n, i, all) => all.indexOf(n) === i).map((n) => n.toLocaleString('en-US')).join(' - ');
  const per = PER[str(value.unitText).toUpperCase()];
  return `${str(base.currency) || str(value.currency)} ${amount}${per ? ` / ${per}` : ''}`.trim();
}

// ---- dates -----------------------------------------------------------------------------------------------------------

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad = (n: number) => String(n).padStart(2, '0');

function realDate(y: number, m: number, d: number): string | null {
  const t = new Date(Date.UTC(y, m - 1, d));
  return y >= 2000 && y < 2100 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null;
}

/** 2026-12-31, 2026年12月31日 18:00, 31 December 2026, Dec 31, 2026. Never 31/12 or 12/31, which could be either. */
export function readDate(text: string): { date: string; time?: string } | null {
  const time = /(?:^|[^\d:])([01]?\d|2[0-3])[:：]([0-5]\d)(?!\d)/.exec(text);
  const withTime = (date: string | null) => (date ? { date, ...(time ? { time: `${pad(Number(time[1]))}:${time[2]}` } : {}) } : null);
  const numbers = /(20\d{2})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})/.exec(text);
  if (numbers) return withTime(realDate(Number(numbers[1]), Number(numbers[2]), Number(numbers[3])));
  const dayFirst = /(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,9})\.?,?\s+(20\d{2})/i.exec(text);
  if (dayFirst) return withTime(realDate(Number(dayFirst[3]), MONTHS.indexOf(dayFirst[2]!.slice(0, 3).toLowerCase()) + 1, Number(dayFirst[1])));
  const monthFirst = /([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d{2})/i.exec(text);
  return monthFirst ? withTime(realDate(Number(monthFirst[3]), MONTHS.indexOf(monthFirst[1]!.slice(0, 3).toLowerCase()) + 1, Number(monthFirst[2]))) : null;
}

function validThrough(raw: string): { date: string; time?: string } | null {
  if (!raw) return null;
  // With a zone it is a moment: this computer's clock says when. Midnight means the day before is the last one.
  if (/T\d{2}:\d{2}.*(?:Z|[+-]\d{2}:?\d{2})$/.test(raw)) {
    const at = new Date(raw);
    if (Number.isNaN(at.getTime())) return null;
    const date = realDate(at.getFullYear(), at.getMonth() + 1, at.getDate());
    return date ? { date } : null;
  }
  const read = readDate(raw.slice(0, 10));
  return read ? { date: read.date } : null;
}

// ---- the page as people read it --------------------------------------------------------------------------------------

const HEADING =
  /^(?:【?\s*)?(?:岗位职责|工作职责|职位职责|主要职责|工作内容|职位描述|岗位描述|职位介绍|岗位介绍|任职要求|任职资格|岗位要求|职位要求|招聘要求|我们希望你|你将负责|你需要具备|加分项|job description|about the (?:role|job|position)|the role|(?:key |your |main )?responsibilities|what you(?:'|’)?ll (?:do|bring|need)|what you will (?:do|bring)|(?:key |minimum |basic |preferred )?(?:requirements|qualifications)|about you|who you are|skills (?:and|&) experience|selection criteria)\s*】?\s*[:：]?$/i;

/** The smallest part of the page that holds its job headings and enough words under them. */
function describedIn(doc: Document): string {
  const view = doc.body;
  if (!view) return '';
  const headings: Element[] = [];
  const walker = doc.createTreeWalker(view, 4 /* text */);
  for (let n = walker.nextNode(), seen = 0; n && seen < 20_000; n = walker.nextNode(), seen++) {
    const text = (n.nodeValue ?? '').trim();
    if (text.length < 2 || text.length > 40 || !HEADING.test(text)) continue;
    const el = n.parentElement;
    if (el && !el.closest(SKIP)) headings.push(el);
    if (headings.length >= 12) break;
  }
  if (headings.length === 0) return '';
  let best = '';
  let box: Element | null = headings[0]!;
  while (box && box !== view.parentElement) {
    const inside = box;
    if (headings.every((h) => inside.contains(h)) || headings.length === 1) {
      best = blockText(box);
      if (best.length >= 200) break;
    }
    box = box.parentElement;
  }
  // The headings lie far apart, across the whole page: the text around the first one is a better answer.
  if (best.length > JOB_PAGE_TEXT_MAX * 2) {
    for (box = headings[0]!; box; box = box.parentElement) {
      const text = blockText(box);
      if (text.length >= 300) return text;
    }
  }
  return best;
}

export const labelled = (text: string, names: RegExp, max: number): string => {
  for (const line of text.split('\n')) {
    const m = new RegExp(`^(?:- )?(?:${names.source})\\s*[:：]\\s*(.{1,${max}})$`, 'i').exec(line);
    if (m?.[1]) return m[1].trim();
  }
  return '';
};
export const PAY_RANGE = /(?:¥|￥|\$|A\$|US\$)?\s?\d{1,3}(?:[.,]\d{1,3})?\s?[kK千万]?\s?[-–~至]\s?(?:¥|￥|\$)?\d{1,3}(?:[.,]\d{3})?(?:\.\d)?\s?(?:[kK]|千|万|元)(?:\s?[·/]\s?(?:月|年|天|\d{2}薪))*/;
const CLOSES = /(?:投递截止|报名截止|申请截止|网申截止|截止(?:日期|时间)|applications? clos(?:e|es|ing)(?: date)?|closing date|apply by|deadline)/i;

function closingIn(text: string): { date: string; time?: string } | null {
  for (const line of text.split('\n')) {
    const m = CLOSES.exec(line);
    if (!m) continue;
    const read = readDate(line.slice(m.index + m[0].length, m.index + m[0].length + 60));
    if (read) return read;
  }
  return null;
}

/** The first big heading, when the page data names no title: a job page puts the job's name there. */
function headline(doc: Document): string {
  const heads = Array.from(doc.querySelectorAll('h1')).filter((h) => !h.closest(SKIP)).map((h) => oneLine(h.textContent ?? '', 200)).filter(Boolean);
  return heads.length === 1 && heads[0]!.length <= 80 ? heads[0]! : '';
}

/** What this page says about a job, or null when it does not describe one. */
export function readJobPage(doc: Document): JobPage | null {
  const context = jobContextOf(doc);
  for (const script of Array.from(doc.querySelectorAll('script[type="application/ld+json"]')).slice(0, 20)) {
    let posting: Json | null = null;
    try {
      posting = findPosting(JSON.parse(script.textContent ?? ''));
    } catch {
      continue;
    }
    if (!posting) continue;
    const parts = [posting.description, posting.responsibilities, posting.qualifications, posting.skills].map((p) => textOfHtml(asList(p).map(str).join('\n')));
    const text = parts.filter((p, i) => p !== '' && !parts.slice(0, i).some((q) => q.includes(p))).join('\n\n');
    const org = posting.hiringOrganization;
    const deadline = validThrough(str(posting.validThrough));
    const position = oneLine(textOfHtml(str(posting.title)), 80);
    if (!position && text.length < MIN_TEXT) continue;
    return {
      company: oneLine(isObject(org) ? str(org.name) : str(org), 80) || oneLine(context.company ?? '', 80),
      position,
      city: oneLine(placeOf(posting), 80),
      salary: oneLine(payOf(posting), 80),
      ...(deadline ? { deadline } : {}),
      text: cut(text, JOB_PAGE_TEXT_MAX),
    };
  }
  const text = describedIn(doc);
  if (text.length < MIN_TEXT) return null;
  const deadline = closingIn(blockText(doc.body).slice(0, 60_000));
  const salary = labelled(text, /薪资(?:范围|待遇)?|月薪|年薪|salary(?: range)?|pay/, 60) || (PAY_RANGE.exec(text)?.[0] ?? '');
  return {
    company: oneLine(context.company ?? '', 80),
    position: oneLine(context.position || headline(doc), 80),
    city: oneLine(labelled(text, /工作地点|工作城市|办公地点|地点|(?:work )?location|based in/, 60), 80),
    salary: oneLine(salary, 80),
    ...(deadline ? { deadline } : {}),
    text: cut(text, JOB_PAGE_TEXT_MAX),
  };
}
