// Everything one application needs, in one place: the resume it was made with, the letter, the papers asked for and the
// answers kept. Which of them go in is ticked by the applicant. Pure but for the documents it draws.
import type { Resume } from '../schema';
import { papersOf, type PaperId } from '../tailor/conditions';
import type { ApplicationRecord } from '../tracker/schema';
import { sentText } from '../tracker/sent';
import { uploadName } from '../fill/uploadName';
import type { ZipFile } from './zip';

type Slot = keyof Resume['attachments'];
export type PackPart = { kind: 'resume' } | { kind: 'letter' } | { kind: 'answers' } | { kind: 'file'; slot: Slot; fileId: string; paper: PackPaper };
/** The attachment slots by the names JobAsks gives them. */
export type PackPaper = Extract<PaperId, 'transcript' | 'portfolio' | 'coverLetter' | 'diploma' | 'languageCert' | 'photo'> | 'resumeFile' | 'certificates';

export interface PackOffer {
  key: string;
  part: PackPart;
  /** The job asks for it, or it is what every application sends. */
  wanted: boolean;
}

const SLOTS: readonly [Slot, PackPaper][] = [
  ['resumeFileId', 'resumeFile'],
  ['transcriptFileId', 'transcript'],
  ['portfolioFileId', 'portfolio'],
  ['coverLetterFileId', 'coverLetter'],
  ['diplomaFileId', 'diploma'],
  ['languageCertFileId', 'languageCert'],
  ['certificatesFileId', 'certificates'],
  ['photoFileId', 'photo'],
];

export function packOffers(record: ApplicationRecord, resume: Resume): PackOffer[] {
  const asked = new Set<string>(papersOf(record.job?.text ?? '', resume).map((p) => p.id));
  const uploaded = resume.attachments.resumeFileId;
  const out: PackOffer[] = [{ key: 'resume', part: { kind: 'resume' }, wanted: !uploaded }];
  for (const [slot, paper] of SLOTS) {
    const fileId = resume.attachments[slot];
    if (fileId) out.push({ key: slot, part: { kind: 'file', slot, fileId, paper }, wanted: slot === 'resumeFileId' || asked.has(paper) });
  }
  if (record.letter?.text.trim()) out.push({ key: 'letter', part: { kind: 'letter' }, wanted: true });
  if (record.sent && record.sent.rows.length > 0) out.push({ key: 'answers', part: { kind: 'answers' }, wanted: false });
  return out;
}

export interface PackMakers {
  read: (fileId: string) => Promise<{ name: string; bytes: Uint8Array } | null>;
  resumeDocx: () => Promise<Uint8Array>;
  letterDocx: (text: string) => Promise<Uint8Array>;
  /** What each file is called after the applicant's name: 成绩单, Transcript. */
  word: (part: PackPart) => string;
}

export interface Packed {
  name: string;
  files: ZipFile[];
  /** Ticked, and no longer there. */
  missing: string[];
}

const extensionOf = (name: string): string => /\.[a-z0-9]{1,8}$/i.exec(name)?.[0] ?? '';

export async function packFiles(offers: readonly PackOffer[], record: ApplicationRecord, resume: Resume, make: PackMakers): Promise<Packed> {
  const own = uploadName('{{name}}', resume) || 'resume';
  const role = uploadName([record.company || record.host, record.position].filter(Boolean).join('-'), resume);
  const files: ZipFile[] = [];
  const missing: string[] = [];
  for (const { part } of offers) {
    const word = make.word(part);
    const called = (ext: string) => `${own}-${word}${ext}`;
    if (part.kind === 'resume') files.push({ name: called('.docx'), bytes: await make.resumeDocx() });
    else if (part.kind === 'letter') files.push({ name: called('.docx'), bytes: await make.letterDocx(record.letter?.text ?? '') });
    else if (part.kind === 'answers') files.push({ name: called('.txt'), bytes: new TextEncoder().encode(`\uFEFF${sentText(record.sent?.rows ?? [])}`) });
    else {
      const file = await make.read(part.fileId).catch(() => null);
      if (file) files.push({ name: called(extensionOf(file.name)), bytes: file.bytes });
      else missing.push(word);
    }
  }
  return { name: [own, role].filter(Boolean).join('-').slice(0, 120), files, missing };
}
