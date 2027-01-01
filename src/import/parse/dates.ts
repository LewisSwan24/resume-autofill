// Date ranges in a resume, the anchors entries are cut by.

export interface DateRange {
  start: string;
  end: string | null;
  current: boolean;
  /** A year alone had to be given a month, which the applicant has to look at. */
  monthGuessed: boolean;
  /** The text around the range. */
  rest: string;
  /** The text starts with the range. */
  leads: boolean;
  /** The text ends with the range. */
  trails: boolean;
  /** Made of one date, a month or a whole year. */
  one?: true;
}

const MONTHS: Record<string, string> = {
  jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', sept: '09', oct: '10', nov: '11', dec: '12',
};
const MONTH_WORD = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const NOW = '(?:至今|迄今|今|现在|現在|目前|(?:present|current|now|ongoing|today)(?![A-Za-z]))';
const SEPARATOR = '\\s*(?:[-－−‑–—―~～]{1,3}|至|到|to)\\s*';

const NUMERIC = '(?:19|20)\\d{2}\\s*(?:[./-]|年)\\s*(?:0?[1-9]|1[0-2])(?!\\d)(?:\\s*月)?(?:\\s*[./-]\\s*(?:0?[1-9]|[12]\\d|3[01])(?!\\d)(?:\\s*日)?|\\s*\\d{1,2}\\s*日)?';
/** 03/2023. */
const MONTH_FIRST = '(?:0?[1-9]|1[0-2])\\s*[/.]\\s*(?:19|20)\\d{2}';
/** Mar 2021, Mar/2021, Mar '21. */
const WORD = `(?:(?<![A-Za-z])${MONTH_WORD}(?:(?:\\s+|\\s*[/-]\\s*)(?:19|20)\\d{2}|\\s*['’]\\d{2}(?!\\d))|(?:19|20)\\d{2}\\s+${MONTH_WORD}(?![A-Za-z]))`;
const YEAR = '(?:19|20)\\d{2}(?:\\s*年)?';
const POINT = `(?:${NUMERIC}|${MONTH_FIRST}|${WORD}|${YEAR})`;
const RANGE = new RegExp(`(?<![\\d./-])(${POINT})${SEPARATOR}(${POINT}|${NOW})(?![.\\d]*\\d)`, 'iu');

