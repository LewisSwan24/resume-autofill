// The same page as a Word file, made here with `docx`.
import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TabStopType,
  TextRun,
  VerticalAlign,
  WidthType,
  type ISectionOptions,
} from 'docx';
import type { Resume } from '../schema';
import type { ResumeLayout, ResumeTemplateId } from '../schema/layout';
import { SIDE_SECTIONS, accentOf, buildDoc, defaultLayout, type DocSection } from './document';
import type { ResumePhoto } from './renderHtml';

type Block = Paragraph | Table;

/** A4 in twentieths of a point, with 14 mm around. */
const PAGE = { width: 11906, height: 16838, margin: 794 } as const;
const WIDE = PAGE.width - PAGE.margin * 2;
const GREY = '4A5568';
const NONE = { style: BorderStyle.NONE, size: 0, color: 'auto' } as const;
const NO_BORDERS = { top: NONE, bottom: NONE, left: NONE, right: NONE, insideHorizontal: NONE, insideVertical: NONE } as const;
/** Half points of the body text; twentieths of a point between lines and entries. */
const SIZE = { small: 18, medium: 20, large: 22 } as const;
const AFTER = { small: 40, medium: 90, large: 150 } as const;
const LINE = { small: 250, medium: 280, large: 320 } as const;

interface Style {
  size: number;
  after: number;
  line: number;
  accent: string;
  template: ResumeTemplateId;
  /** Between a name and what follows it. */
  between: string;
}

const run = (st: Style, text: string, more: { bold?: boolean; color?: string; scale?: number } = {}) =>
  new TextRun({ text, size: Math.round(st.size * (more.scale ?? 1)), ...(more.bold ? { bold: true } : {}), ...(more.color ? { color: more.color } : {}) });

const line = (st: Style, children: TextRun[], more: { after?: number; keepNext?: boolean; tabAt?: number; centre?: boolean } = {}) =>
  new Paragraph({
    spacing: { after: more.after ?? 30, line: st.line },
    ...(more.keepNext ? { keepNext: true } : {}),
    ...(more.centre ? { alignment: AlignmentType.CENTER } : {}),
    ...(more.tabAt ? { tabStops: [{ type: TabStopType.RIGHT, position: more.tabAt }] } : {}),
    children,
  });

const bullet = (st: Style, text: string) => new Paragraph({ bullet: { level: 0 }, spacing: { after: Math.round(st.after / 4), line: st.line }, children: [run(st, text)] });

const heading = (st: Style, text: string) =>
  new Paragraph({
    spacing: { before: 160 + st.after, after: 70 },
    keepNext: true,
    border: { bottom: { color: 'CBD5E1', space: 2, style: BorderStyle.SINGLE, size: 6 } },
    children: [run(st, text, { bold: true, color: st.accent, scale: 1.1 })],
  });

/** `width` is the column's, for the dates at its right edge. */
function sectionBlocks(st: Style, s: DocSection, width: number): Block[] {
  const out: Block[] = [heading(st, s.title)];
  if (s.kind === 'text') out.push(...s.paragraphs.map((p) => line(st, [run(st, p)])));
  else if (s.kind === 'inline') out.push(line(st, [run(st, s.items.join(' · '))]));
  else if (s.kind === 'list') out.push(...s.items.map((i) => bullet(st, i)));
  else {
    for (const e of s.entries) {
      const under = [
        ...e.details.map((d) => line(st, [run(st, d, { color: GREY, scale: 0.94 })])),
        ...(e.link ? [line(st, [run(st, e.link, { color: GREY, scale: 0.94 })])] : []),
        ...(e.bullets.length === 1 ? [line(st, [run(st, e.bullets[0]!)])] : e.bullets.map((b) => bullet(st, b))),
      ];
      const who = [run(st, e.title || '—', { bold: true }), ...(e.sub ? [run(st, `${st.between}${e.sub}`)] : [])];
      if (st.template === 'dates_left') {
        const dates = 1900;
        out.push(
          new Table({
            width: { size: width, type: WidthType.DXA },
            columnWidths: [dates, width - dates],
            layout: TableLayoutType.FIXED,
            borders: NO_BORDERS,
            rows: [
              new TableRow({
                children: [
                  new TableCell({ borders: NO_BORDERS, width: { size: dates, type: WidthType.DXA }, children: [line(st, [run(st, e.period, { color: GREY, scale: 0.94 })])] }),
                  new TableCell({ borders: NO_BORDERS, width: { size: width - dates, type: WidthType.DXA }, children: [line(st, who, { keepNext: true }), ...under] }),
                ],
              }),
            ],
          }),
        );
        continue;
      }
      out.push(line(st, [...who, ...(e.period ? [run(st, `\t${e.period}`, { color: GREY, scale: 0.94 })] : [])], { keepNext: under.length > 0, tabAt: width }), ...under);
      out.push(new Paragraph({ spacing: { after: 0, line: Math.max(40, st.after), lineRule: 'exact' }, children: [] }));
    }
  }
  return out;
}

