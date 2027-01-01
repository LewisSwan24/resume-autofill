// Puts answers on a page made to be printed. Each one goes on as a small picture of its words, through pdf.js: that shows
// the same in every reader, 汉字 as well, whatever fonts the file came with.
import { drawnFor, type Drawn, type FlatForm } from './flatPdf';
import type { FormBox } from './read';

/** The dots drawn for each point: sharp in print. */
const DOTS = 4;
const FONT = '"Noto Sans SC", "Noto Sans CJK SC", "Microsoft YaHei", "PingFang SC", "Source Han Sans SC", Arial, sans-serif';

export interface Stamp {
  annotationType: 13;
  bitmapId: string;
  bitmap: unknown;
  pageIndex: number;
  rect: [number, number, number, number];
  rotation: 0;
}
type Picture = (d: Drawn) => unknown;

/** The words, or a tick, on nothing at all, so that what is printed under them still shows. */
const pictureOf: Picture = (d) => {
  const canvas = new OffscreenCanvas(Math.ceil((d.end - d.x) * DOTS), Math.ceil((d.top - d.low) * DOTS));
  const ctx = canvas.getContext('2d')!;
  ctx.scale(DOTS, DOTS);
  if (d.tick) {
    const [w, h] = [d.end - d.x, d.top - d.low];
    const side = Math.min(w, h);
    const at = (x: number, y: number): [number, number] => [(w - side) / 2 + side * x, (h - side) / 2 + side * y];
    ctx.lineWidth = Math.max(1, side * 0.13);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#111';
    ctx.beginPath();
    ctx.moveTo(...at(0.18, 0.52));
    ctx.lineTo(...at(0.42, 0.78));
    ctx.lineTo(...at(0.86, 0.2));
    ctx.stroke();
  } else {
    ctx.fillStyle = '#111';
    ctx.font = `${d.size}px ${FONT}`;
    // The room was worked out without the font at hand; the last bit is made to fit.
    for (const l of d.lines) ctx.fillText(l.text, 0, d.top - l.base, d.end - d.x);
  }
  return canvas.transferToImageBitmap();
};

/** What pdf.js is to add to the file, under the names it gives its own. */
export function stampsFor(flat: FlatForm, boxes: readonly FormBox[], values: ReadonlyMap<string, string>, picture: Picture = pictureOf): [string, Stamp][] {
  const out: [string, Stamp][] = [];
  for (const { id, options } of boxes) {
    const value = values.get(id)?.trim();
    const mark = flat.marks.get(id);
    for (const d of (value && mark && drawnFor(mark, value, options)) || []) {
      const name = `pdfjs_internal_editor_${out.length}`;
      out.push([name, { annotationType: 13, bitmapId: name, bitmap: picture(d), pageIndex: d.page - 1, rect: [d.x, d.low, d.end, d.top], rotation: 0 }]);
    }
  }
  return out;
}
