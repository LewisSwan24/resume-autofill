// The words that stand in a form file already, line by line or cell by cell, to say what is in it before it is stored.
import type { OpenForm } from './index';
import { asksForReach } from '../tracker/reach';
import { reachInLines } from '../tracker/reachInText';
import { textOf } from './zip';

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const letter = (code: number): string => (code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ' ');
const words = (xml: string): string =>
  xml
    .replace(/<[^>]*>/g, '')
    .replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (all, hex: string, num: string, name: string) => (name ? (ENTITIES[name] ?? all) : letter(parseInt(hex ?? num, hex ? 16 : 10))))
    .trim();
const pieces = (xml: string, close: RegExp): string[] => xml.split(close).map(words).filter(Boolean);

interface PageWords {
  getTextContent?(): Promise<{ items: { str?: string; hasEOL?: boolean }[] }>;
  getAnnotations?(): Promise<{ fieldValue?: unknown }[]>;
}
/** As many as are read for boxes. */
const MAX_PAGES = 30;

/** Null when not all of it could be read. */
export async function linesOf(open: OpenForm): Promise<string[] | null> {
  if (open.pdf) {
    return open.pdf.with(open.pdf.bytes, async (doc) => {
      if (doc.numPages > MAX_PAGES) return null;
      const out: string[] = [];
      for (let n = 1; n <= doc.numPages; n += 1) {
        const page = (await doc.getPage(n)) as unknown as PageWords;
        let line = '';
        for (const { str = '', hasEOL } of (await page.getTextContent?.())?.items ?? []) {
          line += str;
          if (hasEOL) {
            out.push(line);
            line = '';
          }
        }
        out.push(line);
        for (const { fieldValue } of (await page.getAnnotations?.()) ?? []) if (typeof fieldValue === 'string') out.push(fieldValue);
      }
      return out.map((l) => l.trim()).filter(Boolean);
    });
  }
  const out: string[] = [];
  for (const part of open.parts) {
    if (/^word\/(?:document|header\d*|footer\d*)\.xml$/.test(part.name)) out.push(...pieces(await textOf(part), /<\/w:p>/));
    else if (part.name === 'xl/sharedStrings.xml') out.push(...pieces(await textOf(part), /<\/si>/));
    // A number typed into a cell stands in the sheet itself; one with t="s" is only the place of a text.
    else if (/^xl\/worksheets\/[^/]+\.xml$/.test(part.name)) for (const [, attrs = '', inside = ''] of (await textOf(part)).matchAll(/<c\b([^>]*)>(.*?)<\/c>/gs)) if (!/\bt="s"/.test(attrs)) out.push(words(inside));
  }
  return out.filter(Boolean);
}

/** Phone numbers and addresses that stand in the file already. Null when that cannot be said. */
export async function reachInForm(open: OpenForm): Promise<string[] | null> {
  const lines = await linesOf(open).catch(() => null);
  return lines && reachInLines(lines, asksForReach);
}
