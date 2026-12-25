// A letter on paper: a print-ready page and a Word file, both with the applicant's name and contact line on top.
import { AlignmentType, Document, Packer, Paragraph, TextRun } from 'docx';
import { langOf } from '../answers/draft';
import type { Resume } from '../schema';
import { resumeFullName } from '../templates/presets';
import { escHtml, joinContact } from '../templates/renderHtml';

const paragraphs = (text: string): string[][] =>
  text
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n/)
    .map((p) => p.split('\n').map((l) => l.trim()).filter(Boolean))
    .filter((p) => p.length > 0);

export function renderLetterHtml(resume: Resume, text: string): string {
  const zh = langOf(resume) === 'zh';
  const name = resumeFullName(resume);
  const contact = joinContact(resume).map(escHtml).join(' &nbsp;|&nbsp; ');
  const all = paragraphs(text);
  const body = all
    .map((lines, i) => {
      // 落款 stands on the right, and 敬礼 at the margin.
      const signing = zh && i === all.length - 1 && all.length > 2;
      const plain = !zh || i === 0 || signing || lines[0] === '此致';
      return `<p class="${signing ? 'sign' : plain ? '' : 'in'}">${lines.map((l, n) => (zh && lines[0] === '此致' && n === 0 ? `<span class="in2">${escHtml(l)}</span>` : escHtml(l))).join('<br>')}</p>`;
    })
    .join('\n');
  return `<!doctype html><html lang="${zh ? 'zh-CN' : 'en'}"><head><meta charset="utf-8"><title>${escHtml(name)}</title><style>
@page { size: A4; margin: 22mm 22mm 20mm; }
body { margin: 0 auto; max-width: 166mm; color: #1d1d1f; font: 11pt/1.65 ${zh ? "'Noto Sans SC','PingFang SC','Microsoft YaHei',sans-serif" : "Calibri,'Segoe UI',Arial,sans-serif"}; }
header { margin-bottom: 9mm; padding-bottom: 3mm; border-bottom: 1px solid #c7c7cc; }
h1 { margin: 0 0 1mm; font-size: 17pt; line-height: 1.2; }
.contact { color: #55555a; font-size: 9.5pt; }
p { margin: 0 0 4mm; orphans: 3; widows: 3; overflow-wrap: anywhere; }
.in { text-indent: 2em; }
.in2 { padding-left: 2em; }
.sign { text-align: right; break-inside: avoid; }
@media screen { body { padding: 24px; } }
</style></head><body>${name || contact ? `<header>${name ? `<h1>${escHtml(name)}</h1>` : ''}${contact ? `<div class="contact">${contact}</div>` : ''}</header>` : ''}
${body}
</body></html>`;
}

export async function renderLetterDocx(resume: Resume, text: string): Promise<Uint8Array> {
  const zh = langOf(resume) === 'zh';
  const font = zh ? { ascii: 'Calibri', eastAsia: 'Microsoft YaHei', hAnsi: 'Calibri' } : 'Calibri';
  const name = resumeFullName(resume);
  const contact = joinContact(resume).join('  |  ');
  const all = paragraphs(text);
  const children = [
    ...(name ? [new Paragraph({ children: [new TextRun({ text: name, bold: true, size: 34, font })] })] : []),
    ...(contact ? [new Paragraph({ spacing: { after: 320 }, children: [new TextRun({ text: contact, color: '55555A', size: 19, font })] })] : []),
    ...all.flatMap((lines, i) => {
      const signing = zh && i === all.length - 1 && all.length > 2;
      const closing = zh && lines[0] === '此致';
      return lines.map(
        (line, n) =>
          new Paragraph({
            alignment: signing ? AlignmentType.RIGHT : AlignmentType.LEFT,
            spacing: { after: n === lines.length - 1 ? 200 : 0, line: 330 },
            ...(zh && !signing && i > 0 && (closing ? n === 0 : true) ? { indent: { firstLine: 440 } } : {}),
            children: [new TextRun({ text: line, size: 22, font })],
          }),
      );
    }),
  ];
  const doc = new Document({ sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1250, bottom: 1130, left: 1250, right: 1250 } } }, children }] });
  return new Uint8Array(await Packer.toArrayBuffer(doc));
}