/** Generate an offline Word `.docx` binary for the chosen template or layout. */
export async function renderResumeDocx(resume: Resume, look: ResumeTemplateId | ResumeLayout, photo?: ResumePhoto | null): Promise<Uint8Array> {
  const layout = typeof look === 'string' ? defaultLayout(look) : look;
  const doc = buildDoc(resume, layout);
  const st: Style = { size: SIZE[layout.size], after: AFTER[layout.spacing], line: LINE[layout.spacing], accent: accentOf(layout), template: layout.template, between: doc.zh ? '   ' : ' | ' };
  const banner = layout.template === 'banner';
  const centre = layout.template === 'au_grad';
  const onBanner = banner ? 'FFFFFF' : undefined;

  const id = [
    line(st, [run(st, doc.name, { bold: true, scale: 1.7, color: onBanner ?? (layout.template === 'campus_cn' ? st.accent : '1F2328') })], { centre, after: 50 }),
    ...(banner && doc.headline ? [line(st, [run(st, doc.headline, { bold: true, color: 'FFFFFF' })], { after: 50 })] : []),
    ...(doc.contact.length > 0 ? [line(st, [run(st, doc.contact.join('  |  '), { color: onBanner ?? GREY, scale: 0.92 })], { centre, after: 80 })] : []),
  ];
  const picture = layout.photo && photo ? photo : null;
  const pictureWidth = 1700;
  const shade = banner ? { shading: { type: ShadingType.CLEAR, color: 'auto', fill: st.accent } } : {};
  const pad = banner ? { margins: { top: 200, bottom: 160, left: 260, right: 260 } } : {};
  const header: Block[] =
    picture || banner
      ? [
          new Table({
            width: { size: WIDE, type: WidthType.DXA },
            columnWidths: picture ? [WIDE - pictureWidth, pictureWidth] : [WIDE],
            layout: TableLayoutType.FIXED,
            borders: NO_BORDERS,
            rows: [
              new TableRow({
                children: [
                  new TableCell({ borders: NO_BORDERS, verticalAlign: VerticalAlign.CENTER, width: { size: picture ? WIDE - pictureWidth : WIDE, type: WidthType.DXA }, ...shade, ...pad, children: id }),
                  ...(picture
                    ? [
                        new TableCell({
                          borders: NO_BORDERS,
                          width: { size: pictureWidth, type: WidthType.DXA },
                          ...shade,
                          ...(banner ? { margins: { top: 120, bottom: 120, left: 60, right: 160 } } : {}),
                          children: [
                            new Paragraph({
                              alignment: AlignmentType.RIGHT,
                              // 26 mm wide, as on the printed page.
                              children: [new ImageRun({ type: 'jpg', data: picture.bytes, transformation: { width: 98, height: Math.round((98 * picture.height) / picture.width) } })],
                            }),
                          ],
                        }),
                      ]
                    : []),
                ],
              }),
            ],
          }),
        ]
      : id;

  let body: Block[];
  if (layout.template === 'compact_two_col') {
    const left = Math.round(WIDE * 0.32);
    const cell = (width: number, sections: DocSection[]) => {
      const children = sections.flatMap((s) => sectionBlocks(st, s, width - 240));
      // A cell has to end with a paragraph.
      return new TableCell({ borders: NO_BORDERS, width: { size: width, type: WidthType.DXA }, margins: { left: 0, right: 240 }, children: [...children, new Paragraph({ children: [] })] });
    };
    body = [
      new Table({
        width: { size: WIDE, type: WidthType.DXA },
        columnWidths: [left, WIDE - left],
        layout: TableLayoutType.FIXED,
        borders: NO_BORDERS,
        rows: [new TableRow({ children: [cell(left, doc.sections.filter((s) => SIDE_SECTIONS.has(s.id))), cell(WIDE - left, doc.sections.filter((s) => !SIDE_SECTIONS.has(s.id)))] })],
      }),
    ];
  } else {
    body = doc.sections.flatMap((s) => sectionBlocks(st, s, WIDE));
  }

  const serif = layout.template === 'au_grad';
  const font = { ascii: serif ? 'Georgia' : 'Calibri', hAnsi: serif ? 'Georgia' : 'Calibri', eastAsia: 'Microsoft YaHei', cs: 'Calibri' };
  const section: ISectionOptions = {
    properties: { page: { size: { width: PAGE.width, height: PAGE.height }, margin: { top: PAGE.margin, bottom: PAGE.margin, left: PAGE.margin, right: PAGE.margin } } },
    children: [...header, ...body],
  };
  const file = new Document({ title: doc.name, creator: doc.name, styles: { default: { document: { run: { font } } } }, sections: [section] });
  return new Uint8Array(await Packer.toArrayBuffer(file));
}
