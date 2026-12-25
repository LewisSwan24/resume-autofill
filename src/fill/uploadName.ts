// The name a resume file goes up under. A recruiter sees that name, and many ask for one ("姓名-学校-岗位"), while the
// stored file is called whatever it was. The stored one keeps its name.
import type { FileData } from '../drivers/types';
import type { Resume } from '../schema';
import { resumeFullName } from '../templates/presets';

export const UPLOAD_NAME_TOKENS = ['name', 'school', 'major', 'degree', 'role', 'phone'] as const;
export type UploadNameToken = (typeof UPLOAD_NAME_TOKENS)[number];

const DEGREE = {
  zh: { high_school: '高中', associate: '大专', bachelor: '本科', master: '硕士', phd: '博士' },
  en: { high_school: 'High school', associate: 'Associate', bachelor: 'Bachelor', master: 'Master', phd: 'PhD' },
} as const;

function valueOf(token: string, resume: Resume): string {
  // The latest school: one still going on, or the last to end.
  const last = [...resume.education].sort((a, b) => Number(b.current) - Number(a.current) || (b.endDate ?? '').localeCompare(a.endDate ?? ''))[0];
  switch (token) {
    case 'name':
      return resumeFullName(resume);
    case 'school':
      return last?.school ?? '';
    case 'major':
      return last?.major ?? '';
    case 'degree':
      return last?.degree ? ((DEGREE[resume.locale === 'zh-CN' ? 'zh' : 'en'] as Record<string, string>)[last.degree] ?? '') : '';
    case 'role':
      return resume.variantMeta?.targetRole?.trim() || resume.jobIntention.positions[0] || '';
    case 'phone':
      return resume.contact.phone;
    default:
      return '';
  }
}

/** The pattern with the resume's words in it; a part the resume lacks goes with the mark before it. Empty when nothing is left. */
export function uploadName(pattern: string, resume: Resume): string {
  const filled = pattern.replace(/\{\{\s*([a-z]+)\s*\}\}/gi, (_, token: string) => valueOf(token.toLowerCase(), resume).trim() || '\u0000');
  return filled
    .replace(/[-_\s+·]*\u0000/g, '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[-_\s+·.]+|[-_\s+·.]+$/g, '')
    .slice(0, 120);
}

/** The same files, the resume's own under its new name. */
export function withUploadName(files: Record<string, FileData>, resume: Resume, pattern: string | undefined): Record<string, FileData> {
  const id = resume.attachments.resumeFileId;
  const file = id ? files[id] : undefined;
  if (!id || !file || !pattern) return files;
  const name = uploadName(pattern, resume);
  const extension = /\.[A-Za-z0-9]{1,5}$/.exec(file.name)?.[0] ?? '.pdf';
  return name ? { ...files, [id]: { ...file, name: `${name}${extension}` } } : files;
}
