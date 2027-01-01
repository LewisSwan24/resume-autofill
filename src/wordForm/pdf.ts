// A PDF with boxes to type in, as employers abroad send them. pdf.js says where the boxes are and what is printed around
// them; the words beside a box, over it, or said for it to a screen reader become its label. The answers go back in
// through pdf.js as well, which saves the same file with its boxes filled. Nothing in the file gets to run.
import { itemsOfPage, type PdfTextItem, type PdfTextPage } from '../import/extract/pdf';
import { FOR_THE_OFFICE, ONE_OF_SEVERAL, SIGNATURE, labelOf, listOf, repeated, type FormBlock, type FormBox, type WordForm } from './read';

export interface PdfWidget {
  id: string;
  subtype?: string;
  fieldName?: string;
  fieldType?: string | null;
  fieldValue?: unknown;
  alternativeText?: string;
  rect: number[];
  annotationFlags?: number;
  hidden?: boolean;
  readOnly?: boolean;
  password?: boolean;
  multiLine?: boolean;
  multiSelect?: boolean;
  maxLen?: number;
  checkBox?: boolean;
  radioButton?: boolean;
  exportValue?: string;
  buttonValue?: string | null;
  options?: { exportValue: string; displayValue: string }[];
}
interface PdfFormPage extends PdfTextPage {
  view: number[];
  rotate?: number;
  getAnnotations(): Promise<PdfWidget[]>;
  getOperatorList(): Promise<{ fnArray: ArrayLike<number>; argsArray: ArrayLike<unknown> }>;
}
export interface PdfFormDoc {
  numPages: number;
  getPage(n: number): Promise<PdfFormPage>;
  annotationStorage: { setValue(id: string, value: object): void };
  saveDocument(): Promise<Uint8Array>;
}
/** Opens a file for as long as `use` runs. The settings page and the phone app load pdf.js differently. */
export type WithPdf = <T>(data: Uint8Array, use: (doc: PdfFormDoc) => Promise<T>) => Promise<T>;

/** `pdfjs.getDocument`, wherever it was loaded from. */
export type PdfFormLoader = (params: Record<string, unknown>) => { promise: Promise<PdfFormDoc>; destroy?(): Promise<void> };
/** A form takes a second or two. Whatever a file is doing by now, it is not being read. */
const MAX_MS = 30_000;

export async function usePdf<T>(load: PdfFormLoader, data: Uint8Array, use: (doc: PdfFormDoc) => Promise<T>, cMapUrl?: string): Promise<T> {
  // pdf.js takes the bytes for itself, and they are needed again to save.
  const task = load({ data: data.slice(), isEvalSupported: false, disableFontFace: true, useSystemFonts: false, disableAutoFetch: true, disableStream: true, cMapPacked: true, ...(cMapUrl ? { cMapUrl } : {}) });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const outOfTime = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('out of time')), MAX_MS);
    });
    return await Promise.race([task.promise.then(use), outOfTime]);
  } finally {
    clearTimeout(timer);
    void task.destroy?.()?.catch(() => undefined);
  }
}

const MAX_PAGES = 30;
// For the whole file: every box is held against every word on its page, and the page waits meanwhile.
const MAX_WIDGETS = 1000;
const MAX_WORDS = 8000;
/** A label runs to a sentence at most, and one piece of text to a paragraph. */
const MAX_LABEL = 160;
const MAX_PIECE = 1000;
const MAX_PERSONS = 40;

/** Words that stand together on a line. */
interface Said {
  text: string;
  x: number;
  end: number;
  y: number;
  size: number;
  font: string;
}
interface Widget extends PdfWidget {
  x: number;
  end: number;
  low: number;
  top: number;
}

/** ______ and ....... are room to write, and part what stands on either side. */
const ROOM = /[_＿]{2,}|[.…·]{4,}/;

