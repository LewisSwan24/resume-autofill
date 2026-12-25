// Several files as one .zip, for handing in together. Stored as they are, since documents and pictures are packed
// already. Pure.

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = TABLE[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export interface ZipFile {
  name: string;
  bytes: Uint8Array;
}

/** Two files of one name: the second gets a number, so that unpacking loses neither. */
function ownNames(files: readonly ZipFile[]): ZipFile[] {
  const used = new Set<string>();
  return files.map((f) => {
    const dot = f.name.lastIndexOf('.');
    const [stem, ext] = dot > 0 ? [f.name.slice(0, dot), f.name.slice(dot)] : [f.name, ''];
    let name = f.name;
    for (let n = 2; used.has(name.toLowerCase()); n += 1) name = `${stem} (${n})${ext}`;
    used.add(name.toLowerCase());
    return { ...f, name };
  });
}

export function zipOf(files: readonly ZipFile[], now: Date = new Date()): Uint8Array {
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const entries = ownNames(files).map((f) => ({ name: new TextEncoder().encode(f.name), bytes: f.bytes, crc: crc32(f.bytes) }));
  const size = entries.reduce((n, e) => n + 30 + 46 + 2 * e.name.length + e.bytes.length, 22);
  const out = new Uint8Array(size);
  const view = new DataView(out.buffer);
  let at = 0;
  const u16 = (v: number) => (view.setUint16(at, v, true), (at += 2));
  const u32 = (v: number) => (view.setUint32(at, v, true), (at += 4));
  const put = (b: Uint8Array) => (out.set(b, at), (at += b.length));
  /** What a file's own header and its line in the directory have in common. Bit 11: the name is UTF-8. */
  const common = (e: (typeof entries)[number]) => {
    u16(20);
    u16(0x0800);
    u16(0);
    u16(time);
    u16(date);
    u32(e.crc);
    u32(e.bytes.length);
    u32(e.bytes.length);
    u16(e.name.length);
    u16(0);
  };
  const starts = entries.map((e) => {
    const start = at;
    u32(0x04034b50);
    common(e);
    put(e.name);
    put(e.bytes);
    return start;
  });
  const directory = at;
  entries.forEach((e, i) => {
    u32(0x02014b50);
    u16(20);
    common(e);
    u16(0);
    u16(0);
    u16(0);
    u32(0);
    u32(starts[i]!);
    put(e.name);
  });
  const length = at - directory;
  u32(0x06054b50);
  u16(0);
  u16(0);
  u16(entries.length);
  u16(entries.length);
  u32(length);
  u32(directory);
  u16(0);
  return out;
}
