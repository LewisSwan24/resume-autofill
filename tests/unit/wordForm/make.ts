// Made-up Word forms, written as the markup Word writes.
import { closeZip, makePart } from '../../../src/wordForm/zip';

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"';
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
/** `[u]    [/u]` is underlined. */
export const run = (text: string, pr = ''): string => `<w:r>${pr ? `<w:rPr>${pr}</w:rPr>` : ''}<w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
export const p = (text = '', pr = ''): string => {
  const runs = text.split(/(\[u\].*?\[\/u\])/).filter(Boolean).map((s) => (s.startsWith('[u]') ? run(s.slice(3, -4), '<w:u w:val="single"/>') : run(s, pr)));
  return `<w:p>${pr ? `<w:pPr><w:rPr>${pr}</w:rPr></w:pPr>` : ''}${runs.join('')}</w:p>`;
};
interface CellSpec { t?: string; span?: number; merge?: 'start' | 'on'; xml?: string }
export const cell = (c: string | CellSpec): string => {
  const s = typeof c === 'string' ? { t: c } : c;
  const pr = `${s.span ? `<w:gridSpan w:val="${s.span}"/>` : ''}${s.merge ? (s.merge === 'start' ? '<w:vMerge w:val="restart"/>' : '<w:vMerge/>') : ''}`;
  return `<w:tc><w:tcPr>${pr}</w:tcPr>${s.xml ?? (s.t ?? '').split('\n').map((t) => p(t, '<w:rFonts w:eastAsia="仿宋"/><w:sz w:val="24"/>')).join('')}</w:tc>`;
};
export const table = (rows: (string | CellSpec)[][]): string => `<w:tbl><w:tblPr/>${rows.map((r) => `<w:tr>${r.map(cell).join('')}</w:tr>`).join('')}</w:tbl>`;
export async function docx(body: string, styles = ''): Promise<Uint8Array> {
  const parts = await Promise.all([
    makePart('[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
    makePart('_rels/.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
    makePart('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${body}<w:sectPr/></w:body></w:document>`),
    ...(styles ? [makePart('word/styles.xml', `<w:styles ${NS}>${styles}</w:styles>`)] : []),
  ]);
  return closeZip(parts, []);
}
