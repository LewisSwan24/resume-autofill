// The application list as a table (.csv), out to a spreadsheet and back in. Coming in, the columns may be in any order
// and named in Chinese or English, as in a list somebody kept by hand.
import { guessCompany } from './guessCompany';
import {
  APPLICATIONS_MAX,
  ApplicationRecordSchema,
  DeadlineSchema,
  EVENTS_MAX,
  TAGS_MAX,
  isHttpUrl,
  type ApplicationOutcome,
  type ApplicationRecord,
  type ApplicationStatus,
  type Deadline,
} from './schema';

export type CsvLanguage = 'zh' | 'en';

const COLUMNS = ['company', 'position', 'status', 'outcome', 'deadline', 'next', 'url', 'variant', 'notes', 'created', 'updated'] as const;
type Column = (typeof COLUMNS)[number];

const HEAD: Record<CsvLanguage, Record<Column, string>> = {
  zh: { company: '公司', position: '岗位', status: '状态', outcome: '结果', deadline: '截止日期', next: '下一个安排', url: '链接', variant: '简历版本', notes: '备注', created: '添加日期', updated: '更新日期' },
  en: { company: 'Company', position: 'Position', status: 'Status', outcome: 'Outcome', deadline: 'Deadline', next: 'Next event', url: 'Link', variant: 'Resume version', notes: 'Notes', created: 'Added', updated: 'Updated' },
};
const STATUS: Record<CsvLanguage, Record<ApplicationStatus, string>> = {
  zh: { wish: '待投递', filling: '填写中', submitted: '已投递', interview: '面试中', closed: '已结束' },
  en: { wish: 'To apply', filling: 'Filling in', submitted: 'Submitted', interview: 'Interviewing', closed: 'Closed' },
};
const OUTCOME: Record<CsvLanguage, Record<ApplicationOutcome, string>> = {
  zh: { pending: '进行中', offer: '已获 Offer', rejected: '已淘汰', withdrawn: '已放弃' },
  en: { pending: 'In progress', offer: 'Offer', rejected: 'Rejected', withdrawn: 'Withdrawn' },
};

const pad = (n: number) => String(n).padStart(2, '0');
const localDay = (epoch: number): string => {
  const d = new Date(epoch);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** A cell a spreadsheet would run as a formula is kept as text. */
export function csvCell(raw: string): string {
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Starts with a byte-order mark, or Excel reads the Chinese as something else. */
export function buildCsv(records: readonly ApplicationRecord[], language: CsvLanguage): string {
  const today = localDay(Date.now());
  const rows = records.map((r) => {
    const next = [...(r.events ?? [])].filter((e) => !e.done && e.date >= today).sort((a, b) => `${a.date}${a.time ?? ''}`.localeCompare(`${b.date}${b.time ?? ''}`))[0];
    const values: Record<Column, string> = {
      company: r.company || r.host,
      position: r.position,
      status: STATUS[language][r.status],
      outcome: r.outcome ? OUTCOME[language][r.outcome] : '',
      deadline: r.deadline ? `${r.deadline.date}${r.deadline.time ? ` ${r.deadline.time}` : ''}` : '',
      next: next ? `${next.date}${next.time ? ` ${next.time}` : ''}${next.title ? ` ${next.title}` : ''}` : '',
      url: r.url,
      variant: r.variantTitle ?? '',
      notes: r.notes,
      created: localDay(r.createdAt),
      updated: localDay(r.updatedAt),
    };
    return COLUMNS.map((c) => csvCell(values[c])).join(',');
  });
  return `${String.fromCharCode(0xfeff)}${[COLUMNS.map((c) => HEAD[language][c]).join(','), ...rows].join('\r\n')}\r\n`;
}

/** Rows of cells. Reads quoted cells with commas and line breaks in them, and tabs or semicolons for commas. */
export function parseCsv(source: string): string[][] {
  const text = source.charCodeAt(0) === 0xfeff ? source.slice(1) : source;
  // A title can stand over the table, so more than its first line says what parts the cells.
  const top = text.split(/\r?\n/, 5).join('\n');
  const separator = [',', '\t', ';'].map((s) => ({ s, n: top.split(s).length })).sort((a, b) => b.n - a.n)[0]!.s;
  const rows: string[][] = [];
  let row: string[] = [];
  let value = '';
  let quoted = false;
  const endRow = () => {
    row.push(value);
    if (row.some((c) => c.trim() !== '')) rows.push(row);
    row = [];
    value = '';
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch !== '"') value += ch;
      else if (text[i + 1] === '"') {
        value += '"';
        i++;
      } else quoted = false;
    } else if (ch === '"' && value.trim() === '') {
      quoted = true;
      value = '';
    } else if (ch === separator) {
      row.push(value);
      value = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      endRow();
    } else value += ch;
  }
  endRow();
  return rows;
}

