// What the extractors hand to the parser: lines of text in reading order, each keeping where it came from.

export interface TextLine {
  /** The whole line. */
  text: string;
  /** The stretches of the line with a wide gap between them: a company on the left, its dates on the right. */
  cells: string[];
  /** Page, from 1. A Word document has no pages and says 1. */
  page: number;
  /** Size of the largest text on the line, in points. Zero when the format does not say. */
  fontSize: number;
  /** The words the line starts with, when they are set larger than the rest of it: a project's name before its tagline. */
  lead?: string;
  /** Two cells, the first in a font of its own: a name or a label, and what is said about it. */
  labelled?: boolean;
}

export type ExtractFailure =
  /** The file needs a password. The extension never asks for one. */
  | 'encrypted'
  /** No text to read: most likely a scan. */
  | 'no_text'
  /** The old Word format, or something else that is not a resume file we can read. */
  | 'unsupported'
  | 'too_large'
  | 'failed';

export type ExtractResult = { ok: true; lines: TextLine[]; pages: number } | { ok: false; reason: ExtractFailure };

/** Same limit as an attachment. */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
