// The PDF reader's worker as both apps ship it: src/import/pdfCompat.ts, then pdf.js's legacy worker. One file, because
// the worker is loaded by its address and must have the addition before its first line runs.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const COMPAT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'import', 'pdfCompat.ts');

/** `pdfjsRoot`: the pdfjs-dist package's folder. */
export function pdfWorkerSource(pdfjsRoot: string): string {
  return `${readFileSync(COMPAT, 'utf8')}\n${readFileSync(path.join(pdfjsRoot, 'legacy', 'build', 'pdf.worker.min.mjs'), 'utf8')}`;
}