type Read = 'url' | 'company' | 'position' | 'status' | 'outcome' | 'deadline' | 'applied' | 'city' | 'salary' | 'source' | 'code' | 'tags' | 'notes';

const NAMES: Record<Read, RegExp> = {
  url: /^(?:.*链接|.*网址|投递页面|投递入口|官网|url|.*\blink|website|job url|web address)$/i,
  company: /^(?:公司.*|企业.*|单位.*|company.*|employer|organi[sz]ation)$/i,
  position: /^(?:.*岗位.*|职位.*|position.*|role|job title|title|job)$/i,
  status: /^(?:.*状态|.*进度|进展|阶段|status|stage|progress)$/i,
  outcome: /^(?:.*结果|outcome|result)$/i,
  deadline: /^(?:.*截止.*|ddl|deadline.*|due.*|closing.*)$/i,
  applied: /^(?:投递(?:时间|日期)|申请(?:时间|日期)|网申(?:时间|日期)|(?:date )?applied(?: on| date)?|application date|submitted(?: on)?|date submitted)$/i,
  city: /^(?:(?:工作)?(?:城市|地点|地区|所在地)|工作地|base地?|city|location|office)$/i,
  salary: /^(?:薪资.*|薪酬.*|月薪|年薪|工资.*|待遇|salary.*|pay|compensation|package)$/i,
  source: /^(?:渠道|来源|投递渠道|投递方式|信息来源|source|channel|found (?:on|via|at))$/i,
  code: /^(?:内推码|推荐码|内推|referral(?: code)?)$/i,
  tags: /^(?:标签|行业|类别|分类|公司性质|tags?|industry|category)$/i,
  notes: /^(?:备注.*|说明|笔记|notes?|comments?|remarks?)$/i,
};
/** What the program writes itself, or what only counts the rows: read by nobody. */
const NOT_READ = /^(?:序号|编号|no\.?|#|id|下一个安排|next event|简历版本|resume version|添加日期|added|更新日期|updated)$/i;

/** 笔试时间, 一面, "Final interview": a column with a day in it for each application. */
function eventNamed(head: string): { kind: 'test' | 'interview'; title: string } | null {
  const title = head.replace(/(?:时间|日期|情况|安排|\s*(?:date|time|on))$/i, '').trim().slice(0, 80);
  if (/笔试|测评|机试|在线测试|\bOA\b|online (?:test|assessment)|\btest\b|assessment/i.test(head)) return { kind: 'test', title };
  if (/[一二三四五六初复终群]面|[1-6]面|面试|AI面|\bHR\s?面|interview|phone screen/i.test(head)) return { kind: 'interview', title };
  return null;
}

const STATUS_WORDS: [RegExp, ApplicationStatus][] = [
  [/结束|挂|淘汰|拒|放弃|感谢信|凉了|closed|reject|withdrawn|declined/i, 'closed'],
  [/面试|[一二三四初复终群]面|interview|offer|录用|意向书|签约/i, 'interview'],
  [/已投|投递|笔试|测评|筛选|初筛|泡池|submitted|applied|sent|screening|assessment/i, 'submitted'],
  [/填写|草稿|filling|draft|in progress|started/i, 'filling'],
];
const OUTCOME_WORDS: [RegExp, ApplicationOutcome][] = [
  [/淘汰|挂|拒(?!了?\s*offer)|不通过|未通过|感谢信|凉了|reject|unsuccessful/i, 'rejected'],
  [/放弃|撤回|拒了?\s*offer|withdr/i, 'withdrawn'],
  [/offer|录用|录取|意向书|签约|accepted/i, 'offer'],
];
/** 未投递 and "not applied" hold the word for having applied. */
const NOT_YET = /未投|待投|想投|还没投|准备投|to apply|not (?:yet )?applied|wish/i;
const wordFor = <T>(words: [RegExp, T][], text: string): T | undefined => words.find(([re]) => re.test(text))?.[1];

const YEAR_LAST = /(?<!\d)(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{4})(?!\d)/;
/** 25/12/2026 or 12/25/2026: one cell with a number over twelve settles it for the whole table. */
function dayOrder(rows: readonly string[][]): 'day' | 'month' | null {
  let order: 'day' | 'month' | null = null;
  for (const cell of rows.flat()) {
    const m = YEAR_LAST.exec(cell);
    const now = m && Number(m[1]) > 12 ? 'day' : m && Number(m[2]) > 12 ? 'month' : null;
    if (now && order && now !== order) return null;
    order ??= now;
  }
  return order;
}

/** A day as people write one, with a time if there is one. Without a year it is the one nearest to `now`. */
function readDay(raw: string, now: number, order: 'day' | 'month' | null, past = false): Deadline | undefined {
  const text = raw.replace(YEAR_LAST, (all: string, a: string, b: string, y: string) => (a === b || order === 'month' ? `${y}-${a}-${b}` : order === 'day' ? `${y}-${b}-${a}` : all));
  const whole = /(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})\s*日?/.exec(text);
  const short = whole ? null : /(?<![\d./-])(\d{1,2})\s*[-/.月]\s*(\d{1,2})(?:\s*[日号])?(?![\d./-])/.exec(text);
  const m = whole ?? short;
  if (!m) return undefined;
  const [month, day] = whole ? [Number(m[2]), Number(m[3])] : [Number(m[1]), Number(m[2])];
  const thisYear = new Date(now).getFullYear();
  const years = whole ? [Number(m[1])] : [thisYear - 1, thisYear, thisYear + 1].filter((y) => !past || new Date(y, month - 1, day).getTime() <= now);
  const year = years.sort((a, b) => Math.abs(new Date(a, month - 1, day).getTime() - now) - Math.abs(new Date(b, month - 1, day).getTime() - now))[0];
  const clock = /(?:^|[^\d])([01]?\d|2[0-3])\s*[:：]\s*([0-5]\d)/.exec(text.slice(m.index + m[0].length));
  const parsed = DeadlineSchema.safeParse({ date: `${year}-${pad(month)}-${pad(day)}`, ...(clock ? { time: `${pad(Number(clock[1]))}:${clock[2]}` } : {}) });
  return parsed.success ? parsed.data : undefined;
}

