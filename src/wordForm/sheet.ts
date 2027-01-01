// An application form made in Excel. Its sheets are laid out as the tables of a Word file, so that one set of rules reads
// both, and what those rules write is carried back to the cells. A form in Excel is drawn with borders: what stands inside
// them is a table, and what stands outside is a line of text.
import { W, kids, paragraphText } from './paragraph';
import { makePart, textOf, type ZipPart } from './zip';

const S = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const WORKBOOK = 'xl/workbook.xml';
/** More than any form has. */
const MAX_ROWS = 400;
const MAX_COLS = 60;
/** In letters, and in points. */
const MIN_WIDTH = 0.8;
const MIN_HEIGHT = 5;

export const isSheetFile = (parts: readonly ZipPart[]): boolean => parts.some((p) => p.name === WORKBOOK);

interface Unit {
  /** The cell of the table, or the line, that stands for a cell of the sheet. */
  el: Element;
  path: string;
  ref: string;
  text: string;
}
export interface SheetForm {
  /** The sheets as a Word document. */
  doc: Document;
  units: Unit[];
  /** What a cell lets you choose from, by the element that stands for it. */
  choices: Map<Element, string[]>;
}

const parse = (text: string): Document => new DOMParser().parseFromString(text, 'application/xml');
const all = (root: Document | Element, name: string): Element[] => [...root.getElementsByTagNameNS(S, name)];
const child = (el: Element | undefined, name: string): Element | undefined => el && [...el.children].find((c) => c.localName === name);
const isTrue = (v: string | null): boolean => v === '1' || v === 'true';
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');

/** B12 as [12, 2]. */
function place(ref: string): [number, number] {
  const m = /^\$?([A-Z]{1,3})\$?(\d{1,7})$/.exec(ref);
  if (!m) return [0, 0];
  return [Number(m[2]), [...m[1]!].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0)];
}
function nameOf(row: number, col: number): string {
  let letters = '';
  for (let n = col; n > 0; n = Math.floor((n - 1) / 26)) letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
  return `${letters}${row}`;
}
function rangeOf(ref: string): { r1: number; c1: number; r2: number; c2: number } | null {
  const [a, b = a] = ref.split(':');
  const [r1, c1] = place(a!);
  const [r2, c2] = place(b!);
  return r1 && r2 && r2 >= r1 && c2 >= c1 ? { r1, c1, r2, c2 } : null;
}

/** The pale ones and the plain ones of Excel's numbered colours. The rest are dark enough to read. */
const NUMBERED: Record<number, string> = { 0: '000000', 1: 'FFFFFF', 2: 'FF0000', 3: '00FF00', 4: '0000FF', 5: 'FFFF00', 6: 'FF00FF', 7: '00FFFF', 8: '000000', 9: 'FFFFFF', 13: 'FFFF00', 15: '00FFFF', 22: 'C0C0C0', 26: 'FFFFCC', 27: 'CCFFFF', 34: 'FFFF00', 41: 'CCFFFF', 42: 'CCFFCC', 43: 'FFFF99', 64: '000000', 65: 'FFFFFF' };

/** A colour lighter (up to 1) or darker (down to -1). */
const tinted = (hex: string, tint: number): string =>
  [0, 2, 4].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16);
    return Math.round(Math.min(255, Math.max(0, tint < 0 ? c * (1 + tint) : c + (255 - c) * tint))).toString(16).padStart(2, '0');
  }).join('').toUpperCase();

/** The colours of a file's theme in the order cells name them: the paper first, then the ink. */
function themeOf(doc: Document | null): string[] {
  const scheme = doc?.getElementsByTagNameNS('*', 'clrScheme')[0];
  const of = (name: string, otherwise: string): string => {
    const c = child(child(scheme, name), 'srgbClr')?.getAttribute('val') ?? child(child(scheme, name), 'sysClr')?.getAttribute('lastClr');
    return c && /^[0-9a-f]{6}$/i.test(c) ? c : otherwise;
  };
  return [of('lt1', 'FFFFFF'), of('dk1', '000000'), of('lt2', 'EEECE1'), of('dk2', '1F497D'), ...[1, 2, 3, 4, 5, 6].map((n) => of(`accent${n}`, '4F81BD')), of('hlink', '0000FF'), of('folHlink', '800080')];
}

