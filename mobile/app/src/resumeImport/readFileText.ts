// A chosen file as plain text, for the boxes that take a job description. The PDF and Word libraries load on first use.
import { isPlainFile, readPlainFile, type FileText } from '../../../../src/import/fileText';

export async function readFileText(file: File): Promise<FileText> {
  if (isPlainFile(file)) return readPlainFile(file);
  const [bytes, { readText }] = await Promise.all([file.arrayBuffer(), import('./reader')]);
  return readText({ name: file.name, mimeType: file.type, bytes: new Uint8Array(bytes), source: 'picker' });
}
