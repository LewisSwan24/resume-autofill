// A .docx opened and put together again with one or two parts changed. Every other part keeps the very bytes it had, so
// the form an employer sent comes back as it was but for the answers.
import { crc32 } from '../sync/zip';

const END = 0x06054b50;
const ENTRY = 0x02014b50;
const LOCAL = 0x04034b50;
const MAX_PARTS = 2000;
/** One part unpacked. A form with its pictures is far below this. */
const MAX_PART = 20 * 1024 * 1024;

export interface ZipPart {
  name: string;
  method: number;
  crc: number;
  size: number;
  packed: Uint8Array;
}

export class NotAZip extends Error {}

const plain = (bytes: Uint8Array): Uint8Array<ArrayBuffer> => new Uint8Array(bytes);

async function through(bytes: Uint8Array, stream: ReadableWritablePair<Uint8Array, BufferSource>, max: number): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  // A broken part is told by the reader below; the same news from this side has nobody waiting for it.
  void writer.write(plain(bytes)).then(() => writer.close()).catch(() => {});
  const reader = stream.readable.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      throw new NotAZip('too large');
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** The parts of a zip, still packed, in their order. Throws NotAZip on anything that does not add up. */
export function openZip(bytes: Uint8Array): ZipPart[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && end > bytes.length - 66_000 && view.getUint32(end, true) !== END) end -= 1;
  if (end < 0 || view.getUint32(end, true) !== END) throw new NotAZip('no directory');
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  if (count > MAX_PARTS) throw new NotAZip('too many parts');
  const decoder = new TextDecoder();
  const parts: ZipPart[] = [];
  // Parts that share their bytes could add up to far more than the file they came in.
  let taken = 0;
  for (let i = 0; i < count; i += 1) {
    if (at + 46 > bytes.length || view.getUint32(at, true) !== ENTRY) throw new NotAZip('broken directory');
    // A locked file keeps its parts scrambled.
    if (view.getUint16(at + 8, true) & 1) throw new NotAZip('locked');
    const method = view.getUint16(at + 10, true);
    const crc = view.getUint32(at + 16, true);
    const packedSize = view.getUint32(at + 20, true);
    const size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    if (local + 30 > bytes.length || view.getUint32(local, true) !== LOCAL || (method !== 0 && method !== 8)) throw new NotAZip('broken part');
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    taken += packedSize;
    if (start + packedSize > bytes.length || taken > bytes.length) throw new NotAZip('broken part');
    parts.push({ name, method, crc, size, packed: bytes.subarray(start, start + packedSize) });
  }
  return parts;
}

export async function bytesOf(part: ZipPart): Promise<Uint8Array> {
  if (part.size > MAX_PART) throw new NotAZip('too large');
  return part.method === 0 ? part.packed : through(part.packed, new DecompressionStream('deflate-raw'), MAX_PART);
}

export const textOf = async (part: ZipPart): Promise<string> => new TextDecoder().decode(await bytesOf(part));

export async function makePart(name: string, content: Uint8Array | string): Promise<ZipPart> {
  const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
  return { name, method: 8, crc: crc32(bytes), size: bytes.length, packed: await through(bytes, new CompressionStream('deflate-raw'), Number.MAX_SAFE_INTEGER) };
}

/** The parts with `changed` in place of those of the same name; new ones go last. */
export function closeZip(parts: readonly ZipPart[], changed: readonly ZipPart[]): Uint8Array {
  const by = new Map(changed.map((p) => [p.name, p]));
  const all = [...parts.map((p) => by.get(p.name) ?? p), ...changed.filter((c) => !parts.some((p) => p.name === c.name))];
  const encoder = new TextEncoder();
  const names = all.map((p) => encoder.encode(p.name));
  const total = all.reduce((sum, p, i) => sum + 76 + names[i]!.length * 2 + p.packed.length, 22);
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  const starts: number[] = [];
  let at = 0;
  const fields = (p: ZipPart, name: Uint8Array): void => {
    view.setUint16(at, 20, true);
    view.setUint16(at + 2, 0x0800, true); // names are UTF-8
    view.setUint16(at + 4, p.method, true);
    view.setUint16(at + 6, 0, true);
    view.setUint16(at + 8, 0x21, true); // 1 January 1980, as Word writes it
    view.setUint32(at + 10, p.crc, true);
    view.setUint32(at + 14, p.packed.length, true);
    view.setUint32(at + 18, p.size, true);
    view.setUint16(at + 22, name.length, true);
    at += 26;
  };
  all.forEach((p, i) => {
    starts.push(at);
    view.setUint32(at, LOCAL, true);
    at += 4;
    fields(p, names[i]!);
    out.set(names[i]!, at);
    at += names[i]!.length;
    out.set(p.packed, at);
    at += p.packed.length;
  });
  const directory = at;
  all.forEach((p, i) => {
    view.setUint32(at, ENTRY, true);
    view.setUint16(at + 4, 20, true);
    at += 6;
    fields(p, names[i]!);
    at += 10; // no comment, disk number or attributes
    view.setUint32(at, starts[i]!, true);
    at += 4;
    out.set(names[i]!, at);
    at += names[i]!.length;
  });
  const size = at - directory;
  view.setUint32(at, END, true);
  view.setUint16(at + 8, all.length, true);
  view.setUint16(at + 10, all.length, true);
  view.setUint32(at + 12, size, true);
  view.setUint32(at + 16, directory, true);
  return out.subarray(0, at + 22);
}