/** Whether a number format shows words at all: its fourth part is for them. */
const showsWords = (code: string): boolean => {
  // Without what is quoted or escaped: only @ stands for the words themselves.
  const parts = code.replace(/"[^"]*"|[\\_*]./g, '').split(';');
  const own = parts[3] ?? parts.find((p) => p.includes('@'));
  return own === undefined || (own.includes('@') && !/\[(?:white|color)/i.test(own));
};

interface Look { bordered: boolean; run: string; shade: string; unseen: boolean }

/** How the cells of each style look, as far as it matters: drawn in a box, and whether the writing can be seen. */
function looksOf(styles: Document | null, theme: readonly string[]): (s: string | null) => Look {
  const plain: Look = { bordered: false, run: '', shade: '', unseen: false };
  if (!styles) return () => plain;
  const list = (name: string, item: string): Element[] => kidsOf(all(styles, name)[0], item);
  const borders = list('borders', 'border').map((b) => [...b.children].some((side) => /^(?:left|right|top|bottom|start|end)$/.test(side.localName) && !!side.getAttribute('style') && side.getAttribute('style') !== 'none'));
  const own = kidsOf(all(styles, 'indexedColors')[0], 'rgbColor').map((c) => c.getAttribute('rgb')?.slice(-6));
  const colour = (el: Element | undefined): string | null => {
    const number = el?.getAttribute('indexed');
    const from = el?.getAttribute('rgb')?.slice(-6) ?? theme[Number(el?.getAttribute('theme') ?? -1)] ?? (number ? (own[Number(number)] ?? NUMBERED[Number(number)]) : undefined);
    return from && /^[0-9a-f]{6}$/i.test(from) ? tinted(from, Number(el!.getAttribute('tint') ?? 0) || 0) : null;
  };
  const fonts = list('fonts', 'font').map((f) => {
    const ink = colour(child(f, 'color'));
    const size = Number(child(f, 'sz')?.getAttribute('val') ?? 11);
    return `${ink ? `<w:color w:val="${ink}"/>` : ''}<w:sz w:val="${Math.round(size * 2)}"/>`;
  });
  const fills = list('fills', 'fill').map((f) => {
    const pattern = child(f, 'patternFill');
    if (!pattern) return f.children.length > 0 ? '?' : '';
    if ((pattern.getAttribute('patternType') ?? 'none') === 'none') return '';
    const front = child(pattern, 'fgColor');
    return front ? (colour(front) ?? '?') : '?';
  });
  const blank = new Set(list('numFmts', 'numFmt').filter((n) => !showsWords(n.getAttribute('formatCode') ?? '')).map((n) => n.getAttribute('numFmtId')));
  const looks = list('cellXfs', 'xf').map((x): Look => {
    const fill = fills[Number(x.getAttribute('fillId'))] ?? '';
    return {
      bordered: borders[Number(x.getAttribute('borderId'))] ?? false,
      // A shade that is not known here counts as one that shows the writing.
      run: `${fonts[Number(x.getAttribute('fontId'))] ?? ''}${fill === '?' ? '<w:highlight w:val="yellow"/>' : ''}`,
      shade: /^[0-9a-f]{6}$/i.test(fill) ? `<w:shd w:val="clear" w:fill="${fill}"/>` : '',
      unseen: blank.has(x.getAttribute('numFmtId')),
    };
  });
  return (s) => looks[Number(s ?? 0)] ?? plain;
}
const kidsOf = (el: Element | undefined, name: string): Element[] => (el ? [...el.children].filter((c) => c.localName === name) : []);

/** The words of a string, without the reading aids written above them. */
const words = (si: Element): string => all(si, 't').filter((t) => t.parentElement?.localName !== 'rPh').map((t) => t.textContent ?? '').join('');

interface Cell { text: string; look: Look; formula: boolean }
interface Sheet { path: string; name: string; doc: Document; cells: Map<string, Cell>; hiddenRows: Set<number>; hiddenCols: Set<number>; lastRow: number }

function readSheet(path: string, name: string, doc: Document, shared: readonly string[], look: (s: string | null) => Look): Sheet {
  const cells = new Map<string, Cell>();
  const hiddenRows = new Set<number>();
  const hiddenCols = new Set<number>();
  for (const col of all(doc, 'col')) {
    if (!isTrue(col.getAttribute('hidden')) && Number(col.getAttribute('width') ?? 9) >= MIN_WIDTH) continue;
    for (let c = Number(col.getAttribute('min')); c <= Math.min(MAX_COLS, Number(col.getAttribute('max'))); c += 1) hiddenCols.add(c);
  }
  // Too thin or too flat to read counts as hidden.
  const usual = all(doc, 'sheetFormatPr')[0];
  if (Number(usual?.getAttribute('defaultColWidth') ?? 9) < MIN_WIDTH) for (let c = 1; c <= MAX_COLS; c += 1) if (!all(doc, 'col').some((x) => Number(x.getAttribute('min')) <= c && Number(x.getAttribute('max')) >= c)) hiddenCols.add(c);
  const height = usual?.getAttribute('defaultRowHeight') ?? '15';
  let lastRow = 0;
  for (const row of all(doc, 'row')) {
    const r = Number(row.getAttribute('r'));
    if (!(r >= 1 && r <= MAX_ROWS)) continue;
    if (isTrue(row.getAttribute('hidden')) || Number(row.getAttribute('ht') ?? height) < MIN_HEIGHT) hiddenRows.add(r);
    for (const c of kidsOf(row, 'c')) {
      const ref = c.getAttribute('r') ?? '';
      const [, col] = place(ref);
      if (col < 1 || col > MAX_COLS) continue;
      const type = c.getAttribute('t');
      const value = child(c, 'v')?.textContent ?? '';
      const text = type === 's' ? (shared[Number(value)] ?? '') : type === 'inlineStr' ? words(c) : value;
      cells.set(ref, { text: text.replace(/\r\n?/g, '\n'), look: look(c.getAttribute('s')), formula: !!child(c, 'f') });
      lastRow = Math.max(lastRow, r);
    }
  }
  return { path, name, doc, cells, hiddenRows, hiddenCols, lastRow };
}

/** The lists some cells let you choose from: written in the rule, or in cells it points at. */
function listsOf(sheet: Sheet, sheets: readonly Sheet[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const rule of all(sheet.doc, 'dataValidation')) {
    if (rule.getAttribute('type') !== 'list') continue;
    const said = child(rule, 'formula1')?.textContent?.trim() ?? '';
    let options: string[] = [];
    if (/^".*"$/s.test(said)) options = said.slice(1, -1).split(/[,，]/);
    else {
      const [, name, ref] = /^(?:'?([^'!]+)'?!)?([$A-Z0-9:]+)$/.exec(said) ?? [];
      const from = name ? sheets.find((s) => s.name === name) : sheet;
      const at = ref ? rangeOf(ref) : null;
      if (from && at && (at.r2 - at.r1 + 1) * (at.c2 - at.c1 + 1) <= 300) for (let r = at.r1; r <= at.r2; r += 1) for (let c = at.c1; c <= at.c2; c += 1) options.push(from.cells.get(nameOf(r, c))?.text ?? '');
    }
    options = [...new Set(options.map((o) => o.trim()).filter(Boolean))];
    if (options.length === 0) continue;
    for (const ref of (rule.getAttribute('sqref') ?? '').split(/\s+/)) {
      const at = rangeOf(ref);
      if (at) for (let r = at.r1; r <= Math.min(at.r2, MAX_ROWS); r += 1) for (let c = at.c1; c <= Math.min(at.c2, MAX_COLS); c += 1) out.set(nameOf(r, c), options);
    }
  }
  return out;
}

