// The answers to the selection criteria as a Word file: the applicant's name and contact line, the post, then each
// criterion in bold with its answer below.
import { AlignmentType, Document, Packer, Paragraph, TextRun } from 'docx';
import { langOf } from '../answers/draft';
import type { Resume } from '../schema';
import { resumeFullName } from '../templates/presets';
import { joinContact } from '../templates/renderHtml';
import type { CriterionRow } from './criteria';

export async function renderCriteriaDocx(resume: Resume, title: string, job: string, rows: readonly CriterionRow[]): Promise<Uint8Array> {
  const zh = langOf(resume) === 'zh';
  const font = zh ? { ascii: 'Calibri', eastAsia: 'Microsoft YaHei', hAnsi: 'Calibri' } : 'Calibri';
  const line = (text: string, run: { bold?: boolean; size: number; color?: string }, after: number, keepNext = false) =>
    new Paragraph({ alignment: AlignmentType.LEFT, keepNext, spacing: { after, line: 320 }, children: [new TextRun({ text, font, ...run })] });
  const name = resumeFullName(resume);
  const contact = joinContact(resume).join('  |  ');
  const children = [
    ...(name ? [line(name, { bold: true, size: 34 }, 0)] : []),
    ...(contact ? [line(contact, { size: 19, color: '55555A' }, 280)] : []),
    line([title, job].filter(Boolean).join(zh ? '：' : ': '), { bold: true, size: 26 }, 240),
    ...rows.flatMap((r, i) => {
      if (!r.own) return [];
      const parts = r.own.answer.replace(/\r\n?/g, '\n').split(/\n+/).map((p) => p.trim()).filter(Boolean);
      return [line(`${i + 1}. ${r.text}`, { bold: true, size: 22 }, 80, true), ...parts.map((p, n) => line(p, { size: 22 }, n === parts.length - 1 ? 280 : 120))];
    }),
  ];
  const doc = new Document({ sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1250, bottom: 1130, left: 1250, right: 1250 } } }, children }] });
  return new Uint8Array(await Packer.toArrayBuffer(doc));
}
