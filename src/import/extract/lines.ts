// From positioned pieces of text to lines in reading order, with two columns read one after the other.
import { findDateRange } from '../parse/dates';
import { segmentLayoutBlocks } from './layout2d';
import type { TextLine } from './types';

export interface Piece {
  text: string;
  x: number;
  /** Baseline, from the bottom of the page: a larger y is higher up. */
  y: number;
  width: number;
  fontSize: number;
  /** Which font, by whatever name the file gives it. */
  font?: string;
}

/** Words under this share of the line's largest are set smaller on purpose. Two scripts side by side differ by less. */
const SMALLER = 0.93;
/** A column of labels is no wider than this share of the page. */
const MAX_LABEL_COLUMN = 0.25;
/** More labels than fit down a page is no table. */
const MAX_LABELS = 200;

/** A gap this many times the font size separates two cells on a line. */
const CELL_GAP = 2;
/** A gap this many times the font size is a space between words. */
const WORD_GAP = 0.2;
const BIN = 2;
/** The narrowest gutter worth calling one, in points. */
const MIN_GUTTER = 8;
/** A column has at least this many lines. */
const MIN_COLUMN_LINES = 4;
/** Most lines of a real column start at the same x. A right-aligned date does not. */
const MIN_ALIGNED = 0.5;
const ALIGN_TOLERANCE = 3;
/** The widest page the PDF format allows. A file that says more is not describing a page. */
const MAX_PAGE_WIDTH = 14_400;
/** Far more text than fits on a page anyone could read. The rest of the page is not read. */
const MAX_PIECES_PER_PAGE = 20_000;

const lowest = (values: number[]): number => values.reduce((a, b) => (b < a ? b : a), Infinity);
const highest = (values: number[]): number => values.reduce((a, b) => (b > a ? b : a), -Infinity);

export function rowsOf(pieces: Piece[]): Piece[][] {
  const sorted = [...pieces].sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: Piece[][] = [];
  for (const piece of sorted) {
    const row = rows[rows.length - 1];
    const tolerance = Math.max(piece.fontSize, 1) * 0.5;
    if (row && Math.abs(row[0]!.y - piece.y) <= tolerance) row.push(piece);
    else rows.push([piece]);
  }
  return rows;
}

function lineOf(row: Piece[], page: number): TextLine {
  const pieces = [...row].sort((a, b) => a.x - b.x);
  const cells: string[] = [];
  let current = '';
  let end = pieces[0]!.x;
  let size = 0;
  const largest = highest(pieces.map((p) => p.fontSize));
  let big = '';
  let mixed = false;
  let ended = false;
  let secondCell: Piece | undefined;
  for (const p of pieces) {
    const gap = p.x - end;
    // The first run of the largest words, up to the first smaller one. Dates before it can be small too.
    if (p.fontSize >= largest * SMALLER) {
      if (!ended) big += `${big && gap > p.fontSize * WORD_GAP && !big.endsWith(' ') ? ' ' : ''}${p.text}`;
    } else {
      mixed = true;
      ended ||= !!big.trim();
    }
    size = Math.max(size, p.fontSize);
    if (current && gap > p.fontSize * CELL_GAP) {
      cells.push(current.trim());
      current = '';
      secondCell ??= p;
    } else if (current && gap > p.fontSize * WORD_GAP && !current.endsWith(' ') && !p.text.startsWith(' ')) {
      current += ' ';
    }
    current += p.text;
    end = Math.max(end, p.x + p.width);
  }
  if (current.trim()) cells.push(current.trim());
  const labelled = cells.length === 2 && !!pieces[0]!.font && !!secondCell?.font && pieces[0]!.font !== secondCell.font;
  return {
    text: cells.join(' '), cells, page, fontSize: Math.round(size * 10) / 10,
    ...(mixed && ended ? { lead: big.trim() } : {}),
    ...(labelled ? { labelled } : {}),
  };
}

/** Baselines land on a grid: the same spacing can differ by this much, in points. */
const PITCH_TOLERANCE = 0.3;

const middle = (values: number[]): number => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

/** A heading is at least this much larger than the text under it. A project's name or its dates can be a little larger. */
const HEADING = 1.17;

const rowAt = (rows: Piece[][], y: number): Piece[] | undefined => rows.find((r) => Math.abs(r[0]!.y - y) <= 1);

