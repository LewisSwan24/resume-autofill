// A PDF meant to be printed and filled by hand: no boxes of its own, only words and ruled lines. The lines are put together
// into tables and blanks and laid out as the text of a Word file, so that the same reader finds what is asked. The answers
// are then drawn on the page where the pen would have gone. A page that is a picture has no words, and is not read.
import { itemsOfPage, type PdfTextItem, type PdfTextPage } from '../import/extract/pdf';
import { W, lettersOf } from './paragraph';
import { parseXml, readForm, type FormBlock, type FormBox, type WordForm } from './read';

export interface FlatPage extends PdfTextPage {
  view: number[];
  rotate?: number;
  getOperatorList(): Promise<{ fnArray: ArrayLike<number>; argsArray: ArrayLike<unknown> }>;
}
export interface FlatDoc {
  numPages: number;
  getPage(n: number): Promise<FlatPage>;
}

export interface Rect {
  x: number;
  end: number;
  low: number;
  top: number;
}
/** Where one answer is drawn. */
export interface Spot extends Rect {
  page: number;
  /** The size of the words beside it. */
  size: number;
  /** On a line: it stands on the line instead of in the middle. */
  base?: number;
}
/** What to draw for one answer: words in one place, a number before each of 年 月 日, or a tick. */
export type Mark = { kind: 'text'; at: Spot } | { kind: 'date'; at: (Spot & { unit: string })[] } | { kind: 'ticks'; at: Spot[] };

export interface FlatForm {
  form: WordForm;
  marks: Map<string, Mark>;
  /** What is asked where there is no room to write. */
  noRoom: string[];
}

interface Line {
  at: number;
  from: number;
  to: number;
}
interface Letter extends Rect {
  ch: string;
  base: number;
  size: number;
}

// pdf.js's own numbers for what a page draws.
const OP = { save: 10, restore: 11, transform: 12, stroke: [20, 21, 24, 25, 26, 27], fill: [22, 23, 24, 25, 26, 27], strokeColor: 58, fillColor: 59, fillPattern: [55, 57], look: 9, textBegin: 31, letterGap: 33, wordGap: 34, stretch: 35, leading: 36, font: 37, textMode: 38, rise: 39, textMove: 40, textMoveLeading: 41, textMatrix: 42, nextLine: 43, text: 44, clip: [29, 30], formBegin: 74, formEnd: 75, path: 91 };
const DRAW = { move: 0, line: 1, curve: 2, quad: 3, close: 4 };

const MAX_PAGES = 12;
const MAX_ITEMS = 6000;
const MAX_LINES = 4000;
const MAX_LETTERS = 20_000;
/** Of one table, and of the whole file. */
const MAX_CELLS = 3000;
/** The marks one line to write on is made of. */
const MAX_BLANK = 200;
/** How far apart two ends may be and still meet. */
const NEAR = 3;
/** A ruled line is no thicker. */
const THIN = 3;
/** Room for an answer: a word or two at the least. */
const MIN_WIDE = 18;
const MIN_TALL = 7;

type Matrix = [number, number, number, number, number, number];
const times = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
const isMatrix = (a: unknown): a is Matrix => Array.isArray(a) && a.length === 6 && a.every((n) => typeof n === 'number' && Number.isFinite(n));

