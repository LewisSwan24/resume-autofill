// What a page says about the file it wants ("JPG 格式，295*413 像素，不超过 200KB"), and a picture made to fit it: the
// right size in pixels, small enough, in a type it takes. A document is never changed, only measured.
import type { FileData } from '../types';

export interface FileLimits {
  maxBytes?: number;
  minBytes?: number;
  /** Exactly this many pixels. */
  pixels?: { width: number; height: number };
  /** The types the box takes, as in its `accept`; empty when it does not say. */
  accept: string[];
}

const LEVELS = 5;
const MAX_WORDS = 400;
const UNIT: Record<string, number> = { k: 1024, m: 1024 * 1024 };
const SIZE = String.raw`(\d{1,4}(?:\.\d+)?)\s*([KM])(?:i?B)?(?![A-Za-z])`;
const AT_MOST = new RegExp(String.raw`(?:不(?:能|可|得)?(?:超过|大于|高于)|小于|少于|低于|最大|上限|限制?在?|控制在|≤|<|up to|max(?:imum)?(?: file)?(?: size)?|less than|under|below|(?:no|not|not be|cannot be|never) (?:larger|more|bigger) than|(?:not|cannot) exceed|size limit)[^\d\n]{0,14}${SIZE}`, 'i');
const OR_LESS = new RegExp(String.raw`${SIZE}\s*(?:以内|以下|之内|内|or (?:less|smaller|under)|max(?:imum)?|limit)`, 'i');
const AT_LEAST = new RegExp(String.raw`(?:不(?:能|可|得)?(?:小于|少于|低于)|大于|至少|最小|≥|>|at least|min(?:imum)?(?: size)?|(?<!\b(?:no|not|not be|cannot be|never) )(?:larger|more|bigger) than)[^\d\n]{0,10}${SIZE}`, 'i');
const BETWEEN = /(\d{1,4}(?:\.\d+)?)\s*([KM])?(?:B)?\s*(?:-|–|—|~|～|至|到|to|and|和)\s*(\d{1,4}(?:\.\d+)?)\s*([KM])B?(?![A-Za-z])/i;
const PIXELS = /(\d{2,4})\s*(?:px|像素|pixels?)?\s*[x×*✕X]\s*(\d{2,4})/;
/** 宽 295 高 413 像素, "295 wide by 413 high". */
const WIDE_HIGH = /宽(?:度)?\s*[:：为]?\s*(\d{2,4})\s*(?:px|像素)?\s*[,，、]?\s*高(?:度)?\s*[:：为]?\s*(\d{2,4})/;
const SAYS_PIXELS = /像素|[一二两12]寸|px\b|pixel|分辨率|resolution/i;
/** The pixels are only advice, or only a floor. */
const NOT_EXACT = /(?:不(?:能|可|得)?(?:小于|少于|低于|超过|大于)|至少|最小|最大|建议|推荐|左右|约|at least|min(?:imum)?|max(?:imum)?|up to|recommended|about|or (?:larger|more))[^。.\n]{0,16}$/i;

const bytesOf = (n: string, unit: string): number => Math.round(Number(n) * UNIT[unit.toLowerCase()]!);

/** Limits in words. A size is taken only where the words say it is one. */
export function limitsIn(words: string): Omit<FileLimits, 'accept'> {
  const text = words.normalize('NFKC').replace(/\s+/g, ' ');
  const out: Omit<FileLimits, 'accept'> = {};
  const between = BETWEEN.exec(text);
  if (between) {
    out.minBytes = bytesOf(between[1]!, between[2] ?? between[4]!);
    out.maxBytes = bytesOf(between[3]!, between[4]!);
  }
  // "不小于 20KB" holds "小于 20KB": the floor is taken out before the ceiling is looked for.
  const floor = AT_LEAST.exec(text);
  if (floor && /^(?:大于|>)/.test(floor[0]) && /不(?:能|可|得)?$/.test(text.slice(0, floor.index))) {
    // "不大于 2MB" is a ceiling.
  } else if (floor && !between) out.minBytes = bytesOf(floor[1]!, floor[2]!);
  const rest = floor && out.minBytes !== undefined && !between ? text.replace(floor[0], ' ') : text;
  const most = AT_MOST.exec(rest) ?? OR_LESS.exec(rest);
  if (most && !between) out.maxBytes = bytesOf(most[1]!, most[2]!);
  const px = PIXELS.exec(text) ?? WIDE_HIGH.exec(text);
  if (px && SAYS_PIXELS.test(text)) {
    const [width, height] = [Number(px[1]), Number(px[2])];
    if (width >= 60 && height >= 60 && width <= 2400 && height <= 2400 && !NOT_EXACT.test(text.slice(0, px.index)) && !/^\s*(?:px|像素)?\s*(?:以上|左右|or (?:larger|more))/i.test(text.slice(px.index + px[0].length))) out.pixels = { width, height };
  }
  if (out.minBytes !== undefined && out.maxBytes !== undefined && out.minBytes >= out.maxBytes) delete out.minBytes;
  return out;
}