/**
 * Labels or dates down the left with what they say on the right, which is read a row at a time. Two columns of a page
 * look much the same, but a column has lines of its own that the other side does not share, and its headings stand
 * beside the other column's text. Here every label has its first line of text beside it, and a heading has nothing.
 */
export function isLabelTable(left: Piece[], right: Piece[], pageWidth: number): boolean {
  if (highest(left.map((p) => p.x + p.width)) - lowest(left.map((p) => p.x)) > pageWidth * MAX_LABEL_COLUMN) return false;
  const labels = rowsOf(left);
  if (labels.length > MAX_LABELS) return false;
  const values = rowsOf(right);
  const body = middle(values.map((v) => highest(v.map((p) => p.fontSize))));
  const isHeading = (row: Piece[]): boolean => highest(row.map((p) => p.fontSize)) >= body * HEADING;
  if (values.length <= labels.length) return false;
  if (labels.every((l) => isHeading(l) !== !!rowAt(values, l[0]!.y))) return true;
  // Dates down the left, each beside its entry, under headings hardly larger than the text: only dates have words beside them.
  const dated = labels.map((l) => !!findDateRange(lineOf(l, 0).text.normalize('NFKC')));
  return dated.filter(Boolean).length >= 2 && labels.every((l, i) => dated[i] === !!rowAt(values, l[0]!.y));
}

/** The rows of a label table, with a label that wrapped put back on its first line. */
function linesOfTable(left: Piece[], right: Piece[], page: number): TextLine[] {
  const values = rowsOf(right);
  // From a line of text to the next line of the same text: lines with no label beside them go on from the one above.
  const leftRows = rowsOf(left);
  const pitch = highest(values.flatMap((v, i) => (i > 0 && !rowAt(leftRows, v[0]!.y) ? [values[i - 1]![0]!.y - v[0]!.y] : [])));
  const column = lowest(right.map((p) => p.x)) - lowest(left.map((p) => p.x));
  const widthOf = (r: Piece[]): number => highest(r.map((p) => p.x + p.width)) - lowest(r.map((p) => p.x));
  const room = highest(values.map(widthOf));
  /** Whether the first word of a row had no room at the end of the one above it. */
  const ranOver = (above: Piece[], row: Piece[], width: number): boolean => {
    const first = row[0]!;
    const word = first.text.trim().split(/\s/)[0]!;
    return widthOf(above) + (first.width * word.length) / Math.max(first.text.trim().length, 1) + first.fontSize * WORD_GAP > width;
  };
  const labels: { y: number; row: Piece[] }[] = [];
  let last: Piece[] | undefined;
  for (const row of leftRows) {
    const open = labels[labels.length - 1];
    // It wrapped if it is one line down with no room on the line above, and what it says goes on from there too.
    const said = last && rowAt(values, last[0]!.y);
    const goesOn = rowAt(values, row[0]!.y);
    if (open && last && said && goesOn && last[0]!.y - row[0]!.y <= pitch + PITCH_TOLERANCE && ranOver(last, row, column) && ranOver(said, goesOn, room)) open.row.push(...row);
    else labels.push({ y: row[0]!.y, row: [...row] });
    last = row;
  }
  const beside = new Set<Piece[]>();
  const out = values.map((value) => {
    const said = lineOf(value, page);
    const label = labels.find((l) => Math.abs(l.y - value[0]!.y) <= 1);
    if (!label) return { y: value[0]!.y, line: said };
    beside.add(label.row);
    const name = rowsOf(label.row).map((r) => lineOf(r, page).text).join(' ');
    return { y: label.y, line: { ...said, text: `${name} ${said.text}`, cells: [name, said.text], labelled: true } };
  });
  for (const l of labels) if (!beside.has(l.row)) out.push({ y: l.y, line: lineOf(l.row, page) });
  return out.sort((a, b) => b.y - a.y).map((x) => x.line);
}

