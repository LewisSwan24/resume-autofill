// The resume file that goes with an application against the answers the forms get: an old number in the PDF, a job that
// ends in another month, a school only one of them has. Also what a program that reads the file can make out. The file is
// read on this device. Pure.
import { parseResume } from '../import/parse';
import type { TextLine } from '../import/extract/types';
import type { Resume } from '../schema';
import { samePlace } from './workNotes';

export type FileSlipKind =
  /** Both say something, and not the same. */
  | 'phone' | 'email' | 'name' | 'start' | 'end' | 'stillThere' | 'position' | 'major' | 'gpa'
  /** On one side only. */
  | 'noPhone' | 'noEmail' | 'notInFile' | 'notInResume'
  /** About the file alone. */
  | 'garbled' | 'little' | 'idNumber' | 'otherLanguage';

export interface FileSlip {
  kind: FileSlipKind;
  /** The job or school it is about. */
  about: string;
  file: string;
  resume: string;
}

export interface FileReading {
  slips: FileSlip[];
  /** What was made out: name, phone, e-mail, and how many schools, jobs and projects. */
  read: { name: string; phone: string; email: string; schools: number; jobs: number; projects: number };
}

const linesOf = (text: string): TextLine[] =>
  text
    .split('\n')
    .filter((l) => l.trim())
    .map((l) => ({ text: l, cells: l.split(/\s{2,}|\t+/).map((c) => c.trim()).filter(Boolean), page: 1, fontSize: 0 }));

const tight = (s: string): string => s.normalize('NFKC').toLowerCase().replace(/[\s\p{P}]+/gu, '');
const digits = (s: string): string => s.replace(/\D/g, '');
/** One of them may carry the code of the country, or the zero that stands for it. */
const sameNumber = (a: string, b: string): boolean => {
  const [x, y] = [digits(a).replace(/^0+/, ''), digits(b).replace(/^0+/, '')];
  return x === y || (Math.min(x.length, y.length) >= 8 && (x.endsWith(y) || y.endsWith(x)));
};
const month = (date: string): string => date.slice(0, 7);
/** A file that gives a year alone is read as its first or last month, and says nothing about the month. */
const sameMonth = (file: string, own: string, end: boolean): boolean =>
  month(file) === month(own) || (file.slice(0, 4) === own.slice(0, 4) && file.slice(5, 7) === (end ? '12' : '01'));

/** Letters with no meaning outside the file's own font: a program reads them as signs. */
const BROKEN = /[\uFFFD\uE000-\uF8FF]/g;
const ID_NUMBER = /(?<!\d)\d{6}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx](?!\d)/;
const LITTLE = 150;

type Row = Record<string, string>;
function rowsOf(fields: readonly { path: string; value: string }[], module: string): Row[] {
  const rows = new Map<string, Row>();
  for (const f of fields) {
    const [m, n, key] = f.path.split('.');
    if (m !== module || n === undefined || key === undefined) continue;
    rows.set(n, { ...rows.get(n), [key]: f.value });
  }
  return [...rows.values()];
}