/** The nearest words around the box that say a limit. */
export function limitsNear(input: HTMLInputElement): FileLimits {
  const accept = (input.accept || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  const described = (input.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean).map((id) => input.ownerDocument.getElementById(id)?.textContent ?? '').join(' ');
  const own = limitsIn(`${described} ${input.title}`);
  if (Object.keys(own).length > 0) return { ...own, accept };
  let el: Element | null = input.parentElement;
  for (let i = 0; el && i < LEVELS; i++, el = el.parentElement) {
    const words = el.textContent ?? '';
    // Another upload's limits are not this one's.
    if (words.length > MAX_WORDS || el.querySelectorAll('input[type="file"]').length > 1) break;
    const found = limitsIn(words);
    if (Object.keys(found).length > 0) return { ...found, accept };
  }
  return { accept };
}

const EXTENSION: Record<string, string[]> = { 'image/jpeg': ['.jpg', '.jpeg'], 'image/png': ['.png'], 'image/webp': ['.webp'] };
/** Whether the box takes a file of this type. One that does not say takes anything. */
export const takes = (accept: readonly string[], type: string, name: string): boolean =>
  accept.length === 0 ||
  accept.some((a) => a === '*/*' || a === '*' || a === type || (a.endsWith('/*') && type.startsWith(a.slice(0, -1))) || (a.startsWith('.') && (name.toLowerCase().endsWith(a) || (EXTENSION[type] ?? []).includes(a))));

/** More than this cut off a side, and it is another picture. */
const MOST_CUT = 0.35;
const QUALITIES = [0.92, 0.85, 0.78, 0.7, 0.6, 0.5];
const MIN_SIDE = 120;

export type Fitted = { bytes: Uint8Array; type: string; name: string };

/** The picture as the page wants it, or null when it fits already or cannot be made to. */
export async function fitPicture(file: Pick<FileData, 'name' | 'type'>, bytes: Uint8Array, limits: FileLimits): Promise<Fitted | null> {
  if (!/^image\/(?:jpeg|png|webp)$/.test(file.type) || typeof createImageBitmap !== 'function' || typeof OffscreenCanvas !== 'function') return null;
  const wrongType = !takes(limits.accept, file.type, file.name);
  if (wrongType && !takes(limits.accept, 'image/jpeg', 'x.jpg')) return null;
  const tooBig = limits.maxBytes !== undefined && bytes.length > limits.maxBytes;
  if (!wrongType && !tooBig && !limits.pixels) return null;
  let image: ImageBitmap | null = null;
  try {
    image = await createImageBitmap(new Blob([bytes as BlobPart], { type: file.type }));
    const { width: w, height: h } = image;
    const px = limits.pixels;
    if (px && px.width === w && px.height === h && !wrongType && !tooBig) return null;
    const crop = px ? 1 - Math.min(w / h / (px.width / px.height), px.width / px.height / (w / h)) : 0;
    const fixed = px && crop <= MOST_CUT ? px : null;
    if (!fixed && !wrongType && !tooBig) return null;
    const most = limits.maxBytes ?? Infinity;
    for (let scale = 1; ; scale *= 0.8) {
      const width = fixed?.width ?? Math.round(w * scale);
      const height = fixed?.height ?? Math.round(h * scale);
      if (!fixed && scale < 1 && Math.min(width, height) < MIN_SIDE) return null;
      const canvas = new OffscreenCanvas(width, height);
      const context = canvas.getContext('2d');
      if (!context) return null;
      context.fillStyle = '#fff';
      context.fillRect(0, 0, width, height);
      context.imageSmoothingQuality = 'high';
      const cover = Math.max(width / w, height / h);
      // Cut from the bottom rather than the top: a face is in the upper part.
      context.drawImage(image, (width - w * cover) / 2, (height - h * cover) * 0.2, w * cover, h * cover);
      for (const quality of QUALITIES) {
        const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality });
        if (blob.size <= most) return { bytes: new Uint8Array(await blob.arrayBuffer()), type: 'image/jpeg', name: `${file.name.replace(/\.[^.]+$/, '')}.jpg` };
      }
      if (fixed) return null;
    }
  } catch {
    return null;
  } finally {
    image?.close();
  }
}