function saidOn(items: readonly PdfTextItem[]): Said[] {
  const pieces: Said[] = [];
  for (const { str, transform: t, width = 0, fontName = '' } of items) {
    if (!str?.trim() || !t || str.length > MAX_PIECE) continue;
    const size = Math.hypot(t[2] ?? 0, t[3] ?? 0) || 10;
    const each = width / str.length;
    let at = 0;
    for (const part of str.split(new RegExp(`(${ROOM.source})`))) {
      if (part.trim() && !ROOM.test(part)) {
        const lead = part.length - part.trimStart().length;
        pieces.push({ text: part.trim(), x: t[4]! + (at + lead) * each, end: t[4]! + (at + part.trimEnd().length) * each, y: t[5]!, size, font: fontName });
      }
      at += part.length;
    }
  }
  pieces.sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: Said[][] = [];
  for (const p of pieces) {
    const line = lines.at(-1);
    if (line && Math.abs(line[0]!.y - p.y) < 2.5) line.push(p);
    else lines.push([p]);
  }
  return lines.flatMap((line) => {
    const out: Said[] = [];
    for (const p of line.sort((a, b) => a.x - b.x)) {
      const last = out.at(-1);
      const gap = last ? p.x - last.end : Infinity;
      if (last && gap < Math.max(last.size, p.size) * 0.9) {
        last.text += `${gap > last.size * 0.12 ? ' ' : ''}${p.text}`;
        last.end = Math.max(last.end, p.end);
      } else out.push({ ...p });
    }
    return out;
  });
}