/** The middle of the widest strip no piece crosses, if each side of it reads as a column. */
export function findGutter(pieces: Piece[], pageWidth: number): number | null {
  if (!(pageWidth > 0 && pageWidth <= MAX_PAGE_WIDTH)) return null;
  const count = Math.ceil(pageWidth / BIN) + 1;
  // Where each piece starts and stops, added up afterwards: a piece as wide as the page costs no more than a short one.
  const changes = new Int32Array(count + 1);
  const left = lowest(pieces.map((p) => p.x));
  const right = highest(pieces.map((p) => p.x + p.width));
  for (const p of pieces) {
    const first = Math.max(Math.floor(p.x / BIN), 0);
    const last = Math.min(Math.floor((p.x + p.width) / BIN), count - 1);
    if (!(first <= last)) continue;
    changes[first]! += 1;
    changes[last + 1]! -= 1;
  }
  let best: { from: number; size: number } | null = null;
  let from = -1;
  let covering = 0;
  for (let b = 0; b < count; b++) {
    covering += changes[b]!;
    const inside = b * BIN > left && b * BIN < right;
    if (inside && covering === 0) {
      if (from < 0) from = b;
      const size = (b - from + 1) * BIN;
      if (!best || size > best.size) best = { from, size };
    } else {
      from = -1;
    }
  }
  if (!best || best.size < MIN_GUTTER) return null;
  const gutter = best.from * BIN + best.size / 2;
  const isColumn = (side: Piece[]): boolean => {
    const rows = rowsOf(side);
    if (rows.length < MIN_COLUMN_LINES) return false;
    const starts = rows.map((r) => lowest(r.map((p) => p.x)));
    const edge = lowest(starts);
    return starts.filter((x) => x - edge <= ALIGN_TOLERANCE).length / starts.length >= MIN_ALIGNED;
  };
  return isColumn(pieces.filter((p) => p.x < gutter)) && isColumn(pieces.filter((p) => p.x >= gutter)) ? gutter : null;
}

const MIN_BAND_GAP = 16;

/** Split a page into vertical bands when a wide gap separates a full-width banner from multi-column content below. */
function bandsOf(pieces: Piece[]): Piece[][] {
  const rows = rowsOf(pieces);
  if (rows.length < MIN_COLUMN_LINES + 1) return [pieces];
  const bands: Piece[][] = [];
  let current: Piece[] = [...rows[0]!];
  for (let i = 1; i < rows.length; i++) {
    const prev = rows[i - 1]!;
    const next = rows[i]!;
    const prevY = lowest(prev.map((p) => p.y));
    const nextY = highest(next.map((p) => p.y));
    const maxFont = Math.max(...prev.map((p) => p.fontSize), ...next.map((p) => p.fontSize), 10);
    if (prevY - nextY > Math.max(MIN_BAND_GAP, maxFont * 1.6)) {
      bands.push(current);
      current = [...next];
    } else {
      current.push(...next);
    }
  }
  bands.push(current);
  return bands;
}

function readBand(band: Piece[], page: number, pageWidth: number): TextLine[] {
  const gutter = findGutter(band, pageWidth);
  const parts = gutter === null ? [band] : [band.filter((p) => p.x < gutter), band.filter((p) => p.x >= gutter)];
  if (parts.length === 2 && isLabelTable(parts[0]!, parts[1]!, pageWidth)) return linesOfTable(parts[0]!, parts[1]!, page);
  return parts.flatMap((part) => rowsOf(part).map((row) => lineOf(row, page)));
}

export function linesOfPage(pieces: Piece[], page: number, pageWidth: number): TextLine[] {
  const real = pieces.filter((p) => p.text.trim()).slice(0, MAX_PIECES_PER_PAGE);
  if (real.length === 0) return [];
  const fullGutter = findGutter(real, pageWidth);
  if (fullGutter !== null) return readBand(real, page, pageWidth);

  // Try recursive XY-Cut on the whole page first so a vertical section gap inside one column
  // doesn't prematurely slice multi-column bodies before spanning headers are isolated.
  const blocks = segmentLayoutBlocks(real, pageWidth);
  if (blocks.length > 1) {
    return blocks.flatMap((block) => readBand(block, page, pageWidth));
  }

  const bands = bandsOf(real);
  if (bands.length === 1) return readBand(real, page, pageWidth);
  // If no individual band is multi-column, preserve original single-column row order.
  const hasColumnBand = bands.some((b) => findGutter(b, pageWidth) !== null);
  if (!hasColumnBand) return readBand(real, page, pageWidth);
  return bands.flatMap((b) => readBand(b, page, pageWidth));
}
