// A chosen file to lines, in the options page only. The parsers load when a file is chosen, and everything stays local:
// the font tables pdf.js needs for Chinese come with the extension, and nothing is fetched from anywhere else.
import { browser } from 'wxt/browser';
import { extractDocx, type DocxToHtml } from './extract/docx';
import { extractPdf, type PdfLoader } from './extract/pdf';
import { fileTextOf, isPlainFile, readPlainFile, type FileText } from './fileText';
import { MAX_FILE_BYTES, type ExtractResult } from './extract/types';
import { usePdf, type PdfFormLoader, type WithPdf } from '../wordForm';
import './pdfCompat';

/** Inside the extension package, written there at build time (see wxt.config.ts). */
export const PDF_ASSET_DIR = 'pdfjs';

async function loadPdfjs(): Promise<{ getDocument: unknown; cMapUrl: string }> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = browser.runtime.getURL(`/${PDF_ASSET_DIR}/pdf.worker.min.mjs` as '/');
  return { getDocument: pdfjs.getDocument, cMapUrl: browser.runtime.getURL(`/${PDF_ASSET_DIR}/cmaps/` as '/') };
}

async function readPdf(data: Uint8Array): Promise<ExtractResult> {
  const { getDocument, cMapUrl } = await loadPdfjs();
  return extractPdf(data, getDocument as PdfLoader, cMapUrl);
}

/** A PDF form, opened to be read or filled. */
export const withPdf: WithPdf = async (data, use) => {
  const { getDocument, cMapUrl } = await loadPdfjs();
  return usePdf(getDocument as PdfFormLoader, data, use, cMapUrl);
};

async function readDocx(data: Uint8Array): Promise<ExtractResult> {
  const { default: mammoth } = await import('mammoth/mammoth.browser.min.js');
  return extractDocx(data, mammoth.convertToHtml as DocxToHtml);
}

/** Any document as text, for the boxes that take a job description. */
export const readFileText = async (file: File): Promise<FileText> => (isPlainFile(file) ? readPlainFile(file) : fileTextOf(await readResumeFile(file)));

export async function readResumeFile(file: File): Promise<ExtractResult> {
  if (file.size > MAX_FILE_BYTES) return { ok: false, reason: 'too_large' };
  const name = file.name.toLowerCase();
  if (!name.endsWith('.pdf') && !name.endsWith('.docx')) return { ok: false, reason: 'unsupported' };
  try {
    const data = new Uint8Array(await file.arrayBuffer());
    return name.endsWith('.pdf') ? await readPdf(data) : await readDocx(data);
  } catch {
    return { ok: false, reason: 'failed' };
  }
}