/** One sheet as paragraphs and tables. `said` takes the cell each table cell or line stands for, in the order of the markup. */
function markup(sheet: Sheet, said: (ref: string | null, text: string) => void): string {
  const merged = new Map<string, { r1: number; c1: number; r2: number; c2: number }>();
  for (const m of all(sheet.doc, 'mergeCell')) {
    const at = rangeOf(m.getAttribute('ref') ?? '');
    if (at) for (let r = at.r1; r <= Math.min(at.r2, MAX_ROWS); r += 1) for (let c = at.c1; c <= Math.min(at.c2, MAX_COLS); c += 1) merged.set(nameOf(r, c), at);
  }
  const cell = (r: number, c: number): Cell | undefined => sheet.cells.get(nameOf(r, c));
  const drawn = [...sheet.cells.values()].some((x) => x.look.bordered);
  const inTable = (r: number, c: number): boolean => {
    const x = cell(r, c);
    // Without a single border in the sheet, the cells that were given anything are the form.
    return drawn ? (x?.look.bordered ?? false) : x !== undefined || merged.has(nameOf(r, c));
  };
  const paragraphs = (x: Cell | undefined): string => {
    // A cell that works something out, or holds what it does not show, is taken.
    const text = !x ? '' : x.look.unseen || (x.formula && !x.text) ? '=' : x.text;
    return (text === '' ? [''] : text.split('\n')).map((line) => `<w:p>${line ? `<w:r><w:rPr>${x?.look.run ?? ''}</w:rPr><w:t xml:space="preserve">${esc(line)}</w:t></w:r>` : ''}</w:p>`).join('');
  };
  const cols = Array.from({ length: MAX_COLS }, (_, i) => i + 1).filter((c) => !sheet.hiddenCols.has(c));
  const rows = Array.from({ length: sheet.lastRow }, (_, i) => i + 1).filter((r) => !sheet.hiddenRows.has(r));
  let out = '';
  for (let i = 0; i < rows.length; ) {
    if (!cols.some((c) => inTable(rows[i]!, c))) {
      for (const c of cols) {
        const x = cell(rows[i]!, c);
        if (!x?.text.trim() || x.look.unseen) continue;
        // What lies under a joined cell does not show.
        const at = merged.get(nameOf(rows[i]!, c));
        if (at && (at.r1 !== rows[i] || at.c1 !== c)) continue;
        for (const p of paragraphs({ ...x, text: x.text.replace(/\n/g, ' ') }).split(/(?<=<\/w:p>)/)) {
          out += p;
          said(x.formula ? null : nameOf(rows[i]!, c), x.text.replace(/\n/g, ' '));
        }
      }
      i += 1;
      continue;
    }
    let end = i;
    while (end < rows.length && cols.some((c) => inTable(rows[end]!, c))) end += 1;
    const block = rows.slice(i, end);
    const used = cols.filter((c) => block.some((r) => inTable(r, c)));
    const across = cols.filter((c) => c >= used[0]! && c <= used.at(-1)!);
    out += '<w:tbl><w:tblPr/>';
    for (const r of block) {
      out += '<w:tr>';
      for (let k = 0; k < across.length; ) {
        const c = across[k]!;
        const at = merged.get(nameOf(r, c));
        const span = at ? across.filter((n) => n >= c && n <= at.c2).length : 1;
        // The first line of a joined cell that shows, and what it says is kept in its first cell.
        const first = !at || block.find((n) => n >= at.r1) === r;
        const tall = at !== undefined && at.r2 > at.r1;
        const x = at ? cell(at.r1, at.c1) : cell(r, c);
        out += `<w:tc><w:tcPr>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}${tall ? (first ? '<w:vMerge w:val="restart"/>' : '<w:vMerge/>') : ''}${x?.look.shade ?? ''}</w:tcPr>${first ? paragraphs(x) : '<w:p/>'}</w:tc>`;
        said(first && !x?.formula && !x?.look.unseen ? nameOf(at?.r1 ?? r, at?.c1 ?? c) : null, first ? (x?.text ?? '') : '');
        k += span;
      }
      out += '</w:tr>';
    }
    out += '</w:tbl>';
    i = end;
  }
  return out;
}

