// A spreadsheet file (.xlsx) as rows of text, for a list of applications somebody kept in Excel, WPS or a web table. Dates
// come out as dates and a link under a cell is kept beside it. No formulas are run and no library is used.
import { textsIn } from '../import/unzip';

export interface Sheet {
  rows: string[][];
  /** The address under a cell, at the same place as the cell. */
  links: (string | undefined)[][];
}

const ROWS_MAX = 2000;
const COLUMNS_MAX = 60;
const DAY = 86_400_000;

const pad = (n: number): string => String(n).padStart(2, '0');
const all = (node: Document | Element, name: string): Element[] => [...node.getElementsByTagNameNS('*', name)];
const parse = (xml: string | undefined): Document | null => {
  if (!xml) return null;
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  return doc.getElementsByTagName('parsererror').length > 0 ? null : doc;
};

/** "AB12" as [row, column], both from 0. */
function placeOf(ref: string): [number, number] | null {
  const m = /^\$?([A-Z]{1,3})\$?(\d{1,7})/.exec(ref);
  if (!m) return null;
  const column = [...m[1]!].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
  return [Number(m[2]) - 1, column];
}

const isDateFormat = (id: number, code: string | undefined): boolean =>
  code !== undefined ? /[ymd]/i.test(code.replace(/"[^"]*"|\\.|\[[^\]]*\]/g, '')) : (id >= 14 && id <= 22) || (id >= 27 && id <= 36) || (id >= 50 && id <= 58);

/** Which styles show a number as a day. */
function dateStyles(styles: Document | null): boolean[] {
  if (!styles) return [];
  const codes = new Map(all(styles, 'numFmt').map((f) => [Number(f.getAttribute('numFmtId')), f.getAttribute('formatCode') ?? '']));
  const formats = all(styles, 'cellXfs')[0];
  return formats ? all(formats, 'xf').map((x) => isDateFormat(Number(x.getAttribute('numFmtId')), codes.get(Number(x.getAttribute('numFmtId'))))) : [];
}

/** Days since the end of 1899, with the time of day after the point. */
function dayOf(serial: number, from1904: boolean): string {
  const at = new Date(Date.UTC(1899, 11, 30) + Math.round((serial + (from1904 ? 1462 : 0)) * 1440) * 60_000);
  const day = `${at.getUTCFullYear()}-${pad(at.getUTCMonth() + 1)}-${pad(at.getUTCDate())}`;
  return at.getTime() % DAY === 0 ? day : `${day} ${pad(at.getUTCHours())}:${pad(at.getUTCMinutes())}`;
}

/** Every sheet that holds something, in the order they were made. Throws on a file that is no spreadsheet. */
export async function readXlsx(bytes: Uint8Array): Promise<Sheet[]> {
  const files = await textsIn(bytes, (name) => /^(?:sheet\d+\.xml(?:\.rels)?|sharedStrings\.xml|styles\.xml|workbook\.xml)$/i.test(name));
  const strings = all(parse(files.get('sharedStrings.xml')) ?? new Document(), 'si').map((si) =>
    // The reading aid over a character is no part of the word.
    all(si, 't').filter((x) => x.parentElement?.localName !== 'rPh').map((x) => x.textContent ?? '').join(''),
  );
  const dates = dateStyles(parse(files.get('styles.xml')));
  const from1904 = /date1904="(?:1|true)"/.test(files.get('workbook.xml') ?? '');
  const names = [...files.keys()].filter((n) => /^sheet\d+\.xml$/i.test(n)).sort((a, b) => Number(/\d+/.exec(a)![0]) - Number(/\d+/.exec(b)![0]));
  if (names.length === 0) throw new Error('no sheet');
  return names.flatMap((name): Sheet[] => {
    const doc = parse(files.get(name));
    if (!doc) return [];
    const targets = new Map(all(parse(files.get(`${name}.rels`)) ?? new Document(), 'Relationship').map((r) => [r.getAttribute('Id') ?? '', r.getAttribute('Target') ?? '']));
    const rows: string[][] = [];
    const links: (string | undefined)[][] = [];
    const put = (row: number, column: number, text: string, link?: string): void => {
      if (row < 0 || row >= ROWS_MAX || column < 0 || column >= COLUMNS_MAX) return;
      const line = (rows[row] ??= []);
      while (line.length <= column) line.push('');
      if (text) line[column] = text;
      if (link) (links[row] ??= [])[column] = link;
    };
    for (const c of all(doc, 'c')) {
      const place = placeOf(c.getAttribute('r') ?? '');
      if (!place) continue;
      const type = c.getAttribute('t') ?? 'n';
      const value = all(c, 'v')[0]?.textContent ?? '';
      const formula = all(c, 'f')[0]?.textContent ?? '';
      const link = /^\s*HYPERLINK\(\s*"([^"]+)"/i.exec(formula)?.[1];
      const text =
        type === 's' ? (strings[Number(value)] ?? '')
        : type === 'inlineStr' ? all(c, 't').map((x) => x.textContent ?? '').join('')
        : type === 'n' && value !== '' && dates[Number(c.getAttribute('s') ?? -1)] && Number(value) > 1 ? dayOf(Number(value), from1904)
        : type === 'e' ? ''
        : value;
      put(place[0], place[1], text.trim(), link);
    }
    for (const h of all(doc, 'hyperlink')) {
      const place = placeOf(h.getAttribute('ref') ?? '');
      const target = targets.get(h.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') ?? '') ?? '';
      if (place && /^https?:/i.test(target)) put(place[0], place[1], '', target);
    }
    // Rows with nothing in them close up, links and all.
    const kept = rows.flatMap((row, i) => (row?.some((x) => x !== '') ? [i] : []));
    return kept.length > 0 ? [{ rows: kept.map((i) => rows[i]!), links: kept.map((i) => links[i] ?? []) }] : [];
  });
}
