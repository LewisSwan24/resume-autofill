// The average of a transcript, so that nobody adds it up by hand: course, credits and mark on each line, as copied from
// a school's own page or a spreadsheet. Pure.

export interface MarkRow {
  course: string;
  credits: number;
  /** Out of 100. */
  mark: number;
}

export interface MarkList {
  rows: MarkRow[];
  /** Lines with letters or words for a mark, or no mark: not counted. */
  left: string[];
}

const NUM = /^\d{1,3}(?:\.\d{1,2})?$/;
const HEAD = /课程|学分|成绩|分数|course|credit|unit|mark|grade/i;

/** Course, credits and mark in any order that the header names; without a header, credits before the mark. */
export function readMarks(text: string): MarkList {
  const lines = text
    .normalize('NFKC')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const cellsOf = (line: string) => (line.includes('\t') ? line.split('\t') : line.split(/\s*[,，;；|]\s*|\s{2,}/)).map((c) => c.trim());
  const rows: MarkRow[] = [];
  const left: string[] = [];
  let creditsAt = -1;
  let markAt = -1;
  for (const line of lines) {
    let cells = cellsOf(line);
    const numbers = cells.filter((c) => NUM.test(c));
    if (numbers.length === 0 && HEAD.test(line) && cells.length > 1) {
      creditsAt = cells.findIndex((c) => /学分|credit|unit/i.test(c) && !/绩点|point/i.test(c));
      markAt = cells.findIndex((c) => /成绩|分数|总评|mark|score|grade|result/i.test(c) && !/绩点|point|性质|类型/i.test(c));
      continue;
    }
    // One space between them: the last two numbers of the line.
    if (cells.length === 1) {
      const m = /^(.*?\D)\s+(\d{1,2}(?:\.\d{1,2})?)\s+(\d{1,3}(?:\.\d{1,2})?)$/.exec(line) ?? /^(\D*?)(\d{1,2}(?:\.\d{1,2})?)\s+(\d{1,3}(?:\.\d{1,2})?)$/.exec(line);
      if (m) cells = [m[1]!.trim(), m[2]!, m[3]!];
    }
    const byHead = creditsAt >= 0 && markAt >= 0 && cells.length > Math.max(creditsAt, markAt);
    const picked = byHead ? [cells[creditsAt]!, cells[markAt]!] : cells.filter((c) => NUM.test(c)).slice(-2);
    const [credits, mark] = picked.map((c) => (NUM.test(c) ? Number(c) : NaN));
    if (picked.length < 2 || !(credits! > 0 && credits! <= 60) || !(mark! >= 0 && mark! <= 100)) {
      left.push(line);
      continue;
    }
    rows.push({ course: cells.find((c) => /\p{L}/u.test(c)) ?? '', credits: credits!, mark: mark! });
  }
  return { rows, left };
}

const round = (n: number, places: number): string => String(Math.round(n * 10 ** places) / 10 ** places);

/** Weighted by credits. */
export function averageOf(rows: readonly MarkRow[]): string {
  const credits = rows.reduce((n, r) => n + r.credits, 0);
  return credits > 0 ? round(rows.reduce((n, r) => n + r.mark * r.credits, 0) / credits, 2) : '';
}

/** Two ways of turning marks into points that many schools publish. A school with its own table gives its own figure. */
export const POINT_RULES = {
  /** 90–100 is 4, 80–89 is 3, 70–79 is 2, 60–69 is 1. */
  four: { scale: '4.0', of: (mark: number) => (mark >= 90 ? 4 : mark >= 80 ? 3 : mark >= 70 ? 2 : mark >= 60 ? 1 : 0) },
  /** (mark − 50) ÷ 10 from 60 up. */
  five: { scale: '5.0', of: (mark: number) => (mark >= 60 ? (mark - 50) / 10 : 0) },
} as const;
export type PointRule = keyof typeof POINT_RULES;

export function pointsOf(rows: readonly MarkRow[], rule: PointRule): string {
  const credits = rows.reduce((n, r) => n + r.credits, 0);
  return credits > 0 ? round(rows.reduce((n, r) => n + POINT_RULES[rule].of(r.mark) * r.credits, 0) / credits, 2) : '';
}