function readPoint(raw: string, asEnd: boolean): { value: string; guessed: boolean } | null {
  const t = raw.trim().toLowerCase();
  const numeric = /^((?:19|20)\d{2})\s*(?:[./-]|年)\s*(\d{1,2})/.exec(t);
  if (numeric) return { value: `${numeric[1]}-${numeric[2]!.padStart(2, '0')}`, guessed: false };
  const monthFirst = /^(\d{1,2})\s*[/.]\s*((?:19|20)\d{2})/.exec(t);
  if (monthFirst) return { value: `${monthFirst[2]}-${monthFirst[1]!.padStart(2, '0')}`, guessed: false };
  // 2025 Oct.
  const yearFirst = /^((?:19|20)\d{2})\s+([a-z]+)\.?$/.exec(t);
  if (yearFirst) {
    const month = MONTHS[yearFirst[2]!.slice(0, 3)];
    return month ? { value: `${yearFirst[1]}-${month}`, guessed: false } : null;
  }
  const short = /^([a-z]+)\.?\s*['’](\d{2})/.exec(t);
  const word = /^([a-z]+)\.?(?:\s+|\s*[/-]\s*)((?:19|20)\d{2})/.exec(short ? `${short[1]} ${Number(short[2]) > 60 ? 19 : 20}${short[2]}` : t);
  if (word) {
    const month = MONTHS[word[1]!.slice(0, 4)] ?? MONTHS[word[1]!.slice(0, 3)];
    return month ? { value: `${word[2]}-${month}`, guessed: false } : null;
  }
  const year = /^((?:19|20)\d{2})/.exec(t);
  return year ? { value: `${year[1]}-${asEnd ? '12' : '01'}`, guessed: true } : null;
}

const ONE_YEAR_ZH = /(?<![\d./-])((?:19|20)\d{2})(\s*[./年]\s*)(\d{1,2})(\s*月)?\s*(?:[-－–—~～至到])\s*(\d{1,2})(\s*月)?(?![\d./年-])/;
const ONE_YEAR_EN = new RegExp(`(?<![A-Za-z])(${MONTH_WORD})\\s*(?:-|–|—|to)\\s*(${MONTH_WORD})\\s+((?:19|20)\\d{2})`, 'i');
const monthOf = (word: string): number => Number(MONTHS[word.toLowerCase().slice(0, 3)] ?? 0);

/** 2023.06-09, 2023年6月-9月, "Jun – Sep 2023": the year is written once for both. "Nov – Feb 2024" began the year before. */
const spelledOut = (text: string): string =>
  text
    // "Sem 1 2022 – Sem 2 2024": the years, since a semester starts in different months in different places.
    .replace(/(?<![A-Za-z])(?:Sem(?:ester)?|Trimester|Term)\.? ?[1-4],? (?=(?:19|20)\d{2}(?!\d))/gi, '')
    .replace(ONE_YEAR_ZH, (all: string, y: string, s: string, a: string, m1: string | undefined, b: string, m2: string | undefined) =>
      Number(a) >= 1 && Number(a) <= Number(b) && Number(b) <= 12 ? `${y}${s}${a}${m1 ?? ''} - ${y}${s}${b}${m2 ?? ''}` : all,
    )
    .replace(ONE_YEAR_EN, (_all: string, a: string, b: string, y: string) => `${a} ${monthOf(a) > monthOf(b) ? Number(y) - 1 : y} - ${b} ${y}`);

export function findDateRange(raw: string): DateRange | null {
  const text = spelledOut(raw);
  const m = RANGE.exec(text);
  // "Summers 2022 and 2023": which months differs between the hemispheres, so years, as for bare years.
  const summers = m ? null : /(?<![A-Za-z])(?:summers|winters) (?:of )?((?:19|20)\d{2})\s*(?:,|and|&|-|–|to)\s*((?:19|20)\d{2})(?!\d)/i.exec(text);
  if (summers && summers[2]! >= summers[1]!) {
    const [before, after] = [text.slice(0, summers.index), text.slice(summers.index + summers[0].length)];
    const rest = `${before} ${after}`.replace(/[(（]\s*[)）]/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,，|·•–—-]+|[\s,，|·•–—-]+$/g, '');
    return { start: `${summers[1]}-01`, end: `${summers[2]}-12`, current: false, monthGuessed: true, rest, leads: before.trim() === '', trails: after.trim() === '' };
  }
  // 2025年寒假, 2024 暑假: a stretch every student knows, with its months left to check.
  const holiday = m ? null : /((?:19|20)\d{2})\s*年?\s*(寒假|暑假)(?:期间)?/.exec(text);
  if (holiday) {
    const [from, to] = holiday[2] === '寒假' ? ['01', '02'] : ['07', '08'];
    const rest = `${text.slice(0, holiday.index)} ${text.slice(holiday.index + holiday[0].length)}`.replace(/\s+/g, ' ').trim();
    return { start: `${holiday[1]}-${from}`, end: `${holiday[1]}-${to}`, current: false, monthGuessed: true, rest, leads: text.slice(0, holiday.index).trim() === '', trails: text.slice(holiday.index + holiday[0].length).trim() === '' };
  }
  if (!m) return null;
  const start = readPoint(m[1]!, false);
  if (!start) return null;
  const current = new RegExp(`^${NOW}$`, 'iu').test(m[2]!.trim());
  const end = current ? null : readPoint(m[2]!, true);
  if (!current && !end) return null;
  if (end && end.value < start.value) return null;
  const rest = `${text.slice(0, m.index)} ${text.slice(m.index + m[0].length).replace(/^\s*[(（]\s*(?:expected|anticipated|expected completion|in progress|ongoing|预计|在读)\s*[)）]/i, '')}`.replace(/\s+/g, ' ').replace(/^[\s,，|·•/-]+|[\s,，|·•/-]+$/g, '');
  return { start: start.value, end: end?.value ?? null, current, monthGuessed: start.guessed || !!end?.guessed, rest, leads: text.slice(0, m.index).trim() === '', trails: /^\s*(?:[(（]?\s*(?:expected|anticipated|expected completion|in progress|ongoing|预计|在读)\s*[)）]?)?[\s)）\]】.。]*$/i.test(text.slice(m.index + m[0].length)) };
}

const ONE = new RegExp(`(?<![\\d./-])(${POINT})(?!\\d)`, 'iu');

/** One date on a line, and the words without it. */
export function findDate(text: string): { value: string; monthGuessed: boolean; rest: string } | null {
  const m = ONE.exec(text);
  const point = m && readPoint(m[1]!, false);
  const before = m ? text.slice(0, m.index) : '';
  // "Example TAFE (expected Dec 2026)": the brackets go with the date.
  const said = /\s*[(（]\s*(?:expected(?: completion)?|anticipated|due|completing|graduating|预计|预计毕业)\s*[:：]?\s*$/i.exec(before);
  return m && point ? { value: point.value, monthGuessed: point.guessed, rest: `${said ? before.slice(0, said.index) : before} ${text.slice(m.index + m[0].length).replace(said ? /^\s*[)）]/ : /^$/, '').replace(/^(?:\s*[./-]\s*\d{1,2}|\s*\d{1,2}\s*日)(?=\D|$)/, '')}` } : null;
}