export async function readSheets(parts: readonly ZipPart[]): Promise<SheetForm> {
  const load = async (name: string): Promise<Document | null> => {
    const part = parts.find((p) => p.name === name);
    return part ? parse(await textOf(part)) : null;
  };
  const book = (await load(WORKBOOK))!;
  const rels = await load('xl/_rels/workbook.xml.rels');
  const links = rels ? [...rels.documentElement.children] : [];
  const pathOf = (r: Element | undefined): string => {
    const at = new URL(r?.getAttribute('Target') || 'none', 'http://file/xl/').pathname.slice(1).toLowerCase();
    return parts.find((p) => p.name.toLowerCase() === at)?.name ?? '';
  };
  const kindOf = (type: string): Element | undefined => links.find((r) => r.getAttribute('Type')?.endsWith(`/${type}`));
  const strings = await load(pathOf(kindOf('sharedStrings')));
  const shared = strings ? all(strings, 'si').map(words) : [];
  const look = looksOf(await load(pathOf(kindOf('styles'))), themeOf(await load(pathOf(kindOf('theme')))));
  const sheets: (Sheet & { shown: boolean })[] = [];
  for (const s of all(book, 'sheet').slice(0, 20)) {
    const id = s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') ?? s.getAttribute('r:id');
    const path = pathOf(links.find((r) => r.getAttribute('Id') === id));
    const doc = await load(path);
    if (doc) sheets.push({ ...readSheet(path, s.getAttribute('name') ?? '', doc, shared, look), shown: !/hidden/i.test(s.getAttribute('state') ?? '') });
  }
  const refs: { path: string; ref: string | null; text: string; options?: string[] | undefined }[] = [];
  let body = '';
  for (const sheet of sheets.filter((s) => s.shown)) {
    const lists = listsOf(sheet, sheets);
    // What one sheet is about is not what the next one is about.
    if (body) {
      body += `<w:p><w:r><w:t>${esc(sheet.name)}</w:t></w:r></w:p>`;
      refs.push({ path: sheet.path, ref: null, text: sheet.name });
    }
    body += markup(sheet, (ref, text) => refs.push({ path: sheet.path, ref, text, options: ref ? lists.get(ref) : undefined }));
  }
  const doc = parse(`<w:document xmlns:w="${W}"><w:body>${body}</w:body></w:document>`);
  const top = [...doc.documentElement.firstElementChild!.children].flatMap((el) => (el.localName === 'tbl' ? kids(el, 'tr').flatMap((tr) => kids(tr, 'tc')) : [el]));
  const units: Unit[] = [];
  const choices = new Map<Element, string[]>();
  top.forEach((el, i) => {
    const from = refs[i]!;
    if (from.ref) units.push({ el, path: from.path, ref: from.ref, text: from.text });
    if (from.options) choices.set(el, from.options);
  });
  return { doc, units, choices };
}