/** How light a colour is, from 0 to 1. Null for a pattern or anything else that cannot be told. */
function lightness(color: unknown): number | null {
  const hex = typeof color === 'string' ? /^#([0-9a-f]{6})$/i.exec(color)?.[1] : undefined;
  if (!hex) return null;
  const [r, g, b] = [0, 2, 4].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** Whether ink shows on what is under it. What cannot be told is taken for a middling grey. */
const shows = (ink: number | null, paper: number | null): boolean => {
  const [a, b] = [ink ?? 0.4, paper ?? 0.6];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 1.25;
};

const within = (r: Rect, [x, y]: [number, number], slack = 0): boolean => x >= r.x - slack && x <= r.end + slack && y >= r.low - slack && y <= r.top + slack;

const overlap = (a: Rect, b: Rect): Rect => ({ x: Math.max(a.x, b.x), end: Math.min(a.end, b.end), low: Math.max(a.low, b.low), top: Math.min(a.top, b.top) });

/** A piece of text as it was drawn. */
interface Run {
  from: number;
  to: number;
  base: number;
  seen: boolean;
}

/** The straight lines a page draws, its little squares to tick, and every piece of text with whether it can be seen. */
function drawn(ops: { fnArray: ArrayLike<number>; argsArray: ArrayLike<unknown> }, sheet: Rect): { across: Line[]; down: Line[]; squares: Rect[]; runs: Run[] } {
  const runs: Run[] = [];
  /** What was painted, the last on top. */
  const painted: { at: Rect; light: number | null }[] = [];
  let [tm, tl]: [Matrix, Matrix] = [[1, 0, 0, 1, 0, 0], [1, 0, 0, 1, 0, 0]];
  const across: Line[] = [];
  const down: Line[] = [];
  const squares: Rect[] = [];
  interface State {
    m: Matrix;
    stroke: number | null;
    fill: number | null;
    /** From 0, not there at all, to 1. */
    solid: number;
    /** What is drawn outside it does not show. */
    clip: Rect;
    size: number;
    letterGap: number;
    wordGap: number;
    stretch: number;
    leading: number;
    rise: number;
    /** How words are drawn. 3 is not at all, though they can still be read out of the file. */
    mode: number;
  }
  let now: State = { m: [1, 0, 0, 1, 0, 0], stroke: 0, fill: 0, solid: 1, clip: sheet, size: 1, letterGap: 0, wordGap: 0, stretch: 1, leading: 0, rise: 0, mode: 0 };
  const stack: State[] = [];
  let clips = false;
  /** More was painted than is kept track of: nothing on the page is known to be seen. */
  let lost = false;
  const line = (...ends: [number, number, number, number]): void => {
    if (across.length + down.length >= MAX_LINES || !ends.every(Number.isFinite)) return;
    // Only as much of it as is on the page.
    const [x1, x2] = [ends[0], ends[2]].map((x) => Math.min(sheet.end, Math.max(sheet.x, x))) as [number, number];
    const [y1, y2] = [ends[1], ends[3]].map((y) => Math.min(sheet.top, Math.max(sheet.low, y))) as [number, number];
    if (!within(sheet, [(ends[0] + ends[2]) / 2, (ends[1] + ends[3]) / 2], 5) && Math.abs(x1 - x2) < 4 && Math.abs(y1 - y2) < 4) return;
    if (Math.abs(y1 - y2) <= 1 && Math.abs(x1 - x2) >= 4) across.push({ at: (y1 + y2) / 2, from: Math.min(x1, x2), to: Math.max(x1, x2) });
    else if (Math.abs(x1 - x2) <= 1 && Math.abs(y1 - y2) >= 4) down.push({ at: (x1 + x2) / 2, from: Math.min(y1, y2), to: Math.max(y1, y2) });
  };
  for (let i = 0; i < ops.fnArray.length; i += 1) {
    const fn = ops.fnArray[i]!;
    const args = ops.argsArray[i] as unknown[] | null;
    if (fn === OP.save) stack.push(now);
    else if (fn === OP.restore || fn === OP.formEnd) now = stack.pop() ?? now;
    else if (fn === OP.transform && isMatrix(args)) now = { ...now, m: times(now.m, args) };
    else if (fn === OP.formBegin) {
      stack.push(now);
      const m = args?.[0] ? Array.from(args[0] as ArrayLike<number>) : null;
      if (isMatrix(m)) now = { ...now, m: times(now.m, m) };
    } else if (fn === OP.strokeColor) now = { ...now, stroke: lightness(args?.[0]) };
    else if (fn === OP.fillColor) now = { ...now, fill: lightness(args?.[0]) };
    else if (OP.fillPattern.includes(fn)) now = { ...now, fill: null };
    else if (fn === OP.look && Array.isArray(args?.[0])) {
      const clear = (args[0] as [string, unknown][]).find((x) => x?.[0] === 'ca')?.[1];
      if (typeof clear === 'number') now = { ...now, solid: clear };
    }
    else if (fn === OP.font && typeof args?.[1] === 'number') now = { ...now, size: args[1] };
    else if (fn === OP.textMode && typeof args?.[0] === 'number') now = { ...now, mode: args[0] };
    else if (fn === OP.textBegin) tm = tl = [1, 0, 0, 1, 0, 0];
    else if (fn === OP.textMatrix && args?.[0]) {
      const m = Array.from(args[0] as ArrayLike<number>);
      if (isMatrix(m)) tm = tl = m;
    } else if ((fn === OP.textMove || fn === OP.textMoveLeading) && args) {
      if (fn === OP.textMoveLeading) now = { ...now, leading: Number(args[1]) || 0 };
      tm = tl = times(tl, [1, 0, 0, 1, Number(args[0]) || 0, Number(args[1]) || 0]);
    } else if (fn === OP.nextLine) tm = tl = times(tl, [1, 0, 0, 1, 0, now.leading]);
    else if (fn === OP.leading) now = { ...now, leading: -(Number(args?.[0]) || 0) };
    else if (fn === OP.letterGap) now = { ...now, letterGap: Number(args?.[0]) || 0 };
    else if (fn === OP.wordGap) now = { ...now, wordGap: Number(args?.[0]) || 0 };
    else if (fn === OP.stretch) now = { ...now, stretch: (Number(args?.[0]) || 100) / 100 };
    else if (fn === OP.rise) now = { ...now, rise: Number(args?.[0]) || 0 };
    else if (fn === OP.text && Array.isArray(args?.[0])) {
      let long = 0;
      for (const g of args[0] as (number | { width?: number; isSpace?: boolean } | null)[]) long += typeof g === 'number' ? -g * 0.001 * now.size : (g?.width ?? 0) * 0.001 * now.size + now.letterGap + (g?.isSpace ? now.wordGap : 0);
      const start = times(now.m, times(tm, [1, 0, 0, 1, 0, now.rise]));
      tm = times(tm, [1, 0, 0, 1, long * now.stretch, 0]);
      const end = times(now.m, tm);
      const mid: [number, number] = [(start[4] + end[4]) / 2, start[5] + 1];
      const paper = painted.findLast((x) => within(x.at, mid));
      // One that is not kept is not known to be seen, and what it says is not read.
      if (runs.length < MAX_ITEMS) runs.push({ from: Math.min(start[4], end[4]), to: Math.max(start[4], end[4]), base: start[5], seen: now.mode !== 3 && now.mode !== 7 && now.solid > 0.5 && within(now.clip, mid, 1) && shows(now.fill, paper ? paper.light : 1) });
    }
    if (OP.clip.includes(fn)) clips = true;
    if (fn !== OP.path || !args) continue;
    const clipping = clips;
    clips = false;
    const how = args[0] as number;
    const strokes = OP.stroke.includes(how) && shows(now.stroke, 1);
    const fills = OP.fill.includes(how) && shows(now.fill, 1);
    const data = (args[1] as [ArrayLike<number> | null] | null)?.[0];
    if (!data || typeof data !== 'object' || (!strokes && !OP.fill.includes(how) && !clipping)) continue;
    const m = now.m;
    const at = (x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
    // The new clip counts from the next thing drawn.
    const reach: Rect = { x: Infinity, end: -Infinity, low: Infinity, top: -Infinity };
    let points: [number, number][] = [];
    let curved = false;
    let closed = false;
    const finish = (): void => {
      if (points.length > 1) {
        const xs = points.map((p) => p[0]);
        const ys = points.map((p) => p[1]);
        const r: Rect = { x: Math.min(...xs), end: Math.max(...xs), low: Math.min(...ys), top: Math.max(...ys) };
        Object.assign(reach, { x: Math.min(reach.x, r.x), end: Math.max(reach.end, r.end), low: Math.min(reach.low, r.low), top: Math.max(reach.top, r.top) });
        const [wide, tall] = [r.end - r.x, r.top - r.low];
        const box = !curved && points.length >= 4 && points.length <= 5;
        if (OP.fill.includes(how) && now.solid > 0.9 && box && Math.min(wide, tall) > THIN) {
          if (painted.length < 2000) painted.push({ at: overlap(r, now.clip), light: now.fill });
          else lost = true;
          // Painted over, and gone.
          for (const run of runs) if (within(overlap(r, now.clip), [(run.from + run.to) / 2, run.base + 1])) run.seen = false;
        }
        if (strokes && box && closed && within(sheet, middle(r)) && wide >= 5 && wide <= 16 && Math.abs(wide - tall) <= 2.5) squares.push(r);
        else if (fills && box && Math.min(wide, tall) <= THIN) {
          if (wide > tall) line(r.x, (r.low + r.top) / 2, r.end, (r.low + r.top) / 2);
          else line((r.x + r.end) / 2, r.low, (r.x + r.end) / 2, r.top);
        } else if (strokes && !curved) {
          points.forEach((p, k) => k > 0 && line(...points[k - 1]!, ...p));
          if (closed) line(...points.at(-1)!, ...points[0]!);
        }
      }
      points = [];
      curved = false;
      closed = false;
    };
    for (let k = 0; k < data.length; ) {
      const op = data[k]!;
      if (op === DRAW.move) {
        finish();
        points.push(at(data[k + 1]!, data[k + 2]!));
        k += 3;
      } else if (op === DRAW.line) {
        points.push(at(data[k + 1]!, data[k + 2]!));
        k += 3;
      } else if (op === DRAW.curve || op === DRAW.quad) {
        curved = true;
        const n = op === DRAW.curve ? 7 : 5;
        points.push(at(data[k + n - 2]!, data[k + n - 1]!));
        k += n;
      } else {
        closed = op === DRAW.close;
        k += 1;
      }
    }
    finish();
    if (clipping) now = { ...now, clip: overlap(now.clip, reach) };
  }
  return { across: joined(across), down: joined(down), squares: squares.slice(0, 1000), runs: lost ? [] : runs };
}

/** Pieces of one line as one line: Word draws a border again for every cell. */
function joined(lines: Line[]): Line[] {
  const out: Line[] = [];
  for (const l of [...lines].sort((a, b) => a.at - b.at || a.from - b.from)) {
    const same = out.find((o) => Math.abs(o.at - l.at) <= 1.2 && l.from <= o.to + 1.5 && l.to >= o.from - 1.5);
    if (same) {
      same.from = Math.min(same.from, l.from);
      same.to = Math.max(same.to, l.to);
    } else out.push({ ...l });
  }
  return out;
}

const HAN = /[㐀-鿿]/;
const WIDE = /[ᄀ-ᇿ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦□☐■☑]/;
/** How wide letters are, as a share of their size. On the wide side for Latin ones, so that an answer never runs over. */
const share = (ch: string): number => (/[□■☑]/.test(ch) ? 0.75 : ch === '_' ? 0.5 : WIDE.test(ch) ? 1 : /[\silj.,:;'|!]/.test(ch) ? 0.32 : /[MWmw@]/.test(ch) ? 0.9 : /[A-Z]/.test(ch) ? 0.7 : 0.56);
export const wide = (text: string): number => [...text].reduce((n, ch) => n + share(ch), 0);

/** Every letter with its place. A piece of text says how long it is, and its letters share that out. */
function lettersOn(items: readonly PdfTextItem[], sheet: Rect, runs: readonly Run[]): { letters: Letter[]; turned: Rect[] } {
  const letters: Letter[] = [];
  const turned: Rect[] = [];
  for (const item of items) {
    const t = item.transform;
    if (!t || !item.str || letters.length > MAX_LETTERS) continue;
    const [x, base] = [t[4] ?? 0, t[5] ?? 0];
    const size = Math.hypot(t[2] ?? 0, t[3] ?? 0) || item.height || 10;
    if (Math.abs(t[1] ?? 0) > 0.1 * size) {
      turned.push({ x: x - size, end: x + size, low: base, top: base + size });
      continue;
    }
    // Nobody reads four points.
    if (size <= 4) continue;
    const here = runs.filter((u) => Math.abs(u.base - base) <= 1 && u.to >= x - 1 && u.from <= x + (item.width ?? 0) + 1);
    // Only what is known to be seen is read.
    if (!here.some((u) => u.seen)) continue;
    const hidden = here.filter((u) => !u.seen);
    const chars = [...item.str.slice(0, 1000)];
    const all = wide(chars.join('')) || 1;
    let at = x;
    for (const ch of chars) {
      const w = ((item.width ?? 0) * share(ch)) / all;
      const mid = at + w / 2;
      if (within(sheet, [mid, base]) && !hidden.some((u) => mid > u.from - 0.5 && mid < u.to + 0.5)) letters.push({ ch: /[☐◻▢❏❑\uf0a8\uf06f\uf071\uf072\uf0a3\uf08f]/.test(ch) ? '□' : ch, x: at, end: at + w, low: base - size * 0.2, top: base + size * 0.85, base, size });
      at += w;
    }
  }
  return { letters, turned };
}

const middle = (r: Rect): [number, number] => [(r.x + r.end) / 2, (r.low + r.top) / 2];
const holds = (r: Rect, [x, y]: [number, number]): boolean => x > r.x && x < r.end && y > r.low && y < r.top;

interface Cell extends Rect {
  r: number;
  c: number;
  rows: number;
  cols: number;
  /** Open at a side: part of the outline of the table, not a place to write. */
  open: boolean;
}
interface Table extends Rect {
  rows: number;
  cells: Cell[];
  /** The cell at a point. */
  at: (point: [number, number]) => Cell | undefined;
}
/** A cell and what is printed in it. */
interface Full extends Cell {
  page: number;
  lines: Letter[][];
  shut: boolean;
  /** The rest of the cell over it, on the page before. */
  goesOn?: boolean;
}

const cluster = (values: number[]): number[] => {
  const out: number[] = [];
  for (const v of [...values].sort((a, b) => a - b)) if (out.length === 0 || v - out.at(-1)! > NEAR) out.push(v);
  return out;
};

/** Lines that cross or meet make a table; the others are blanks to write on. */
function tablesOf(across: Line[], down: Line[], room: number): { tables: Table[]; loose: Line[] } {
  const group = new Map<Line, number>();
  let next = 0;
  const meets = (h: Line, v: Line): boolean => v.at >= h.from - NEAR && v.at <= h.to + NEAR && h.at >= v.from - NEAR && h.at <= v.to + NEAR;
  for (const start of across) {
    if (group.has(start)) continue;
    const id = next++;
    const queue: { line: Line; flat: boolean }[] = [{ line: start, flat: true }];
    group.set(start, id);
    while (queue.length > 0) {
      const { line, flat } = queue.pop()!;
      for (const other of flat ? down : across) {
        if (group.has(other) || !(flat ? meets(line, other) : meets(other, line))) continue;
        group.set(other, id);
        queue.push({ line: other, flat: !flat });
      }
    }
  }
  const tables: Table[] = [];
  const loose: Line[] = [];
  for (let id = 0; id < next; id += 1) {
    const hs = across.filter((l) => group.get(l) === id);
    const vs = down.filter((l) => group.get(l) === id);
    const xs = cluster(vs.map((l) => l.at));
    const ys = cluster(hs.map((l) => l.at)).reverse();
    if (hs.length < 2 || vs.length < 2 || xs.length < 2 || ys.length < 2) {
      loose.push(...hs);
      continue;
    }
    const [cols, rows] = [xs.length - 1, ys.length - 1];
    // A drawing, or a file out to keep the page busy.
    if (cols * rows > room) continue;
    room -= cols * rows;
    const vsAt = xs.map((x) => vs.filter((l) => Math.abs(l.at - x) <= NEAR));
    const hsAt = ys.map((y) => hs.filter((l) => Math.abs(l.at - y) <= NEAR));
    const covers = (l: Line, at: number, mid: number): boolean => Math.abs(l.at - at) <= NEAR && l.from < mid && l.to > mid;
    // Whether a line runs along the left of a column in a row, and along the top of a row in a column.
    const left = (r: number, c: number): boolean => vsAt[c]!.some((l) => covers(l, xs[c]!, (ys[r]! + ys[r + 1]!) / 2));
    const over = (r: number, c: number): boolean => hsAt[r]!.some((l) => covers(l, ys[r]!, (xs[c]! + xs[c + 1]!) / 2));
    const taken = Array.from({ length: rows }, () => Array<boolean>(cols).fill(false));
    const cells: Cell[] = [];
    const grid: Cell[][] = Array.from({ length: rows }, () => []);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        if (taken[r]![c]) continue;
        let w = 1;
        while (c + w < cols && !left(r, c + w) && !taken[r]![c + w]) w += 1;
        let h = 1;
        const span = (row: number): number[] => Array.from({ length: w }, (_, k) => c + k).filter((k) => !over(row, k));
        while (r + h < rows && span(r + h).length === w && !taken[r + h]!.slice(c, c + w).some(Boolean)) h += 1;
        for (let a = r; a < r + h; a += 1) for (let b = c; b < c + w; b += 1) taken[a]![b] = true;
        const inRows = Array.from({ length: h }, (_, k) => r + k);
        const inCols = Array.from({ length: w }, (_, k) => c + k);
        const walled = inRows.every((k) => left(k, c) && left(k, c + w)) && inCols.every((k) => over(r, k) && over(r + h, k)) && inRows.every((a) => inCols.slice(1).every((b) => !left(a, b)));
        const cell: Cell = { r, c, rows: h, cols: w, open: !walled, x: xs[c]!, end: xs[c + w]!, top: ys[r]!, low: ys[r + h]! };
        cells.push(cell);
        for (const a of inRows) for (const b of inCols) grid[a]![b] = cell;
      }
    }
    const at = ([x, y]: [number, number]): Cell | undefined => (y >= ys[0]! ? undefined : grid[ys.findIndex((low, i) => i > 0 && y > low) - 1]?.[xs.findIndex((end) => x < end) - 1]);
    tables.push({ rows, cells, at, x: xs[0]!, end: xs.at(-1)!, top: ys[0]!, low: ys.at(-1)! });
  }
  return { tables, loose };
}

/** One printed line: its letters from left to right, with a space of its own wherever there is room between two. */
function linesIn(letters: Letter[], rules: Line[], squares: Rect[], edge: number, inCell: boolean): Letter[][] {
  const rows: { base: number; size: number; letters: Letter[] }[] = [];
  for (const l of [...letters].sort((a, b) => b.base - a.base)) {
    const row = rows.find((r) => Math.abs(r.base - l.base) <= 0.45 * Math.max(r.size, l.size));
    if (row) row.letters.push(l);
    else rows.push({ base: l.base, size: l.size, letters: [l] });
  }
  for (const s of squares) {
    const [, y] = middle(s);
    const row = rows.find((r) => y > r.base - r.size * 0.4 && y < r.base + r.size);
    // Some fonts draw their □ and say it as well.
    if (row && !row.letters.some((l) => l.ch === '□' && Math.abs(l.x - s.x) < 6)) row.letters.push({ ...s, ch: '□', base: row.base, size: row.size });
  }
  for (const rule of rules) {
    // The line the words stand on, or a little under them.
    const row = rows.filter((r) => rule.at <= r.base + 2 && rule.at >= r.base - r.size * 0.8).sort((a, b) => Math.abs(a.base - rule.at) - Math.abs(b.base - rule.at))[0];
    if (!row) continue;
    // What is printed over the line is underlined; the rest of it is to write on.
    let from = rule.from;
    const over = row.letters.filter((l) => l.ch.trim() && l.ch !== '_' && l.end > rule.from + 1 && l.x < rule.to - 1).sort((a, b) => a.x - b.x);
    const gaps: [number, number][] = [];
    for (const l of over) {
      gaps.push([from, l.x]);
      from = Math.max(from, l.end);
    }
    gaps.push([from, rule.to]);
    for (const [a, b] of gaps) {
      if (b - a < MIN_WIDE) continue;
      const n = Math.min(MAX_BLANK, Math.max(3, Math.round((b - a) / 5)));
      for (let k = 0; k < n; k += 1) row.letters.push({ ch: '_', x: a + ((b - a) * k) / n, end: a + ((b - a) * (k + 1)) / n, base: row.base, size: row.size, low: rule.at, top: row.base + row.size });
    }
  }
  const lines = rows
    .sort((a, b) => b.base - a.base)
    .map((r) => {
      const out: Letter[] = [];
      let spaced = false;
      for (const l of r.letters.sort((a, b) => a.x - b.x)) {
        if (!l.ch.trim()) {
          spaced = true;
          continue;
        }
        const before = out.at(-1);
        const gap = before ? l.x - before.end : 0;
        // 2027 年: Word sets digits a little apart from 汉字, and there is no space in what was typed.
        const close = before !== undefined && gap < 0.45 * r.size && ((HAN.test(before.ch) && /\d/.test(l.ch)) || (HAN.test(l.ch) && /\d/.test(before.ch)));
        if (before && !close && (spaced || gap > 0.3 * r.size)) {
          // As wide as it is: room left between two questions is where the first is answered.
          const n = gap < 0.9 * r.size ? 1 : Math.min(60, Math.round(gap / (0.28 * r.size)));
          for (let k = 0; k < n; k += 1) out.push({ ...before, ch: ' ', x: before.end + (gap * k) / n, end: before.end + (gap * (k + 1)) / n });
        }
        out.push(l);
        spaced = false;
      }
      while (out.at(-1)?.ch.trim() === '') out.pop();
      while (out[0]?.ch.trim() === '') out.shift();
      return out;
    })
    .filter((l) => l.length > 0);
  // A line that is full goes on in the next.
  for (let i = lines.length - 2; i >= 0; i -= 1) {
    const [line, next] = [lines[i]!, lines[i + 1]!];
    const [last, first] = [line.at(-1)!, next[0]!];
    const full = last.end + (/[A-Za-z]/.test(first.ch) ? Math.max(1.4 * last.size, (next.find((l) => !l.ch.trim())?.x ?? next.at(-1)!.end) - first.x) : 1.4 * last.size) > edge;
    // Outside a table a full line may well be the whole question. Only Yes □ is sure to go on with No □.
    if (!full || !(inCell || last.ch === '□')) continue;
    // Univer-sity: a word longer than its cell is broken anywhere.
    const apart = !WIDE.test(last.ch) && !WIDE.test(first.ch) && last.ch !== '_' && (line.some((l) => !l.ch.trim()) || edge - last.end > 0.6 * last.size);
    lines.splice(i, 2, [...line, ...(apart ? [{ ...last, ch: ' ', x: last.end }] : []), ...next]);
  }
  return lines;
}

const esc = (s: string): string => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, ' ').replace(/[&<>]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;'));

/** What stands behind a paragraph or a cell of the markup. */
interface Behind extends Rect {
  page: number;
  letters: Letter[][];
}

const said = (letters: readonly Letter[]): string => letters.map((l) => l.ch).join('');
const median = (values: number[]): number => [...values].sort((a, b) => a - b)[values.length >> 1] ?? 10.5;

type Block = Behind | { rows: number; cells: Full[] };

/** Puts the half of a table that stands on the next page under the first one, if it is that. */
function goOn(over: { rows: number; cells: Full[] }, under: { rows: number; cells: Full[] }): boolean {
  const sides = (t: { cells: Full[] }): [number, number] => [Math.min(...t.cells.map((c) => c.x)), Math.max(...t.cells.map((c) => c.end))];
  const [a, b] = [sides(over), sides(under)];
  if (Math.abs(a[0] - b[0]) > NEAR || Math.abs(a[1] - b[1]) > NEAR) return false;
  for (const c of under.cells) {
    const above = over.cells.find((o) => o.r + o.rows === over.rows && Math.abs(o.x - c.x) <= NEAR && Math.abs(o.end - c.end) <= NEAR);
    // 教育经历 down the side is printed once, and its cell goes on empty.
    const goesOn = c.r === 0 && c.rows > 1 && c.lines.length === 0 && above !== undefined && (above.lines.length > 0 || above.shut || above.goesOn === true);
    over.cells.push({ ...c, r: c.r + over.rows, ...(goesOn ? { goesOn } : {}) });
  }
  over.rows += under.rows;
  return true;
}

/** Null when there are no words to read: a scan. */
export async function readFlatPdf(doc: FlatDoc): Promise<FlatForm | null> {
  const all: Block[] = [];
  let room = MAX_ITEMS;
  let cellsLeft = MAX_CELLS;
  const paragraph = (line: readonly Letter[]): string => `<w:p>${line.length > 0 ? `<w:r><w:t xml:space="preserve">${esc(said(line))}</w:t></w:r>` : ''}</w:p>`;
  for (let n = 1; n <= Math.min(doc.numPages, MAX_PAGES) && room > 0; n += 1) {
    const page = await doc.getPage(n);
    if ((page.rotate ?? 0) % 360 !== 0) continue;
    const [left = 0, bottom = 0, right = 0, top = 0] = page.view;
    const sheet: Rect = { x: left, end: right, low: bottom, top };
    const items = await itemsOfPage(page, room);
    room -= items.length;
    const { across, down, squares, runs } = drawn(await page.getOperatorList(), sheet);
    const { letters, turned } = lettersOn(items, sheet, runs);
    // The last lines of a table may stand on a page without a word. A scan has none on any.
    if (letters.length === 0 && all.length === 0) continue;
    const { tables, loose } = tablesOf(across, down, cellsLeft);
    cellsLeft -= tables.reduce((k, t) => k + t.cells.length, 0);
    // A table drawn inside a cell of another is read as part of the bigger one.
    const outer = tables.filter((t) => !tables.some((o) => o !== t && (o.end - o.x) * (o.top - o.low) > (t.end - t.x) * (t.top - t.low) && holds(o, middle(t))));
    const inTable = (at: [number, number]): boolean => outer.some((t) => holds(t, at));
    const ruleAt = (l: Line): [number, number] => [(l.from + l.to) / 2, l.at + 1];
    const blocks: { top: number; block: Block }[] = [];
    // The words keep as far from the right of the page as from the left.
    const margin = right - (Math.min(...letters.map((l) => l.x), right) - left);
    for (const line of linesIn(letters.filter((l) => !inTable(middle(l))), loose.filter((l) => !inTable(ruleAt(l))), squares.filter((s) => !inTable(middle(s))), margin, false)) {
      const { base, size } = line[0]!;
      blocks.push({ top: base + size, block: { page: n, letters: [line], x: line[0]!.x, end: Math.max(line.at(-1)!.end, right - Math.max(36, line[0]!.x - left)), low: base - size * 0.3, top: base + size } });
    }
    for (const t of outer) {
      const inCells = <T>(things: readonly T[], where: (thing: T) => [number, number]): Map<Cell, T[]> => {
        const out = new Map<Cell, T[]>();
        for (const thing of things) {
          const cell = t.at(where(thing));
          if (!cell) continue;
          const has = out.get(cell);
          if (has) has.push(thing);
          else out.set(cell, [thing]);
        }
        return out;
      };
      const [words, rules, ticks] = [inCells(letters, middle), inCells(loose, ruleAt), inCells(squares, middle)];
      const cells = t.cells.map((c): Full => {
        const lines = linesIn(words.get(c) ?? [], rules.get(c) ?? [], ticks.get(c) ?? [], c.end - 5, true);
        // Taken, for all the reader needs to know: words written up the side, or no cell at all.
        return { ...c, page: n, lines, shut: lines.length === 0 && (c.open || turned.some((x) => holds(c, middle(x))) || c.end - c.x < MIN_WIDE || c.top - c.low < MIN_TALL) };
      });
      blocks.push({ top: t.top, block: { rows: t.rows, cells } });
    }
    blocks.sort((a, b) => b.top - a.top);
    // Page numbers and the like stand between the two halves of a table that runs on.
    const running = (text: string): boolean => /^(?:第?\s*\d+\s*(?:页.{0,12}|[/／]\s*\d+)?|page \d+.{0,12}|[-–—\s\d]+)$/i.test(text.trim());
    const shown = blocks.map((b) => b.block).filter((b) => 'rows' in b || !running(said(b.letters[0]!)));
    const [last, first] = [all.at(-1), shown[0]];
    if (last && first && 'rows' in last && 'rows' in first && last.cells.at(-1)!.page === n - 1 && goOn(last, first)) shown.shift();
    if (letters.length > 0) all.push(...shown);
  }
  let body = '';
  const units: Behind[] = [];
  for (const block of all) {
    if (!('rows' in block)) {
      body += paragraph(block.letters[0]!);
      units.push(block);
      continue;
    }
    const xs = cluster(block.cells.flatMap((c) => [c.x, c.end]));
    const colOf = (x: number): number => xs.reduce((best, at, i) => (Math.abs(at - x) < Math.abs(xs[best]! - x) ? i : best), 0);
    body += '<w:tbl><w:tblPr/>';
    for (let r = 0; r < block.rows; r += 1) {
      body += '<w:tr>';
      for (const c of block.cells.filter((x) => x.r <= r && r < x.r + x.rows).sort((a, b) => a.x - b.x)) {
        const first = c.r === r && !c.goesOn;
        const cols = colOf(c.end) - colOf(c.x);
        const tall = c.rows > 1 || c.goesOn || block.cells.some((x) => x.goesOn && x.r === c.r + c.rows && Math.abs(x.x - c.x) <= NEAR);
        body += `<w:tc><w:tcPr>${cols > 1 ? `<w:gridSpan w:val="${cols}"/>` : ''}${tall ? (first ? '<w:vMerge w:val="restart"/>' : '<w:vMerge/>') : ''}</w:tcPr>${first && c.shut ? '<w:p><w:r><w:t>=</w:t></w:r></w:p>' : first && c.lines.length > 0 ? c.lines.map(paragraph).join('') : '<w:p/>'}</w:tc>`;
        units.push({ page: c.page, letters: first ? c.lines : [], x: c.x, end: c.end, low: c.low, top: c.top });
      }
      body += '</w:tr>';
    }
    body += '</w:tbl>';
  }
  if (units.length === 0) return null;

  const xml = parseXml(`<w:document xmlns:w="${W}"><w:body>${body}</w:body></w:document>`);
  if (!xml) return null;
  const behind = new Map<Element, Behind>();
  const lines = new Map<Element, { line: Letter[]; in: Behind }>();
  const tops = [...xml.documentElement.firstElementChild!.children].flatMap((el) => (el.localName === 'tbl' ? [...el.children].filter((c) => c.localName === 'tr').flatMap((tr) => [...tr.children].filter((c) => c.localName === 'tc')) : [el]));
  tops.forEach((el, i) => {
    const unit = units[i]!;
    behind.set(el, unit);
    (el.localName === 'p' ? [el] : [...el.children].filter((c) => c.localName === 'p')).forEach((p, k) => unit.letters[k] && lines.set(p, { line: unit.letters[k]!, in: unit }));
  });
  const usual = median(units.flatMap((u) => u.letters.flat().map((l) => l.size)));

  const form = readForm(xml);
  const marks = new Map<string, Mark>();
  for (const box of form.boxes) {
    const mark = markOf(box, behind, lines, usual);
    if (mark) marks.set(box.id, mark);
  }
  // Only what can be written is asked: a box with words printed in it has no room for others.
  const kept = (b: FormBox): boolean => marks.has(b.id);
  const blocks = form.blocks.flatMap((b): FormBlock[] => {
    if (b.kind === 'heading') return [b];
    if (b.kind === 'box') return kept(b.box) ? [b] : [];
    const rows = b.rows.map((r) => r.map((c) => (typeof c === 'string' || kept(c) ? c : ''))).filter((r) => r.some((c) => typeof c !== 'string'));
    return rows.length > 0 ? [{ ...b, rows }] : [];
  });
  return { form: { blocks: blocks.filter((b, i) => b.kind !== 'heading' || (blocks[i + 1] !== undefined && blocks[i + 1]!.kind !== 'heading')), boxes: form.boxes.filter(kept) }, marks, noRoom: [...new Set(form.boxes.filter((b) => !kept(b)).map((b) => b.label))] };
}

/** A number goes before each of 年 月 日, where there is room for it. */
function dateIn(line: readonly Letter[], page: number, from: number): (Spot & { unit: string })[] | null {
  const out: (Spot & { unit: string })[] = [];
  let start = from;
  for (const l of line) {
    if (/[年月日]/.test(l.ch)) {
      if (l.x - start < 9) return null;
      out.push({ page, unit: l.ch, x: start, end: l.x, low: l.low, top: l.top, size: l.size, base: l.base });
    }
    if (l.ch.trim() && l.ch !== '_') start = l.end;
  }
  return out.length > 0 ? out : null;
}

function markOf({ place, date }: FormBox, behind: ReadonlyMap<Element, Behind>, lines: ReadonlyMap<Element, { line: Letter[]; in: Behind }>, usual: number): Mark | null {
  if (place.kind === 'field') return null;
  if (place.kind === 'ticks') {
    const at = place.options.map((o) => {
      const said = lines.get(o.p);
      const l = said?.line[o.at];
      return l && lettersOf(o.p).length === said.line.length ? { page: said.in.page, x: l.x, end: Math.max(l.end, l.x + 6), low: l.low, top: l.top, size: l.size } : null;
    });
    return at.every((s) => s !== null) ? { kind: 'ticks', at } : null;
  }
  if (place.kind === 'cell') {
    const cell = behind.get(place.cell);
    if (!cell) return null;
    const printed = cell.letters.filter((line) => line.some((l) => l.ch.trim() && l.ch !== '_'));
    if (printed.length === 0) return { kind: 'text', at: { page: cell.page, x: cell.x + 3, end: cell.end - 3, low: cell.low + 1, top: cell.top - 1, size: usual } };
    const at = date && printed.length === 1 ? dateIn(printed[0]!, cell.page, cell.x + 2) : null;
    return at ? { kind: 'date', at } : null;
  }
  const on = lines.get(place.p);
  if (!on || lettersOf(place.p).length !== on.line.length) return null;
  const { line } = on;
  const blanks = line.slice(place.start, place.end).filter((l) => l.ch.trim());
  // Where a blank runs over two lines, the longer part takes the answer.
  const bases = [...new Set(blanks.map((l) => l.base))].sort((p, q) => blanks.filter((l) => l.base === q).length - blanks.filter((l) => l.base === p).length);
  const base = bases[0] ?? (line[place.start - 1] ?? line[0]!).base;
  const same = (l: Letter): boolean => l.base === base;
  const x = line.slice(0, place.start).filter((l) => same(l) && l.ch.trim()).reduce((n, l) => Math.max(n, l.end), on.in.x);
  if (blanks.some((l) => l.ch !== '_' && l.ch !== '＿')) {
    const at = date && bases.length === 1 ? dateIn(line.slice(place.start, place.end), on.in.page, x) : null;
    return at ? { kind: 'date', at } : null;
  }
  const { size, low, top } = line.find(same)!;
  const next = line.slice(place.end).find((l) => same(l) && l.ch.trim());
  const blank = blanks.filter(same);
  // Along the blank itself, or on from the label up to what comes next.
  const spot: Spot = { page: on.in.page, x: blank[0] ? Math.max(x, blank[0].x) + 1 : x + 3, end: blank[0] ? blank.at(-1)!.end : (next?.x ?? on.in.end) - 3, low, top, size, base };
  return spot.end - spot.x >= MIN_WIDE ? { kind: 'text', at: spot } : null;
}

/** Words as they will stand on the page. */
export interface Drawn extends Rect {
  page: number;
  size: number;
  /** One under the other, each with the height its letters stand at. */
  lines: { text: string; base: number }[];
  tick?: boolean;
}

const SMALLEST = 6;
const LEADING = 1.2;

/** Lines no wider than the box. Null when a word would have to be broken, unless it may be. */
function wrap(text: string, size: number, width: number, breaks: boolean): string[] | null {
  const out: string[] = [];
  for (const part of text.split('\n')) {
    let line = '';
    // 汉字 may break anywhere, other words only between them unless one is longer than the line.
    for (const word of part.match(/[ᄀ-ᇿ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]|[^\sᄀ-ᇿ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]+|\s+/g) ?? ['']) {
      if (line.trim() && wide(line + word.trimEnd()) * size > width) {
        out.push(line.trimEnd());
        line = '';
      }
      if (!line && !word.trim()) continue;
      line += word;
      while (wide(line) * size > width && [...line].length > 1) {
        if (!breaks) return null;
        const chars = [...line];
        let k = chars.length - 1;
        while (k > 1 && wide(chars.slice(0, k).join('')) * size > width) k -= 1;
        out.push(chars.slice(0, k).join(''));
        line = chars.slice(k).join('');
      }
    }
    out.push(line.trimEnd());
  }
  return out;
}

function fit(text: string, at: Spot): Drawn | null {
  const width = at.end - at.x;
  const height = at.top - at.low;
  const largest = Math.min(12, Math.max(8, at.size));
  // Smaller before an address or a number is broken in two.
  for (let step = 0, steps = Math.floor((largest - SMALLEST) / 0.5) + 1; step < 2 * steps; step += 1) {
    const size = largest - (step % steps) * 0.5;
    const lines = at.base === undefined ? wrap(text, size, width, step >= steps) : [text.replace(/\s*\n\s*/g, ' ')];
    if (!lines) continue;
    if (at.base !== undefined) {
      if (wide(lines[0]!) * size <= width) return { ...at, size, lines: [{ text: lines[0]!, base: at.base }] };
      continue;
    }
    const all = lines.length * size * LEADING;
    if (all > height) continue;
    const top = at.top - (height - all) / 2;
    return { ...at, size, lines: lines.map((t, i) => ({ text: t, base: top - i * size * LEADING - size * 0.95 })) };
  }
  return null;
}

const numbersOf = (value: string): string[] => value.match(/\d+/g) ?? [];

/** What to draw for a value, or null when there is no room for it. */
export function drawnFor(mark: Mark, value: string, options?: readonly string[]): Drawn[] | null {
  if (mark.kind === 'ticks') {
    const at = mark.at[options?.indexOf(value) ?? -1];
    return at ? [{ ...at, lines: [], tick: true }] : null;
  }
  if (mark.kind === 'text') {
    const one = fit(value, mark.at);
    return one && [one];
  }
  const numbers = numbersOf(value);
  // 2024年7月至2026年6月 takes its numbers in turn. Anything else, 至今 among them, would land in the wrong place.
  if (numbers.length !== mark.at.length || /[^\d\s年月日至到.\-/—–~～]/.test(value) || !mark.at.every((s, i) => (s.unit === '年') === (numbers[i]!.length === 4))) return null;
  const all = mark.at.map((s, i) => fit(numbers[i]!, s));
  return all.every((d) => d !== null) ? all : null;
}