/** Text1, undefined_3, Check Box 12: a name nobody chose. */
const NO_NAME = /^(?:text|text ?(?:field|box)|field|undefined|fill|untitled|check ?box|radio(?: ?button)?|button|group|combo ?box|list ?box|dropdown|date ?field|topmostsubform.*|form|page|box|numeric ?field)?[\s_.#-]*\d*(?:[\s_.-]\d+)*$/i;
const ORDER = /^(?:please |kindly )?(?:enter|type(?: in)?|provide|select|choose|insert|input|fill in|write)\s+(?:in )?(?:your |the |an? |applicant'?s? )?(?=\w)/i;

/** Employer 2, "Position row 3". */
const NUMBERED = /^(.*?\p{L}.*?)[\s_#-]*(?:\brow\b\s*)?\(?(\d{1,2})\)?$/iu;

/** "Last" under a box is a last name, "Street" an address. */
const ofPerson = (text: string): string => {
  const said = labelOf(text).replace(/^[(（]|[)）]$/g, '');
  return /^(?:last|first|middle|given|family)$/i.test(said) ? `${said} name` : /^street$/i.test(said) ? `${said} address` : said;
};

/** What the file itself calls a box: the words for a screen reader, or a field name that says something. */
const toldBy = (text: string | undefined): string => {
  const said = labelOf((text ?? '').replace(ORDER, ''));
  return NO_NAME.test(said) || !/\p{L}{2}/u.test(said) ? '' : said;
};
const nameOf = (field: string | undefined): string =>
  toldBy((field ?? '').split('.').at(-1)!.replace(/\[\d+\]/g, '').replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2'));

const isText = (w: Widget): boolean => (w.fieldType === 'Tx' || w.fieldType === 'Ch') && !w.password;
const overlaps = (s: Said, w: Widget): boolean => s.end > w.x - 6 && s.x < w.end + 2;
const sameRow = (a: Widget, b: Widget): boolean => Math.min(a.top, b.top) - Math.max(a.low, b.low) > Math.min(a.top - a.low, b.top - b.low) * 0.5;

function readPage(words: Said[], widgets: Widget[], make: (label: string, place: FormBox['place'], more?: Partial<FormBox>) => FormBox): FormBlock[] {
  const used = new Set<Said>();
  const between = (from: number, to: number, w: Widget): boolean => widgets.some((o) => o !== w && sameRow(o, w) && o.x >= from - 3 && o.end <= to + 3);
  const besides = (w: Widget): Said[] => words.filter((s) => s.y > w.low - 4 && s.y < w.top + 1);
  const leftOf = (w: Widget): Said | undefined =>
    besides(w).filter((s) => s.end <= w.x + 4 && w.x - s.end < 260 && !between(s.end, w.x, w)).sort((a, b) => b.end - a.end)[0];
  const rightOf = (w: Widget): Said | undefined => besides(w).filter((s) => s.x >= w.end - 2 && s.x - w.end < 16).sort((a, b) => a.x - b.x)[0];
  const across = (s: Said, w: Widget): boolean => s.end > w.x && s.x < w.end;
  /** Room between words and the box over them, and the one under them. Words belong to the nearer. */
  const gapUp = (s: Said): number => (/[?？:：]$/.test(s.text) ? Infinity : Math.min(...widgets.filter((o) => across(s, o) && s.x > o.x - 4 && o.low >= s.y).map((o) => o.low - s.y - s.size * 0.7)));
  const gapDown = (s: Said): number => Math.min(...widgets.filter((o) => across(s, o) && o.top <= s.y + 3).map((o) => s.y - o.top));
  /** Phone, in front of a box on its own line, is about that one. */
  const inFront = (s: Said): boolean => widgets.some((o) => s.y > o.low - 4 && s.y < o.top + 1 && o.x >= s.end - 4 && o.x - s.end < 60);
  const overIt = (w: Widget): Said | undefined =>
    words
      .filter((s) => overlaps(s, w) && s.y >= w.top - 3 && s.y < w.top + (w.multiLine ? 30 : 18) && !inFront(s) && gapDown(s) <= gapUp(s))
      .sort((a, b) => a.y - b.y || a.x - b.x)[0];
  const insideOf = (w: Widget): Said | undefined => words.filter((s) => s.x >= w.x - 2 && s.end <= w.end + 2 && s.y > w.low && s.y < w.top - 1).sort((a, b) => b.y - a.y)[0];
  const under = (w: Widget): Said | undefined =>
    words.filter((s) => overlaps(s, w) && s.y < w.low && s.y > w.low - 13 && !inFront(s) && gapUp(s) < gapDown(s)).sort((a, b) => b.y - a.y || a.x - b.x)[0];
  /** Last, First and Middle under the boxes of one line: each says more than the "Name" in front of them all. */
  const captioned = new Map<Widget, Said>();
  for (const w of widgets) {
    const s = isText(w) ? under(w) : undefined;
    if (s && s.text.length < 40) captioned.set(w, s);
  }
  for (const w of [...captioned.keys()]) if (![...captioned.keys()].some((o) => o !== w && sameRow(o, w))) captioned.delete(w);
  /** What is printed for a box, words of its own answers aside. */
  const printed = (w: Widget, not: ReadonlySet<Said> = new Set()): Said | undefined => {
    const allowed = (s: Said | undefined): Said | undefined => (s && !not.has(s) ? s : undefined);
    const caption = captioned.get(w);
    if (caption) return caption;
    const left = allowed(leftOf(w));
    if (left && w.x - left.end < 60) return left;
    return allowed(insideOf(w)) ?? allowed(overIt(w)) ?? left ?? allowed(under(w));
  };

  /** "Given" over "names" in a narrow cell is one label. */
  const whole = (s: Said, w: Widget): string => {
    const lines = [s];
    const joins = (t: Said, to: Said): boolean =>
      !lines.includes(t) && t.font === to.font && Math.abs(t.size - to.size) < 0.5 && Math.abs(t.y - to.y) < to.size * 1.45 && Math.abs(t.y - to.y) > 3 && (Math.abs(t.x - to.x) < 3 || Math.abs(t.x + t.end - to.x - to.end) < 4) &&
      t.text.length < 40 && !/[:：?？.]$/.test((t.y > to.y ? t : to).text) && !widgets.some((o) => o !== w && !sameRow(o, w) && t.y > o.low - 3 && t.y < o.top + 2);
    for (let more = true; more && lines.length < 4; ) {
      const next = words.find((t) => Math.abs(t.y - s.y) < s.size * 5 && lines.some((to) => joins(t, to)));
      if (next) lines.push(next);
      more = !!next;
    }
    lines.forEach((t) => used.add(t));
    return lines.sort((a, b) => b.y - a.y).map((t) => t.text).join(' ');
  };

  const groups: { at: Widget; block: FormBlock | null }[] = [];
  const labels = new Map<Widget, string>();
  const done = new Set<Widget>();
  const signed: Widget[] = widgets.filter((w) => w.fieldType === 'Sig');

  // Boxes to tick: those of one name, or those side by side with a word each.
  const isTick = (w: Widget): boolean => !!w.checkBox || !!w.radioButton;
  for (const w of widgets) {
    if (!isTick(w) || done.has(w)) continue;
    const named = widgets.filter((o) => isTick(o) && o.fieldName === w.fieldName);
    let group = named;
    if (named.length < 2) {
      group = widgets.filter((o) => isTick(o) && !done.has(o) && sameRow(o, w)).sort((a, b) => a.x - b.x);
    }
    group.forEach((o) => done.add(o));
    // One alone is a promise or a consent: for the applicant.
    if (group.length < 2) continue;
    const first = group[0]!;
    const after = group.filter((o) => rightOf(o)).length >= group.length - (leftOf(first) ? 0 : 1) && !!rightOf(first);
    const own = new Set<Said>();
    let question = '';
    const options = group.map((o, i) => {
      const s = after ? rightOf(o) : leftOf(o);
      if (!s) return toldBy(o.buttonValue ?? o.exportValue ?? '') || '';
      own.add(s);
      // "Are you a citizen? Yes" run together in front of the first box.
      const both = !after && i === 0 ? /^(.*[?？:：])\s*(\S.{0,24})$/.exec(s.text) : null;
      if (both) question = both[1]!;
      return labelOf(both ? both[2]! : s.text);
    });
    const beside = after ? printed(first, own) : words.filter((s) => !own.has(s) && s.y > first.low - 4 && s.y < first.top + 1 && [...own].some((o) => s.end <= o.x)).sort((a, b) => b.end - a.end)[0];
    const s = question ? undefined : (beside ?? printed(first, own));
    const label = toldBy(w.radioButton ? w.alternativeText : '') || labelOf(question || (s?.text ?? '')) || nameOf(w.radioButton ? w.fieldName : '');
    own.forEach((o) => used.add(o));
    if (s) used.add(s);
    if (!label || label.length > MAX_LABEL || options.some((o) => !o || o.length > 80) || new Set(options).size < options.length) continue;
    if (group.some((o) => o.fieldValue && o.fieldValue !== 'Off')) continue;
    groups.push({ at: first, block: { kind: 'box', box: make(label, { kind: 'field', ids: [], ticks: group.map((o) => o.id) }, { options }) } });
  }

  const all = widgets.filter(isText);
  /** What somebody has already filled in stays. */
  const isFull = (w: Widget): boolean => w.fieldType === 'Tx' && typeof w.fieldValue === 'string' && w.fieldValue.trim() !== '';

  // Referee 1 and Referee 2 side by side, with Name, Position and Phone down the left: a list on its side.
  const aside = new Set<Widget>();
  const lined = [...all].sort((a, b) => b.top - a.top).reduce<Widget[][]>((rows, w) => {
    const row = rows.at(-1);
    if (row && sameRow(row[0]!, w)) row.push(w);
    else rows.push([w]);
    return rows;
  }, []);
  const persons = words.filter((s) => s.text.length < 40 && ONE_OF_SEVERAL.test(labelOf(s.text))).slice(0, MAX_PERSONS);
  for (const head of persons) {
    const heads = persons.filter((s) => Math.abs(s.y - head.y) < 3).sort((a, b) => a.x - b.x);
    if (heads[0] !== head || heads.length < 2) continue;
    const lines: { label: string; cells: Widget[] }[] = [];
    for (const row of lined) {
      if (row[0]!.top > head.y + 2) continue;
      const cells = row.sort((a, b) => a.x - b.x);
      const said = leftOf(cells[0]!);
      if (cells.length !== heads.length || !said || said.end > heads[0]!.end || cells.some((w, i) => !overlaps(heads[i]!, w) || w.fieldType !== 'Tx' || isFull(w))) break;
      lines.push({ label: labelOf(whole(said, cells[0]!)), cells });
      used.add(said);
    }
    if (lines.length < 2) continue;
    heads.forEach((s) => used.add(s));
    lines.forEach((l) => l.cells.forEach((w) => aside.add(w)));
    groups.push({
      at: lines[0]!.cells[0]!,
      block: { kind: 'rows', heads: lines.map((l) => l.label), rows: heads.map((_, i) => lines.map((l) => make(l.label, { kind: 'field', ids: [l.cells[i]!.id] }, l.cells[i]!.maxLen ? { max: l.cells[i]!.maxLen } : {}))) },
    });
  }

  const asks = all.filter((w) => !aside.has(w));
  for (const w of asks) {
    const s = printed(w);
    // The second line of a table: what stands over the first one.
    const over = s ? undefined : asks.find((o) => labels.has(o) && Math.abs(o.x - w.x) < 5 && Math.abs(o.end - w.end) < 5 && o.low >= w.top - 4 && o.low - w.top < 14);
    const name = nameOf(w.fieldName);
    const label = toldBy(w.alternativeText) || (s ? (captioned.has(w) ? ofPerson(s.text) : labelOf(whole(s, w))) : '') || (name.length <= MAX_LABEL && NUMBERED.test(name) ? name : '') || (over && !over.multiLine ? labels.get(over)! : '') || name;
    if (s) used.add(s);
    const front = leftOf(w);
    if (front) used.add(front);
    if (label && label.length <= MAX_LABEL) labels.set(w, label);
    if (label && SIGNATURE.test(label)) signed.push(w);
  }
  // Employer 1, Employer 2: a list, and the numbers only say which line.
  const numbered = new Map<string, Set<string>>();
  for (const label of labels.values()) {
    const m = NUMBERED.exec(label);
    if (m) numbered.set(m[1]!, (numbered.get(m[1]!) ?? new Set()).add(m[2]!));
  }
  const seen = new Set<string>();
  for (const w of asks) {
    const raw = labels.get(w);
    if (!raw || SIGNATURE.test(raw) || FOR_THE_OFFICE.test(raw)) continue;
    // The day beside a signature is the day it is signed.
    if (/\bdate\b|日期/i.test(raw) && !/birth|start|available|出生|入职/i.test(raw) && signed.some((o) => o !== w && Math.abs(o.low - w.low) < 24)) continue;
    if (isFull(w)) continue;
    if (w.fieldName && seen.has(w.fieldName)) continue;
    if (w.fieldName) seen.add(w.fieldName);
    const m = NUMBERED.exec(raw);
    const label = m && (numbered.get(m[1]!)?.size ?? 0) > 1 ? labelOf(m[1]!) : raw;
    const options = w.fieldType === 'Ch' ? (w.options ?? []).filter((o) => o.displayValue.trim() && !/^[-–—\s]*(?:please )?(?:select|choose)\b|^[-–—\s]+$/i.test(o.displayValue)) : undefined;
    if (options && (options.length === 0 || w.multiSelect)) continue;
    const ids = asks.filter((o) => o === w || (o.fieldName && o.fieldName === w.fieldName)).map((o) => o.id);
    groups.push({
      at: w,
      block: {
        kind: 'box',
        box: make(label, { kind: 'field', ids, ...(options ? { values: options.map((o) => o.exportValue) } : {}) }, {
          ...(options ? { options: options.map((o) => o.displayValue) } : {}), ...(w.multiLine ? { long: true } : {}), ...(w.maxLen ? { max: w.maxLen } : {}),
        }),
      },
    });
  }

  // Headings: short lines of their own, larger or in another type than most of the page.
  const count = new Map<string, number>();
  for (const s of words) count.set(`${s.font}/${Math.round(s.size)}`, (count.get(`${s.font}/${Math.round(s.size)}`) ?? 0) + s.text.length);
  const usual = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
  const [font, size] = [usual.slice(0, usual.lastIndexOf('/')), Number(usual.slice(usual.lastIndexOf('/') + 1))];
  const isHeading = (s: Said): boolean =>
    !used.has(s) && s.text.length >= 3 && s.text.length <= 70 && /\p{L}{2}/u.test(s.text) && !/[.。；;,，]$/.test(s.text) &&
    !words.some((o) => o !== s && Math.abs(o.y - s.y) < 3) && !widgets.some((w) => s.y > w.low && s.y < w.top) &&
    (s.size > size * 1.1 || (s.size >= size * 0.95 && (s.font !== font || !/\p{Ll}/u.test(s.text) || /^(?:section|part)\b|^[A-Z\d]{1,2}[.)]\s/i.test(s.text))));

  // Down the page row by row, from left to right in each.
  const order: { y: number; x: number; block: FormBlock }[] = words.filter(isHeading).map((s) => ({ y: s.y + s.size, x: -1, block: { kind: 'heading', text: labelOf(s.text) } }));
  const rows: Widget[][] = [];
  for (const g of [...groups].sort((a, b) => b.at.top - a.at.top)) {
    const row = rows.at(-1);
    if (row && sameRow(row[0]!, g.at)) row.push(g.at);
    else rows.push([g.at]);
  }
  for (const g of groups) if (g.block) order.push({ y: rows.find((r) => r.includes(g.at))![0]!.top, x: g.at.x, block: g.block });
  return order.sort((a, b) => b.y - a.y || a.x - b.x).map((o) => o.block);
}

/** Null when the file has no boxes of its own: a picture of a form, or one to print. */
export async function readPdfForm(doc: PdfFormDoc): Promise<WordForm | null> {
  const blocks: FormBlock[] = [];
  let made = 0;
  let count = 0;
  let room = MAX_WORDS;
  const make = (label: string, place: FormBox['place'], more: Partial<FormBox> = {}): FormBox => ({ id: `w${(made += 1)}`, label, place, ...more });
  for (let n = 1; n <= Math.min(doc.numPages, MAX_PAGES) && count < MAX_WIDGETS && room > 0; n += 1) {
    const page = await doc.getPage(n);
    const [left = 0, bottom = 0, right = 0, top = 0] = page.view;
    const widgets = (await page.getAnnotations())
      .slice(0, MAX_WIDGETS - count)
      .filter((a) => a.subtype === 'Widget' && a.fieldType && a.rect.length === 4)
      .map((a): Widget => ({ ...a, x: Math.min(a.rect[0]!, a.rect[2]!), end: Math.max(a.rect[0]!, a.rect[2]!), low: Math.min(a.rect[1]!, a.rect[3]!), top: Math.max(a.rect[1]!, a.rect[3]!) }))
      // One that cannot be seen or typed in asks nothing of anybody.
      .filter((w) => !w.hidden && !w.readOnly && ((w.annotationFlags ?? 0) & 0b100011) === 0 && w.end - w.x >= 5 && w.top - w.low >= 5 && w.x >= left - 2 && w.end <= right + 2 && w.low >= bottom - 2 && w.top <= top + 2);
    count += widgets.length;
    if (widgets.length === 0) continue;
    const items = await itemsOfPage(page, room);
    room -= items.length;
    for (const b of readPage(saidOn(items), widgets, make)) blocks.push(b);
  }
  if (count === 0) return null;

  let office = false;
  const asked = blocks.filter((b) => {
    if (b.kind === 'heading') office = FOR_THE_OFFICE.test(b.text);
    return !office;
  });
  const lists = repeated(asked.filter((b, i) => b.kind !== 'heading' || (asked[i + 1] !== undefined && asked[i + 1]!.kind !== 'heading')));
  const out = lists.flatMap((b, i): FormBlock[] => (b.kind === 'rows' && lists[i - 1]?.kind !== 'heading' ? [{ kind: 'heading', text: listOf(b.heads) }, b] : [b]));
  return { blocks: out, boxes: out.flatMap((b) => (b.kind === 'box' ? [b.box] : b.kind === 'rows' ? b.rows.flat().filter((c): c is FormBox => typeof c !== 'string') : [])) };
}

export async function writePdfForm(doc: PdfFormDoc, form: WordForm, values: ReadonlyMap<string, string>): Promise<Uint8Array> {
  for (const { id, place, options } of form.boxes) {
    const value = values.get(id)?.trim();
    if (!value || place.kind !== 'field') continue;
    if (place.ticks) {
      const at = options!.indexOf(value);
      if (at >= 0) place.ticks.forEach((tick, i) => i === at && doc.annotationStorage.setValue(tick, { value: true }));
      continue;
    }
    const at = place.values ? options!.indexOf(value) : -1;
    if (place.values && at < 0) continue;
    for (const field of place.ids) doc.annotationStorage.setValue(field, { value: place.values ? place.values[at]! : value });
  }
  return new Uint8Array(await doc.saveDocument());
}