export interface TableSource {
  rows: string[][];
  links: (string | undefined)[][];
}

/** A row that says who and what, and not where. */
export interface RowWithoutLink {
  row: number;
  company: string;
  position: string;
}

export interface TableRead {
  records: ApplicationRecord[];
  withoutLink: RowWithoutLink[];
  /** Rows for a page another row already has, or that cannot be kept. */
  skipped: number;
  /** The columns that were understood, as the table names them. */
  known: string[];
  /** The columns kept in the notes. */
  toNotes: string[];
}

const HEADER_WITHIN = 6;
const readOf = (head: string): Read | null => (Object.keys(NAMES) as Read[]).find((key) => NAMES[key].test(head)) ?? null;
const addressIn = (text: string): string => {
  const said = /https?:\/\/[^\s"'<>，。；）]+/i.exec(text)?.[0] ?? (/^[\w-]+(?:\.[\w-]+)+(?:[/?#]\S*)?$/.test(text) && /[a-z]{2}/i.test(text) ? `https://${text}` : '');
  return said && isHttpUrl(said) && said.length <= 2048 ? said : '';
};

interface TableColumn {
  at: number;
  head: string;
  read: Read | null;
  event: { kind: 'test' | 'interview'; title: string } | null;
}

/** What each column is: from the row that names them, or, with no such row, from what stands in it. */
function columnsOf(table: TableSource): { from: number; columns: TableColumn[] } {
  const named = table.rows.slice(0, HEADER_WITHIN).map((row, i) => ({ i, n: row.filter((c) => readOf(c.trim()) ?? eventNamed(c.trim())).length }));
  const best = named.sort((a, b) => b.n - a.n || a.i - b.i)[0];
  if (best && best.n >= 2) {
    const taken = new Set<Read>();
    const columns = table.rows[best.i]!.map((c, at): TableColumn => {
      const head = c.trim();
      const read = readOf(head);
      if (read && !taken.has(read)) {
        taken.add(read);
        return { at, head, read, event: null };
      }
      return { at, head, read: null, event: read ? null : eventNamed(head) };
    });
    return { from: best.i + 1, columns };
  }
  const width = Math.max(0, ...table.rows.map((r) => r.length));
  const sample = table.rows.slice(0, 20);
  const columns = Array.from({ length: width }, (_, at): TableColumn => ({ at, head: '', read: null, event: null }));
  const url = columns.find((c) => sample.filter((r) => addressIn((r[c.at] ?? '').trim())).length * 2 > sample.length);
  if (url) url.read = 'url';
  const words = columns.filter((c) => c !== url && sample.filter((r) => /[\p{L}]{2}/u.test(r[c.at] ?? '')).length * 2 > sample.length);
  if (words[0]) words[0].read = 'company';
  if (words[1]) words[1].read = 'position';
  return { from: 0, columns };
}

/** Whether the text is a table: a row that names its columns, or tabs on most lines. */
export function looksLikeTable(rows: readonly string[][]): boolean {
  const named = rows.slice(0, HEADER_WITHIN).some((row) => row.filter((c) => readOf(c.trim())).length >= 2);
  return named || (rows.length > 0 && rows.filter((r) => r.length >= 2 && r.every((c) => c.length <= 300)).length * 2 > rows.length && rows.some((r) => r.some((c) => /^https?:\S+$/.test(c.trim()))));
}

/** Records from a table. `given`: addresses the applicant typed for rows that had none, by row. */
export function readTable(table: TableSource, newId: () => string, now: number = Date.now(), given: ReadonlyMap<number, string> = new Map()): TableRead {
  const { from, columns } = columnsOf(table);
  const order = dayOrder(table.rows);
  const column = (key: Read) => columns.find((c) => c.read === key);
  const other = columns.filter((c) => c.head && !c.read && !c.event && !NOT_READ.test(c.head));
  const out: TableRead = {
    records: [],
    withoutLink: [],
    skipped: 0,
    known: columns.filter((c) => c.head && (c.read || c.event)).map((c) => c.head),
    toNotes: other.map((c) => c.head),
  };
  const seen = new Set<string>();
  for (let i = from; i < table.rows.length && out.records.length < APPLICATIONS_MAX; i++) {
    const row = table.rows[i]!;
    const cell = (at: number | undefined): string => (at === undefined ? '' : (row[at] ?? '').trim().replace(/^'(?=[=+\-@])/, ''));
    const get = (key: Read): string => cell(column(key)?.at);
    const under = table.links[i] ?? [];
    const company = get('company').slice(0, 80);
    const position = get('position').slice(0, 80);
    const url = addressIn(given.get(i) ?? '') || addressIn(get('url')) || addressIn(under[column('url')?.at ?? -1] ?? '') || addressIn(under.find(Boolean) ?? '');
    if (!url) {
      if (company || position) out.withoutLink.push({ row: i, company, position });
      continue;
    }
    if (seen.has(url)) {
      out.skipped++;
      continue;
    }
    seen.add(url);
    const applied = readDay(get('applied'), now, order, true);
    const appliedAt = applied ? new Date(`${applied.date}T${applied.time ?? '12:00'}`).getTime() : null;
    const leftOver: string[] = other.map((c) => ({ head: c.head, text: cell(c.at) })).filter((x) => x.text).map((x) => `${x.head}：${x.text}`);
    const events = columns.flatMap((c) => {
      const text = c.event ? cell(c.at) : '';
      if (!c.event || !text) return [];
      const day = readDay(text, now, order);
      if (!day) {
        leftOver.push(`${c.head}：${text}`);
        return [];
      }
      const over = new Date(`${day.date}T${day.time ?? '23:59'}`).getTime() < now;
      return [{ id: newId(), kind: c.event.kind, ...day, title: c.event.title, place: addressIn(text), done: over }];
    });
    const statusText = `${get('status')} ${get('outcome')}`.trim();
    const outcome = NOT_YET.test(statusText) ? undefined : wordFor(OUTCOME_WORDS, statusText);
    const status: ApplicationStatus =
      outcome === 'rejected' || outcome === 'withdrawn' ? 'closed'
      : NOT_YET.test(statusText) ? 'wish'
      : (wordFor(STATUS_WORDS, statusText) ?? (events.some((e) => e.kind === 'interview') ? 'interview' : applied || events.length > 0 ? 'submitted' : 'wish'));
    const deadline = readDay(get('deadline'), now, order);
    // A day that could be two days is kept as it was written.
    for (const [key, read] of [['applied', applied], ['deadline', deadline]] as const) if (!read && get(key)) leftOver.push(`${column(key)!.head}：${get(key)}`);
    const source = get('source').slice(0, 40);
    const code = get('code').slice(0, 40);
    const [city, salary] = [get('city').slice(0, 80), get('salary').slice(0, 80)];
    const tags = [...new Set(get('tags').split(/\s*[,，、;；/|]\s*/).map((x) => x.trim().slice(0, 20)).filter(Boolean))].slice(0, TAGS_MAX);
    const parsed = ApplicationRecordSchema.safeParse({
      id: newId(),
      url,
      host: new URL(url).host,
      company: company || guessCompany(undefined, url),
      companyGuessed: company === '',
      position,
      status,
      ...(outcome ? { outcome } : {}),
      ...(deadline ? { deadline } : {}),
      notes: [get('notes'), ...leftOver].filter(Boolean).join('\n').slice(0, 1000),
      ...(events.length > 0 ? { events: events.slice(0, EVENTS_MAX) } : {}),
      ...(city || salary ? { job: { text: '', city, salary, savedAt: now } } : {}),
      ...(source || code ? { via: { source, code, name: '' } } : {}),
      ...(tags.length > 0 ? { tags } : {}),
      ...(appliedAt && status !== 'wish' && status !== 'filling' ? { log: [{ status: 'submitted', at: appliedAt }] } : {}),
      statusAt: status === 'submitted' && appliedAt ? appliedAt : now,
      createdAt: appliedAt ?? now,
      // Kept in the order of the table: the first row is the newest.
      openedAt: Math.max(0, now - i),
      updatedAt: now,
    });
    if (parsed.success) out.records.push(parsed.data);
    else out.skipped++;
  }
  return out;
}

/** The sheet with the most rows that can be read: a workbook often has a page of notes too. */
export function bestTable(sheets: readonly TableSource[]): TableSource | null {
  const size = (s: TableSource): number => columnsOf(s).columns.filter((c) => c.read || c.event).length * 1000 + Math.min(999, s.rows.length);
  return sheets.reduce<TableSource | null>((best, s) => (!best || size(s) > size(best) ? s : best), null);
}

/** What a row of the table adds to the record of the same page. What is already there stays. */
export function withTableRow(mine: ApplicationRecord, row: ApplicationRecord): ApplicationRecord {
  const events = (row.events ?? []).filter((e) => !(mine.events ?? []).some((m) => m.kind === e.kind && m.date === e.date));
  const next: ApplicationRecord = {
    ...mine,
    ...(mine.companyGuessed && !row.companyGuessed ? { company: row.company, companyGuessed: false } : {}),
    ...(mine.position === '' && row.position ? { position: row.position } : {}),
    ...(mine.notes === '' && row.notes ? { notes: row.notes } : {}),
    ...(!mine.deadline && row.deadline ? { deadline: row.deadline } : {}),
    ...(mine.status === 'wish' && row.status !== 'wish' ? { status: row.status, statusAt: row.statusAt } : {}),
    ...(!mine.outcome && row.outcome ? { outcome: row.outcome } : {}),
    ...(events.length > 0 ? { events: [...(mine.events ?? []), ...events].sort((a, b) => a.date.localeCompare(b.date)).slice(-EVENTS_MAX) } : {}),
    ...(!mine.job && row.job ? { job: row.job } : {}),
    ...(!mine.via && row.via ? { via: row.via } : {}),
    ...(!mine.tags?.length && row.tags ? { tags: row.tags } : {}),
    ...(!mine.log?.length && row.log ? { log: row.log } : {}),
  };
  return JSON.stringify(next) === JSON.stringify(mine) ? mine : { ...next, updatedAt: row.updatedAt };
}
