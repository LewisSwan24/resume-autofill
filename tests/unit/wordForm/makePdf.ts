// A small fillable PDF: words printed on the page, and boxes with or without a name for screen readers.
export interface PdfField {
  name: string;
  x: number;
  y: number;
  w?: number;
  h?: number;
  /** What a screen reader says for the box. */
  tip?: string;
  /** Text by default. A tick or a round button carries the word it stands for. */
  kind?: 'text' | 'area' | 'tick' | 'radio' | 'choice' | 'locked' | 'password';
  on?: string;
  options?: string[];
  value?: string;
  page?: number;
}

const esc = (s: string): string => s.replace(/[\\()]/g, '\\$&');

export function pdfForm(words: { t: string; x: number; y: number; size?: number; page?: number }[], fields: PdfField[], rules: [number, number, number, number][] = []): Uint8Array {
  const pages = Math.max(1, ...words.map((w) => (w.page ?? 0) + 1), ...fields.map((f) => (f.page ?? 0) + 1));
  const objects: string[] = [];
  const add = (body: string): number => objects.push(body);
  const form = add('');
  const tree = add('');
  const catalog = add(`<< /Type /Catalog /Pages ${tree} 0 R /AcroForm ${form} 0 R >>`);
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const blank = add('<< /Type /XObject /Subtype /Form /BBox [0 0 12 12] /Length 0 >>\nstream\n\nendstream');
  const pageIds = Array.from({ length: pages }, () => add(''));
  const roots: number[] = [];
  const groups = new Map<string, { id: number; kids: number[] }>();
  const onPage: number[][] = pageIds.map(() => []);
  for (const f of fields) {
    const page = f.page ?? 0;
    const kind = f.kind ?? 'text';
    const tip = f.tip ? `/TU (${esc(f.tip)})` : '';
    const rect = `/Type /Annot /Subtype /Widget /F 4 /P ${pageIds[page]} 0 R /Rect [${f.x} ${f.y} ${f.x + (f.w ?? 150)} ${f.y + (f.h ?? 16)}]`;
    const states = `/MK << /CA (4) >> /AS /Off /AP << /N << /${f.on ?? 'Yes'} ${blank} 0 R /Off ${blank} 0 R >> >>`;
    let id: number;
    if (kind === 'radio') {
      const group = groups.get(f.name) ?? { id: add(''), kids: [] };
      if (!groups.has(f.name)) roots.push(group.id);
      groups.set(f.name, group);
      id = add(`<< ${rect} ${states} ${tip} /Parent ${group.id} 0 R >>`);
      group.kids.push(id);
      objects[group.id - 1] = `<< /FT /Btn /Ff 49152 /T (${esc(f.name)}) /V /Off /Kids [${group.kids.map((k) => `${k} 0 R`).join(' ')}] >>`;
    } else {
      const own =
        kind === 'tick'
          ? `/FT /Btn /V /Off ${states}`
          : kind === 'choice'
            ? `/FT /Ch /Ff 131072 /DA (/Helv 10 Tf 0 g) /Opt [${(f.options ?? []).map((o) => `(${esc(o)})`).join(' ')}]`
            : `/FT /Tx /Ff ${kind === 'area' ? 4096 : kind === 'locked' ? 1 : kind === 'password' ? 8192 : 0} /DA (/Helv 10 Tf 0 g) ${f.value ? `/V (${esc(f.value)})` : ''}`;
      id = add(`<< ${rect} /T (${esc(f.name)}) ${tip} ${own} >>`);
      roots.push(id);
    }
    onPage[page]!.push(id);
  }
  pageIds.forEach((id, n) => {
    const text = words.filter((w) => (w.page ?? 0) === n).map((w) => `BT /Helv ${w.size ?? 10} Tf ${w.x} ${w.y} Td (${esc(w.t)}) Tj ET`)
      .concat(n === 0 ? rules.map(([x1, y1, x2, y2]) => `${x1} ${y1} m ${x2} ${y2} l S`) : [])
      .join('\n');
    const content = add(`<< /Length ${text.length} >>\nstream\n${text}\nendstream`);
    objects[id - 1] = `<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /Helv ${font} 0 R >> >> /Contents ${content} 0 R /Annots [${onPage[n]!.map((a) => `${a} 0 R`).join(' ')}] >>`;
  });
  objects[tree - 1] = `<< /Type /Pages /Count ${pages} /Kids [${pageIds.map((p) => `${p} 0 R`).join(' ')}] >>`;
  objects[form - 1] = `<< /DA (/Helv 10 Tf 0 g) /DR << /Font << /Helv ${font} 0 R >> >> /Fields [${roots.map((r) => `${r} 0 R`).join(' ')}] >>`;
  let out = '%PDF-1.7\n';
  const at = objects.map((body, i) => {
    const start = out.length;
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return start;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((a) => `${String(a).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(out, (ch) => ch.charCodeAt(0));
}