/** `resume` comes with what it inherits. */
export function checkFile(text: string, resume: Resume): FileReading {
  const { fields, locale } = parseResume(linesOf(text));
  const value = (path: string): string => fields.find((f) => f.path === path)?.value ?? '';
  const all = tight(text);
  const slips: FileSlip[] = [];
  const add = (kind: FileSlipKind, about = '', file = '', own = ''): void => void slips.push({ kind, about, file, resume: own });
  const inFile = (word: string): boolean => tight(word) !== '' && all.includes(tight(word));

  const broken = (text.match(BROKEN) ?? []).length;
  if (broken > 5 && broken * 50 > text.length) add('garbled');
  if (all.length < LITTLE) add('little');
  if (ID_NUMBER.test(text)) add('idNumber');

  const own = resume.contact;
  const name = value('basics.familyName') && value('basics.givenName') ? (/\p{Script=Han}/u.test(value('basics.familyName')) ? `${value('basics.familyName')}${value('basics.givenName')}` : `${value('basics.givenName')} ${value('basics.familyName')}`) : value('name');
  const { familyName, givenName } = resume.basics;
  if (own.email) {
    if (!text.toLowerCase().replace(/\s+/g, '').includes(own.email.toLowerCase())) value('contact.email') ? add('email', '', value('contact.email'), own.email) : add('noEmail', '', '', own.email);
  }
  if (own.phone) {
    const numbers = [...text.matchAll(/\+?\d[\d\s()-]{6,18}\d/g)].map((m) => m[0]);
    if (!numbers.some((n) => sameNumber(n, own.phone) || digits(n).includes(digits(own.phone).replace(/^0/, '')))) value('contact.phone') ? add('phone', '', value('contact.phone'), own.phone) : add('noPhone', '', '', own.phone);
  }

  const read = {
    name,
    phone: value('contact.phone'),
    email: value('contact.email'),
    schools: rowsOf(fields, 'education').filter((r) => r.school).length,
    jobs: rowsOf(fields, 'work').filter((r) => r.company).length,
    projects: rowsOf(fields, 'projects').filter((r) => r.name).length,
  };
  // The Chinese file beside the English answers has the same facts in other words.
  if (locale !== resume.locale) return { slips: [...slips, { kind: 'otherLanguage', about: '', file: '', resume: '' }], read };
  if (name && familyName && givenName && !inFile(familyName + givenName) && !inFile(givenName + familyName)) add('name', '', name, /\p{Script=Han}/u.test(familyName) ? familyName + givenName : `${givenName} ${familyName}`);

  const against = (rows: Row[], label: 'company' | 'school', mine: readonly { names: string[]; startDate: string | null; endDate: string | null; current: boolean; said: [FileSlipKind, string, string][] }[]): void => {
    const free = new Set(rows.filter((r) => r[label]));
    const months = (a: string, b: string | null): number => (b ? Math.abs(Number(a.slice(0, 4)) * 12 + Number(a.slice(5, 7)) - Number(b.slice(0, 4)) * 12 - Number(b.slice(5, 7))) : 999);
    for (const entry of mine) {
      const names = entry.names.filter(Boolean);
      if (names.length === 0) continue;
      // Two jobs at one company: the one that starts nearest.
      const row = [...free].filter((r) => names.some((n) => samePlace(n, r[label]!))).sort((a, b) => months(a.startDate ?? '9999-01', entry.startDate) - months(b.startDate ?? '9999-01', entry.startDate))[0];
      if (!row) {
        if (!names.some(inFile)) add('notInFile', names[0]!);
        continue;
      }
      free.delete(row);
      if (row.startDate && entry.startDate && !sameMonth(row.startDate, entry.startDate, false)) add('start', names[0]!, month(row.startDate), month(entry.startDate));
      const goesOn = row.current === 'true';
      if (goesOn && !entry.current && entry.endDate && label === 'company') add('stillThere', names[0]!, '', month(entry.endDate));
      else if (row.endDate && entry.endDate && !entry.current && !sameMonth(row.endDate, entry.endDate, true)) add('end', names[0]!, month(row.endDate), month(entry.endDate));
      else if (row.endDate && entry.current && label === 'company') add('stillThere', names[0]!, month(row.endDate), '');
      for (const [kind, key, said] of entry.said) {
        const theirs = row[key];
        // One of the two is often the shorter way of saying it.
        if (theirs && said && !tight(theirs).includes(tight(said)) && !tight(said).includes(tight(theirs)) && !inFile(said)) add(kind, names[0]!, theirs, said);
      }
    }
    for (const row of free) if (!mine.some((e) => e.names.some((n) => n && samePlace(n, row[label]!)))) add('notInResume', row[label]!);
  };
  against(
    rowsOf(fields, 'education'),
    'school',
    resume.education.map((e) => ({ names: [e.school, e.schoolEn], startDate: e.startDate, endDate: e.endDate, current: e.current, said: [['major', 'major', e.major], ['gpa', 'gpa', e.gpa]] })),
  );
  against(
    rowsOf(fields, 'work'),
    'company',
    resume.work.map((w) => ({ names: [w.company], startDate: w.startDate, endDate: w.endDate, current: w.current, said: [['position', 'position', w.position]] })),
  );
  return { slips, read };
}

const OF_ANOTHER_VERSION: ReadonlySet<FileSlipKind> = new Set(['phone', 'email', 'name', 'start', 'end', 'stillThere', 'position', 'major', 'gpa']);

/**
 * What shows that the file is not the resume the form was filled from: something they both say differently, or a latest
 * job or school that is not in the file. Older ones left out of a short resume are the applicant's choice.
 */
export function otherVersion(text: string, resume: Resume): FileSlip[] {
  const latest = [
    [...resume.work].sort((a, b) => b.startDate.localeCompare(a.startDate))[0]?.company,
    [...resume.education].sort((a, b) => b.startDate.localeCompare(a.startDate))[0]?.school,
  ].filter((n): n is string => !!n?.trim());
  return checkFile(text, resume).slips.filter((s) => OF_ANOTHER_VERSION.has(s.kind) || (s.kind === 'notInFile' && latest.some((n) => s.about.includes(n))));
}
