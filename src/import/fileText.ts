// The words of a document as one text, for a box that takes text. Pure: each app brings its own reader.
import type { ExtractResult, TextLine } from './extract/types';

export type FileText = { ok: true; text: string } | { ok: false; reason: 'encrypted' | 'no_text' | 'too_large' | 'unsupported' | 'failed' };

const MAX_PLAIN_BYTES = 2_000_000;

/** A line each; the cells of a row are parted as they are on the page. */
export const textOfLines = (lines: readonly TextLine[]): string =>
  lines
    .map((l) => (l.cells.length > 1 ? l.cells.map((c) => c.trim()).filter(Boolean).join('  ') : l.text.trim()))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

export const isPlainFile = (file: Pick<File, 'name' | 'type'>): boolean => /\.(?:txt|md|text)$/i.test(file.name) || file.type === 'text/plain';

/** A .txt file from Windows in China is often GBK, which is no valid UTF-8. */
export async function readPlainFile(file: File): Promise<FileText> {
  if (file.size > MAX_PLAIN_BYTES) return { ok: false, reason: 'too_large' };
  const bytes = await file.arrayBuffer();
  const head = new Uint8Array(bytes.slice(0, 2));
  let text: string;
  if ((head[0] === 0xff && head[1] === 0xfe) || (head[0] === 0xfe && head[1] === 0xff)) text = new TextDecoder(head[0] === 0xff ? 'utf-16le' : 'utf-16be').decode(bytes);
  else {
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      text = new TextDecoder('gb18030').decode(bytes);
    }
  }
  const tidy = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  return tidy ? { ok: true, text: tidy } : { ok: false, reason: 'no_text' };
}

export function fileTextOf(result: ExtractResult): FileText {
  if (!result.ok) return { ok: false, reason: result.reason };
  const text = textOfLines(result.lines);
  return text ? { ok: true, text } : { ok: false, reason: 'no_text' };
}
