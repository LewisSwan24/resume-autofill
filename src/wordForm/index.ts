// A Word or Excel form from the file somebody sent to the file to send back: open, answer, look over, save. Nothing leaves the device.
import { addRun, isW, kid, lettersOf, tick, useStyles, writeOver } from './paragraph';
import { MAX_ADDED, canGrow, growList } from './grow';
import { putPhoto, type FormPhoto } from './photo';
import { stampsFor } from './flatDraw';
import { drawnFor, readFlatPdf, type FlatForm } from './flatPdf';
import { readPdfForm, writePdfForm, type WithPdf } from './pdf';
import { parseXml, readForm, type FormBox, type WordForm } from './read';
import { isSheetFile, readSheets, wordsBefore, writeSheets, type SheetForm } from './sheet';
import { NotAZip, closeZip, makePart, openZip, textOf, type ZipPart } from './zip';

export { answersFor, type BoxAnswer } from './values';
export { formRows } from './copy';
export type { WordForm } from './read';
export type { FormPhoto } from './photo';
export { usePdf, type PdfFormLoader, type WithPdf } from './pdf';

const DOCUMENT = 'word/document.xml';
const STYLES = 'word/styles.xml';

export interface OpenForm {
  /** A PDF as it came, instead of what a Word or Excel file is made of. */
  pdf?: { bytes: Uint8Array; with: WithPdf; /** Made to be printed: where on the page each answer goes. */ flat?: FlatForm };
  parts: ZipPart[];
  /** The text of a Word file; an Excel one is laid out anew each time. */
  xml: string | null;
  form: WordForm;
}

/** A form in Excel, with the lists its cells let you choose from. */
function readSheetForm(sheets: SheetForm): WordForm {
  const form = readForm(sheets.doc);
  for (const box of form.boxes) {
    const options = box.place.kind === 'cell' ? sheets.choices.get(box.place.cell) : undefined;
    if (options) box.options = options;
  }
  // A picture in a sheet hangs over the cells instead of sitting in one, and is left to the applicant.
  delete form.photo;
  return form;
}

/** The document with its styles at hand. */
async function documentOf(parts: readonly ZipPart[], xml: string): Promise<Document | null> {
  const doc = parseXml(xml);
  const styles = parts.find((p) => p.name === STYLES);
  if (doc && styles) useStyles(doc, parseXml(await textOf(styles)));
  return doc;
}

export const formKind = (open: OpenForm): 'docx' | 'xlsx' | 'pdf' => (open.pdf ? 'pdf' : open.xml === null ? 'xlsx' : 'docx');

/** Whether there is room for an answer. Only a page made to be printed can run out of it. */
export function hasRoom({ pdf, form }: OpenForm, id: string, value: string): boolean {
  const mark = pdf?.flat?.marks.get(id);
  return !mark || !value.trim() || drawnFor(mark, value.trim(), form.boxes.find((b) => b.id === id)?.options) !== null;
}

export type FormProblem = 'not_docx' | 'old_doc' | 'no_boxes' | 'flat_pdf' | 'locked_pdf';

export const isPdf = (b: Uint8Array): boolean => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46;

/** The old .doc and .xls start with these bytes. */
const isOldDoc = (b: Uint8Array): boolean => b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11;

async function openPdf(bytes: Uint8Array, withPdf: WithPdf): Promise<OpenForm | { problem: FormProblem }> {
  try {
    const form = await withPdf(bytes, readPdfForm);
    if (!form) {
      const flat = await withPdf(bytes, readFlatPdf);
      return flat && flat.form.boxes.length > 0 ? { pdf: { bytes, with: withPdf, flat }, parts: [], xml: null, form: flat.form } : { problem: 'flat_pdf' };
    }
    return form.boxes.length === 0 ? { problem: 'no_boxes' } : { pdf: { bytes, with: withPdf }, parts: [], xml: null, form };
  } catch (e) {
    return { problem: (e as { name?: string } | null)?.name === 'PasswordException' ? 'locked_pdf' : 'not_docx' };
  }
}

/** Whether a PDF may have boxes to fill; most resumes say at once that they have none. */
export function mayHaveBoxes(bytes: Uint8Array): boolean {
  const text = new TextDecoder('latin1').decode(bytes);
  return isPdf(bytes) && (text.includes('/AcroForm') || text.includes('/ObjStm'));
}

/** Without `withPdf` a PDF is not a form this can open. */
export async function openForm(bytes: Uint8Array, withPdf?: WithPdf): Promise<OpenForm | { problem: FormProblem }> {
  if (withPdf && isPdf(bytes)) return openPdf(bytes, withPdf);
  if (isOldDoc(bytes)) return { problem: 'old_doc' };
  try {
    const parts = openZip(bytes);
    if (isSheetFile(parts)) {
      const form = readSheetForm(await readSheets(parts));
      return form.boxes.length === 0 ? { problem: 'no_boxes' } : { parts, xml: null, form };
    }
    const part = parts.find((p) => p.name === DOCUMENT);
    if (!part) return { problem: 'not_docx' };
    const xml = await textOf(part);
    const doc = await documentOf(parts, xml);
    if (!doc) return { problem: 'not_docx' };
    const form = readForm(doc);
    return form.boxes.length === 0 ? { problem: 'no_boxes' } : { parts, xml, form };
  } catch (e) {
    if (e instanceof NotAZip || e instanceof TypeError || e instanceof RangeError) return { problem: 'not_docx' };
    throw e;
  }
}