const textIn = (el: Element): string => (el.localName === 'p' ? [el] : kids(el, 'p')).map(paragraphText).join('\n');

/** What every cell says before anything is written. Taken with the same eyes as after, so that only what was written differs. */
export const wordsBefore = (form: SheetForm): string[] => form.units.map((u) => textIn(u.el));

/** The sheets again, with the cells whose words have changed. */
export async function writeSheets(parts: readonly ZipPart[], form: SheetForm, before: readonly string[]): Promise<ZipPart[]> {
  const changed = new Map<string, Map<string, string>>();
  form.units.forEach((u, i) => {
    const now = textIn(u.el);
    if (now === before[i]) return;
    if (!changed.has(u.path)) changed.set(u.path, new Map());
    changed.get(u.path)!.set(u.ref, now);
  });
  const out: ZipPart[] = [];
  for (const [path, cells] of changed) {
    const doc = parse(await textOf(parts.find((p) => p.name === path)!));
    const data = all(doc, 'sheetData')[0]!;
    for (const [ref, text] of cells) {
      const [r, col] = place(ref);
      let row = kidsOf(data, 'row').find((x) => x.getAttribute('r') === String(r));
      if (!row) {
        row = doc.createElementNS(S, 'row');
        row.setAttribute('r', String(r));
        data.insertBefore(row, kidsOf(data, 'row').find((x) => Number(x.getAttribute('r')) > r) ?? null);
      }
      let c = kidsOf(row, 'c').find((x) => x.getAttribute('r') === ref);
      if (!c) {
        c = doc.createElementNS(S, 'c');
        c.setAttribute('r', ref);
        row.insertBefore(c, kidsOf(row, 'c').find((x) => place(x.getAttribute('r') ?? '')[1] > col) ?? null);
      }
      // As text, so that a phone number or an ID number stays as it is written.
      c.setAttribute('t', 'inlineStr');
      const is = doc.createElementNS(S, 'is');
      const t = doc.createElementNS(S, 't');
      t.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve');
      t.textContent = text;
      is.append(t);
      c.replaceChildren(is);
    }
    const body = new XMLSerializer().serializeToString(doc).replace(/^\s*<\?xml[^>]*\?>/, '');
    out.push(await makePart(path, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${body}`));
  }
  return out;
}
