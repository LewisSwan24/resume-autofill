// Made-up Excel forms, written as the markup Excel writes. Style 1 has borders, 2 borders and white letters, 3 none, 4 and 5 white in other ways, 6 a format that shows no words.
import { closeZip, makePart } from '../../../src/wordForm/zip';

const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const STYLES = `<styleSheet ${NS}><numFmts count="1"><numFmt numFmtId="170" formatCode="0;-0;0;&quot; &quot;"/></numFmts><fonts count="4"><font><sz val="11"/></font><font><color rgb="FFFFFFFF"/><sz val="11"/></font><font><color indexed="9"/></font><font><color theme="0" tint="-0.05"/></font></fonts><fills count="1"><fill><patternFill patternType="none"/></fill></fills>
<borders count="2"><border><left/><right/></border><border><left style="thin"/><right style="thin"/></border></borders>
<cellXfs count="7"><xf fontId="0" fillId="0" borderId="0"/><xf fontId="0" fillId="0" borderId="1"/><xf fontId="1" fillId="0" borderId="1"/><xf fontId="0" fillId="0" borderId="0"/><xf fontId="2" fillId="0" borderId="1"/><xf fontId="3" fillId="0" borderId="1"/><xf fontId="0" fillId="0" borderId="1" numFmtId="170"/></cellXfs></styleSheet>`;

export interface SheetSpec {
  name?: string;
  hidden?: boolean;
  /** Rows of cells, from A1. `null`: nothing there. `{ t, s, f }`: another style, a formula. */
  rows: (string | null | { t?: string; s?: number; f?: string })[][];
  merges?: string[];
  lists?: Record<string, string>;
  hiddenRows?: number[];
  /** Heights in points, by row. */
  heights?: Record<number, number>;
}

export async function xlsx(...sheets: SheetSpec[]): Promise<Uint8Array> {
  const strings: string[] = [];
  const parts = sheets.map((s, i) => {
    const rows = s.rows.map((row, r) => {
      const cells = row.map((c, k) => {
        if (c === null) return '';
        const spec = typeof c === 'string' ? { t: c } : c;
        const at = `r="${String.fromCharCode(65 + k)}${r + 1}" s="${('s' in spec && spec.s) || 1}"`;
        if ('f' in spec && spec.f) return `<c ${at}><f>${spec.f}</f></c>`;
        return spec.t ? `<c ${at} t="s"><v>${strings.push(spec.t) - 1}</v></c>` : `<c ${at}/>`;
      });
      return `<row r="${r + 1}"${s.hiddenRows?.includes(r + 1) ? ' hidden="1"' : ''}${s.heights?.[r + 1] !== undefined ? ` ht="${s.heights[r + 1]}" customHeight="1"` : ''}>${cells.join('')}</row>`;
    });
    const lists = Object.entries(s.lists ?? {}).map(([ref, from]) => `<dataValidation type="list" sqref="${ref}"><formula1>${esc(from)}</formula1></dataValidation>`);
    const merges = (s.merges ?? []).map((m) => `<mergeCell ref="${m}"/>`);
    return makePart(`xl/worksheets/sheet${i + 1}.xml`, `<?xml version="1.0"?><worksheet ${NS}><sheetData>${rows.join('')}</sheetData>${merges.length ? `<mergeCells>${merges.join('')}</mergeCells>` : ''}${lists.length ? `<dataValidations>${lists.join('')}</dataValidations>` : ''}</worksheet>`);
  });
  const list = sheets.map((s, i) => `<sheet name="${s.name ?? `Sheet${i + 1}`}" sheetId="${i + 1}"${s.hidden ? ' state="hidden"' : ''} r:id="rId${i + 1}"/>`);
  const rels = sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).concat(['styles', 'sharedStrings'].map((n) => `<Relationship Id="${n}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${n}" Target="${n}.xml"/>`));
  const done = await Promise.all(parts);
  return closeZip([
    await makePart('[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'),
    await makePart('xl/workbook.xml', `<workbook ${NS}><sheets>${list.join('')}</sheets></workbook>`),
    await makePart('xl/_rels/workbook.xml.rels', `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>`),
    await makePart('xl/styles.xml', STYLES),
    await makePart('xl/sharedStrings.xml', `<sst ${NS}>${strings.map((t) => `<si><t xml:space="preserve">${esc(t)}</t></si>`).join('')}</sst>`),
    ...done,
  ], []);
}