const NAME = /^(?:(?:本人|应聘者|中文)?姓名|中文名|(?:full |legal |first |last |family |given )?names?|surname|forenames?)(?:\W|$)/i;

/** Whether a Word file is a form to fill rather than somebody's resume: the name and more are asked for and left empty. */
export const isFormToFill = ({ form }: OpenForm): boolean => form.boxes.length >= 5 && form.blocks.some((b) => b.kind === 'box' && NAME.test(b.box.label));

function put(box: FormBox, value: string): void {
  const { place } = box;
  if (place.kind === 'ticks') {
    const at = box.options!.indexOf(value);
    if (at >= 0) tick(place.options[at]!.p, place.options[at]!.at);
    return;
  }
  if (place.kind === 'field') return;
  if (place.kind === 'range') return writeOver(place.p, place.start, place.end, value);
  const paragraphs = [...place.cell.getElementsByTagNameNS('*', 'p')].filter((p) => isW(p, 'p'));
  const p = paragraphs[0];
  if (!p) return;
  // Grey "click here" goes with its style, or the answer would be grey as well.
  for (const sdt of place.cell.getElementsByTagNameNS('*', 'showingPlcHdr')) sdt.remove();
  for (const style of [...p.getElementsByTagNameNS('*', 'rStyle')]) style.remove();
  const letters = lettersOf(p);
  if (letters.length > 0) writeOver(p, 0, letters.length, value);
  else addRun(p, value, kid(kid(p, 'pPr') ?? p, 'rPr'));
}

/** The document as the text of the file, under the first line it came with. */
function xmlOf(doc: Document, before: string): string {
  const head = /^\s*<\?xml[^>]*\?>/.exec(before)?.[0] ?? '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  return `${head}${new XMLSerializer().serializeToString(doc).replace(/^\s*<\?xml[^>]*\?>/, '')}`;
}

/** Whether lines can be added to the list a box begins. Only in Word, where the form simply grows. */
export const canAddLines = (open: OpenForm, id: string, count: number): boolean => open.xml !== null && count <= MAX_ADDED && canGrow(open.form, id);

/** The form with more lines in one of its lists. `moved` gives the new id of a box. Null when that would upset the form. */
export async function addLines(open: OpenForm, id: string, count: number): Promise<{ open: OpenForm; moved: (id: string) => string } | null> {
  if (open.xml === null) return null;
  const doc = await documentOf(open.parts, open.xml);
  const grown = doc && growList(doc, id, count);
  return grown ? { open: { ...open, xml: xmlOf(doc, open.xml), form: grown.form }, moved: grown.moved } : null;
}

/** The form as it stands, with the lines added to it and no answers. */
export async function formBytes(open: OpenForm): Promise<Uint8Array> {
  if (open.pdf) return open.pdf.bytes;
  return closeZip(open.parts, open.xml === null ? [] : [await makePart(DOCUMENT, open.xml)]);
}

/** The file again, with an answer in every box that has one, and the photo where the form wants it. */
export async function writeForm(open: OpenForm, values: ReadonlyMap<string, string>, photo?: FormPhoto | null): Promise<Uint8Array> {
  const flat = open.pdf?.flat;
  if (open.pdf && flat) {
    const stamps = stampsFor(flat, open.form.boxes, values);
    return open.pdf.with(open.pdf.bytes, async (doc) => {
      for (const [name, stamp] of stamps) doc.annotationStorage.setValue(name, stamp);
      return new Uint8Array(await doc.saveDocument());
    });
  }
  if (open.pdf) return open.pdf.with(open.pdf.bytes, (doc) => writePdfForm(doc, open.form, values));
  const sheets = open.xml === null ? await readSheets(open.parts) : null;
  const doc = sheets?.doc ?? (await documentOf(open.parts, open.xml!))!;
  const { boxes, photo: place } = sheets ? readSheetForm(sheets) : readForm(doc);
  const before = sheets ? wordsBefore(sheets) : [];
  // From the end back: writing in a line moves what stands after it, and ticks count their place in the line.
  for (const box of [...boxes].reverse()) {
    const value = values.get(box.id)?.trim();
    if (value) put(box, value);
  }
  if (sheets) return closeZip(open.parts, await writeSheets(open.parts, sheets, before));
  const more = photo && place ? await putPhoto(open.parts, place, photo) : [];
  return closeZip(open.parts, [await makePart(DOCUMENT, xmlOf(doc, open.xml!)), ...more]);
}
