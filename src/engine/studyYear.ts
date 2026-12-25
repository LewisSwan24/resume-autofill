// 大三, 研二, "Penultimate year": which year of a degree someone is in, counted from its dates. Pure.
import { isPlaceholderOption } from '../dictionary';
import type { OptionMatch, OptionMatcher } from '../drivers/types';

export interface StudyYear {
  level: 'under' | 'master' | 'phd';
  /** 1 for the first twelve months. */
  year: number;
  /** Known only from an end date that is not on the edge between two years. */
  left: 'final' | 'penultimate' | null;
}

export interface StudyRow {
  startDate?: string | null;
  endDate?: string | null;
  current?: boolean;
  degree?: string | null;
  educationType?: string | null;
}

const LEVELS: Readonly<Record<string, StudyYear['level']>> = { associate: 'under', bachelor: 'under', master: 'master', phd: 'phd' };
const monthsAt = (day: string): number => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1;

/** Being studied at `today` (YYYY-MM-DD). */
export const studiedAt = (row: StudyRow, today: string): boolean => {
  const from = row.startDate ?? '';
  const to = row.endDate ?? '';
  return from !== '' && from <= today && (to ? to >= today.slice(0, to.length) : row.current === true);
};

/** The year of the one degree being studied. A part-time one runs at its own pace, and two at once do not say which. */
export function studyYearOf<T extends StudyRow>(rows: readonly T[], today: string): { row: T; at: StudyYear } | null {
  const now = rows.filter((r) => studiedAt(r, today));
  const row = now[0];
  const level = LEVELS[row?.degree ?? ''];
  if (now.length !== 1 || !row || !level || row.educationType === 'part_time') return null;
  const start = monthsAt(row.startDate!);
  const at = monthsAt(today);
  const year = Math.floor((at - start) / 12) + 1;
  if (!row.endDate) return year <= 6 ? { row, at: { level, year, left: null } } : null;
  const total = Math.max(1, Math.ceil((monthsAt(row.endDate) - start - 1) / 12));
  const left = monthsAt(row.endDate) - at;
  return { row, at: { level, year: Math.min(year, total), left: left <= 11 ? 'final' : left >= 13 && left <= 23 ? 'penultimate' : null } };
}

const HAN = '一二三四五六';
const PREFIX = { under: '大', master: '研', phd: '博' } as const;

export const encodeStudyYear = (s: StudyYear): string => `${s.level}/${s.year}/${s.left ?? ''}`;
export function decodeStudyYear(raw: string): StudyYear | null {
  const m = /^(under|master|phd)\/(\d)\/(final|penultimate|)$/.exec(raw);
  return m ? { level: m[1] as StudyYear['level'], year: Number(m[2]), left: (m[3] || null) as StudyYear['left'] } : null;
}

export const studyYearText = (s: StudyYear, chinese: boolean): string => (chinese ? `${PREFIX[s.level]}${HAN[s.year - 1] ?? s.year}` : `Year ${s.year}`);

const WORDS_EN = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'];

/** What an option says: a year, of a level or of any, or a place counted from the end. */
function said(label: string): { level: StudyYear['level'] | null; year: number | null; up: boolean; left: 'final' | 'penultimate' | null } | null {
  const text = label.normalize('NFKC').toLowerCase().trim();
  const level = /博士|博[一二三四五六]|ph\.?d|doctor/.test(text) ? 'phd' : /硕士|研究生|[研硕][一二三]|master|postgrad/.test(text) ? 'master' : /本科|大[一二三四五]|undergrad|bachelor/.test(text) ? 'under' : null;
  const left = /penultimate|second[- ]last|second[- ]to[- ]last/.test(text) ? 'penultimate' : /\bfinal|\blast year/.test(text) ? 'final' : null;
  if (left) return { level, year: null, up: false, left };
  const han = /[大研硕博]([一二三四五六])|([一二三四五六])年级/.exec(text);
  const figure = /(\d)(?:st|nd|rd|th)[- ]?(?:year|yr)|\byear (\d)|(\d)年级/.exec(text);
  const word = /\b(first|second|third|fourth|fifth|sixth)[- ]?(?:year|yr)/.exec(text);
  const year = han ? HAN.indexOf((han[1] ?? han[2])!) + 1 : figure ? Number(figure[1] ?? figure[2] ?? figure[3]) : word ? WORDS_EN.indexOf(word[1]!) + 1 : 0;
  // "大三、大四" is two years in one.
  const many = (text.match(/[大研硕博][一二三四五六]/g) ?? []).length > 1 || /\d(?:st|nd|rd|th)?\s*(?:or|\/|-|and)\s*\d(?:st|nd|rd|th)/.test(text);
  return year > 0 && !many ? { level, year, up: /以上|above|\+|or later|or more/.test(text), left: null } : null;
}

export const studyYearMatcher =
  (at: StudyYear): OptionMatcher =>
  (options): OptionMatch => {
    const hits = options.flatMap((o, i) => {
      const s = o.disabled || isPlaceholderOption(o) ? null : said(o.label);
      if (!s || (s.level && s.level !== at.level)) return [];
      return (s.left ? s.left === at.left : s.up ? at.year >= s.year! : at.year === s.year) ? [i] : [];
    });
    return hits.length === 0 ? { status: 'none' } : hits.length === 1 ? { status: 'matched', index: hits[0]!, confidence: 0.95 } : { status: 'ambiguous', candidates: hits };
  };
