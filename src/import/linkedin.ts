// The copy of their own data LinkedIn gives an applicant ("Get a copy of your data"): a zip of tables. The ones about
// the resume are put into JSON Resume's shape, which the reader beside this one turns into a resume. Messages,
// connections and everything else in the zip are never unpacked.
import { parseCsv } from '../tracker/csv';
import { JSON_RESUME_SCHEMA } from './jsonResume';
import { isZip, textsIn } from './unzip';

const TABLES = ['Profile', 'Positions', 'Education', 'Skills', 'Certifications', 'Languages', 'Projects', 'Honors', 'Volunteering', 'Publications', 'Courses', 'Email Addresses', 'PhoneNumbers', 'Phone Numbers'] as const;
const wanted = (name: string): boolean => TABLES.some((t) => name === `${t}.csv`);

type Row = (column: string) => string;

/** The rows by column name. A table may start with a few lines of notes. */
function rowsOf(text: string | undefined, key: string): Row[] {
  if (!text) return [];
  const table = parseCsv(text);
  const top = table.findIndex((r) => r.some((c) => c.trim().toLowerCase() === key.toLowerCase()));
  if (top === -1) return [];
  const head = table[top]!.map((c) => c.trim().toLowerCase());
  return table.slice(top + 1).map((r) => (column) => (r[head.indexOf(column.toLowerCase())] ?? '').trim());
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** "Mar 2024" as 2024-03. A bare year stays one, for the reader to leave out and count. */
function dateOf(text: string): string {
  const named = /^([A-Za-z]{3})[a-z]*\.?\s+(?:\d{1,2},?\s+)?(\d{4})$/.exec(text);
  const month = named ? MONTHS.indexOf(named[1]!.toLowerCase()) : -1;
  if (named && month >= 0) return `${named[2]}-${String(month + 1).padStart(2, '0')}`;
  const zh = /^(\d{4})\s*年\s*(\d{1,2})\s*月/.exec(text);
  if (zh) return `${zh[1]}-${zh[2]!.padStart(2, '0')}`;
  const slashed = /^(\d{4})[/-](\d{1,2})(?:[/-]\d{1,2})?$/.exec(text);
  if (slashed) return `${slashed[1]}-${slashed[2]!.padStart(2, '0')}`;
  return /^\d{4}$/.test(text) ? text : '';
}

const FLUENCY: readonly [RegExp, string][] = [
  [/native|bilingual|母语/i, 'Native speaker'],
  [/full professional|完全专业/i, 'Fluent'],
  [/professional working|专业工作/i, 'Professional proficiency'],
  [/limited working|有限/i, 'Intermediate'],
  [/elementary|初级|入门/i, 'Basic'],
];

function toJson(files: ReadonlyMap<string, string>): Record<string, unknown> | null {
  const rows = (table: (typeof TABLES)[number], key: string) => rowsOf(files.get(`${table}.csv`), key);
  const me = rows('Profile', 'First Name')[0];
  const positions = rows('Positions', 'Company Name');
  const education = rows('Education', 'School Name');
  if (!me && positions.length === 0 && education.length === 0) return null;
  const emails = rows('Email Addresses', 'Email Address');
  const email = emails.find((r) => /^yes$/i.test(r('Primary'))) ?? emails[0];
  const phone = [...rows('PhoneNumbers', 'Number'), ...rows('Phone Numbers', 'Number')][0];
  const courses = rows('Courses', 'Name').map((r) => r('Name')).filter(Boolean);
  const period = (r: Row, from = 'Started On', to = 'Finished On') => ({ startDate: dateOf(r(from)), endDate: dateOf(r(to)) });
  // "WEBSITE:https://…" in a list in brackets.
  const site = /https?:\/\/[^\s,\]]+/.exec(me?.('Websites') ?? '')?.[0] ?? '';
  const han = /\p{Script=Han}/u.test(`${me?.('First Name') ?? ''}${me?.('Last Name') ?? ''}`);
  return {
    $schema: JSON_RESUME_SCHEMA,
    basics: {
      name: me ? (han ? `${me('Last Name')}${me('First Name')}` : [me('First Name'), me('Last Name')].filter(Boolean).join(' ')) : '',
      summary: me?.('Summary') ?? '',
      email: email?.('Email Address') ?? '',
      phone: phone?.('Number') ?? '',
      url: site,
    },
    work: positions.map((r) => ({ name: r('Company Name'), position: r('Title'), location: r('Location'), ...period(r), summary: r('Description') })),
    education: education.map((r, i) => {
      // "Bachelor of Science - BS, Computer Science": the field, when there is one, comes after the comma.
      const [degree = '', ...field] = r('Degree Name').split(/,\s*/);
      return { institution: r('School Name'), studyType: degree, area: field.join(', '), ...period(r, 'Start Date', 'End Date'), courses: i === 0 ? courses : [] };
    }),
    skills: rows('Skills', 'Name').map((r) => ({ name: r('Name') })),
    certificates: rows('Certifications', 'Name').map((r) => ({ name: r('Name'), issuer: r('Authority'), date: dateOf(r('Started On')) })),
    languages: rows('Languages', 'Name').map((r) => ({ language: r('Name'), fluency: FLUENCY.find(([re]) => re.test(r('Proficiency')))?.[1] ?? r('Proficiency') })),
    projects: rows('Projects', 'Title').map((r) => ({ name: r('Title'), description: r('Description'), url: r('Url'), ...period(r) })),
    awards: rows('Honors', 'Title').map((r) => ({ title: r('Title'), summary: r('Description'), date: dateOf(r('Issued On')) })),
    volunteer: rows('Volunteering', 'Company Name').map((r) => ({ organization: r('Company Name'), position: r('Role'), ...period(r), summary: r('Description') })),
    publications: rows('Publications', 'Name').map((r) => ({ name: r('Name'), publisher: r('Publisher'), releaseDate: dateOf(r('Published On')), url: r('Url'), summary: r('Description') })),
  };
}

/** Null: not a zip. An empty string: a zip, but not LinkedIn's or without the tables about a resume. */
export async function linkedInText(bytes: Uint8Array): Promise<string | null> {
  if (!isZip(bytes)) return null;
  try {
    const json = toJson(await textsIn(bytes, wanted));
    return json ? JSON.stringify(json) : '';
  } catch {
    return '';
  }
}
