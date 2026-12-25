// JSON Resume (jsonresume.org, v1.0.0): an open file format that other resume tools read and write. In: a new resume, with
// what the format does not say left empty. Out: only what the format has a place for, so never an ID number, a birth
// date, family or referees' contact details.
import { OPTION_SYNONYMS } from '../dictionary';
import { normalizeLabel } from '../dictionary/normalize';
import { createResume } from '../editor/mutations';
import { DATE_PATTERN, ResumeSchema, type Locale, type Resume } from '../schema/resume';
import { findPhone } from './parse/contact';
import { degreeIn } from './parse/entries';
import { nameParts } from './parse';

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, max = 4000): string => (typeof v === 'string' ? v.trim().slice(0, max) : typeof v === 'number' ? String(v) : '');
const list = (v: unknown): Json[] => (Array.isArray(v) ? v.filter(isObject).slice(0, 60) : []);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => str(x, 500)).filter(Boolean).slice(0, 60) : []);

export const JSON_RESUME_SCHEMA = 'https://raw.githubusercontent.com/jsonresume/resume-schema/v1.0.0/schema.json';

/** Whether a parsed file is one: it has `basics` or a list of the format, and is not this app's own export. */
export function isJsonResume(raw: unknown): raw is Json {
  if (!isObject(raw) || 'resumes' in raw || 'schemaVersion' in raw) return false;
  if (typeof raw.$schema === 'string' && /jsonresume|resume-schema/i.test(raw.$schema)) return true;
  return isObject(raw.basics) && ['work', 'education', 'skills', 'projects', 'volunteer'].some((k) => Array.isArray(raw[k]) || typeof (raw.basics as Json).name === 'string');
}

export interface JsonResumeRead {
  resume: Resume;
  /** Dates that gave only a year. A month is never made up, so they were left empty. */
  yearsOnly: number;
}

export function readJsonResume(raw: Json, input: { title: string; id?: string; now?: number }): JsonResumeRead {
  let yearsOnly = 0;
  const date = (v: unknown): string => {
    const text = str(v, 40).replace(/T.*$/, '');
    if (DATE_PATTERN.test(text)) return text;
    if (/^\d{4}$/.test(text)) yearsOnly++;
    return '';
  };
  /** A job with a start and no end is still going on, as the format has it. Elsewhere a missing end is only missing. */
  const period = (x: Json, openEnded = false) => {
    const startDate = date(x.startDate);
    const ended = str(x.endDate, 40);
    const current = startDate !== '' && ((ended === '' && openEnded) || /^(?:present|now|current|至今)$/i.test(ended));
    return { startDate, endDate: current ? null : date(ended), current };
  };
  const prose = (x: Json) => [str(x.summary ?? x.description), ...strings(x.highlights).map((h) => `- ${h}`)].filter(Boolean).join('\n');
  const basics = isObject(raw.basics) ? raw.basics : {};
  const place = isObject(basics.location) ? basics.location : {};
  const words = `${str(basics.name)}${str(basics.summary)}${list(raw.work).map((w) => str(w.position)).join('')}`;
  const locale: Locale = /\p{Script=Han}/u.test(words) ? 'zh-CN' : 'en-AU';
  const empty = createResume({ title: input.title, locale, ...(input.id ? { id: input.id } : {}), ...(input.now ? { now: input.now } : {}) });

  const phone = findPhone(str(basics.phone, 60));
  const profiles = list(basics.profiles);
  const profileUrl = (network: RegExp, host: string) => {
    const p = profiles.find((x) => network.test(`${str(x.network)} ${str(x.url)}`));
    return p ? str(p.url, 500) || (str(p.username) ? `https://${host}/${str(p.username)}` : '') : '';
  };
  const code = str(place.countryCode, 2).toUpperCase();
  const country = /^[A-Z]{2}$/.test(code) ? countryName(code, locale) : '';
  const proficiency = (text: string): string | null => {
    const key = normalizeLabel(text);
    if (!key) return null;
    const groups = OPTION_SYNONYMS['proficiency'] ?? {};
    return Object.keys(groups).find((c) => c === key || (groups[c] ?? []).some((s) => normalizeLabel(s) === key)) ?? null;
  };

  const resume = ResumeSchema.parse({
    ...empty,
    basics: { ...empty.basics, ...nameParts(str(basics.name, 120)), currentLocation: str(place.city) ? { city: str(place.city, 80) } : {} },
    contact: {
      ...empty.contact,
      email: str(basics.email, 200),
      ...(phone ? { phoneCountryCode: phone.code, phone: phone.number } : { phone: str(basics.phone, 60) }),
      address: { country, province: str(place.region, 80), city: str(place.city, 80), street: str(place.address, 300), postcode: str(place.postalCode, 20) },
      linkedin: profileUrl(/linkedin/i, 'www.linkedin.com/in'),
      github: profileUrl(/github/i, 'github.com'),
      website: str(basics.url ?? basics.website, 500),
    },
    jobIntention: { ...empty.jobIntention, positions: str(basics.label, 120) ? [str(basics.label, 120)] : [] },
    selfIntroduction: str(basics.summary),
    education: list(raw.education).map((e) => {
      const study = str(e.studyType, 120);
      const [score = '', scale = ''] = str(e.score ?? e.gpa, 40).split(/\s*\/\s*/);
      return { school: str(e.institution, 200), degree: degreeIn(study)?.code ?? null, major: str(e.area, 200), ...period(e), gpa: score, gpaScale: scale, courses: strings(e.courses).join(locale === 'zh-CN' ? '、' : ', ') };
    }),
    work: list(raw.work).map((w) => ({
      kind: /intern|实习/i.test(str(w.position)) ? 'internship' : 'full_time',
      company: str(w.name ?? w.company, 200),
      position: str(w.position, 200),
      city: str(w.location, 80),
      ...period(w, true),
      description: prose(w),
    })),
    projects: list(raw.projects).map((p) => ({ name: str(p.name, 200), role: strings(p.roles).join(', '), ...period(p), description: prose(p), link: str(p.url, 500) })),
    papers: list(raw.publications).map((p) => ({ title: str(p.name, 200), venue: str(p.publisher), date: date(p.releaseDate), link: str(p.url, 500), description: str(p.summary) })),
    campus: list(raw.volunteer).map((v) => ({ organization: str(v.organization, 200), role: str(v.position, 200), ...period(v, true), description: prose(v) })),
    awards: list(raw.awards).map((a) => ({ name: str(a.title, 200), date: date(a.date), issuer: str(a.awarder, 200), description: str(a.summary) })),
    certificates: list(raw.certificates).map((c) => ({ name: str(c.name, 200), date: date(c.date), issuer: str(c.issuer, 200) })),
    // A group of keywords is several skills; the group's own name is a heading then.
    skills: list(raw.skills).flatMap((s) => {
      const keywords = strings(s.keywords);
      return (keywords.length > 0 ? keywords : [str(s.name, 80)]).filter(Boolean).map((name) => ({ name, level: str(s.level, 40) }));
    }),
    languages: list(raw.languages).map((l) => ({ language: str(l.language, 60), proficiency: proficiency(str(l.fluency, 80)), certificate: proficiency(str(l.fluency, 80)) ? '' : str(l.fluency, 80) })),
    hobbies: list(raw.interests)
      .map((i) => [str(i.name, 80), strings(i.keywords).join(', ')].filter(Boolean).join(': '))
      .join(locale === 'zh-CN' ? '、' : '; '),
  });
  return { resume, yearsOnly };
}

const regionNames = (locale: Locale) => {
  try {
    return new Intl.DisplayNames([locale], { type: 'region' });
  } catch {
    return null;
  }
};
function countryName(code: string, locale: Locale): string {
  try {
    return regionNames(locale)?.of(code) ?? '';
  } catch {
    return '';
  }
}
/** AU for 澳大利亚 or Australia; undefined for a name that is no country's. */
function countryCode(name: string): string | undefined {
  const wanted = name.trim().toLowerCase();
  if (!wanted) return undefined;
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (const locale of ['zh-CN', 'en-AU'] as const) {
    const names = regionNames(locale);
    if (!names) return undefined;
    for (const a of letters) {
      for (const b of letters) {
        try {
          const own = names.of(a + b);
          if (own && own !== a + b && own.toLowerCase() === wanted) return a + b;
        } catch {
          /* not a region */
        }
      }
    }
  }
  return undefined;
}

/** Without empty text, lists and objects: a tool that reads the file should not show blank lines. */
function compact(value: unknown): unknown {
  if (Array.isArray(value)) {
    const items = value.map(compact).filter((v) => v !== undefined);
    return items.length > 0 ? items : undefined;
  }
  if (isObject(value)) {
    const entries = Object.entries(value).flatMap(([k, v]) => {
      const kept = compact(v);
      return kept === undefined ? [] : [[k, kept] as const];
    });
    return entries.length > 0 ? Object.fromEntries(entries) : undefined;
  }
  return value === '' || value === null ? undefined : value;
}

const DEGREE_NAMES: Record<string, [zh: string, en: string]> = {
  high_school: ['高中', 'High school'],
  associate: ['大专', 'Associate degree'],
  bachelor: ['本科', 'Bachelor'],
  master: ['硕士', 'Master'],
  phd: ['博士', 'PhD'],
  other: ['', ''],
};
const FLUENCY: Record<string, [zh: string, en: string]> = {
  native: ['母语', 'Native speaker'],
  fluent: ['流利', 'Fluent'],
  proficient: ['熟练', 'Professional proficiency'],
  intermediate: ['中级', 'Intermediate'],
  basic: ['初级', 'Basic'],
};

/** The resume with what it inherits, as a JSON Resume document. */
export function toJsonResume(resume: Resume, name: string): Json {
  const zh = resume.locale === 'zh-CN' ? 0 : 1;
  const { contact: c } = resume;
  const lines = (text: string) => {
    const all = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const highlights = all.filter((l) => /^[-•·*]\s*/.test(l)).map((l) => l.replace(/^[-•·*]\s*/, ''));
    return { summary: all.filter((l) => !/^[-•·*]\s*/.test(l)).join('\n'), highlights };
  };
  const dates = (x: { startDate: string; endDate: string | null; current: boolean }) => ({ startDate: x.startDate, endDate: x.current ? '' : (x.endDate ?? '') });
  const username = (url: string) => /([^/]+)\/?$/.exec(url.split(/[?#]/, 1)[0] ?? '')?.[1] ?? '';
  const profile = (network: string, url: string) => (url ? { network, username: username(url), url } : null);
  const phone = c.phone.trim() ? (c.phone.trim().startsWith('+') || !c.phoneCountryCode ? c.phone.trim() : `${c.phoneCountryCode} ${c.phone.trim().replace(/^0/, '')}`) : '';
  const doc = compact({
    $schema: JSON_RESUME_SCHEMA,
    basics: {
      name,
      label: resume.variantMeta?.targetRole ?? resume.jobIntention.positions[0] ?? '',
      email: c.email,
      phone,
      url: c.website || c.portfolio,
      summary: resume.selfIntroduction,
      location: { address: c.address.street, postalCode: c.address.postcode, city: c.address.city || resume.basics.currentLocation.city || '', countryCode: countryCode(c.address.country), region: c.address.province },
      profiles: [profile('LinkedIn', c.linkedin), profile('GitHub', c.github)],
    },
    work: resume.work.map((w) => ({ name: w.company, position: w.position, location: w.city, ...dates(w), ...lines(w.description) })),
    volunteer: resume.campus.map((v) => ({ organization: v.organization, position: v.role, ...dates(v), ...lines(v.description) })),
    education: resume.education.map((e) => ({
      institution: e.school,
      area: e.major,
      studyType: e.degree ? DEGREE_NAMES[e.degree]?.[zh] : '',
      ...dates(e),
      score: e.gpa && e.gpaScale ? `${e.gpa}/${e.gpaScale}` : e.gpa,
      courses: e.courses.split(/[、,，;；\n]/).map((x) => x.trim()),
    })),
    awards: resume.awards.map((a) => ({ title: a.name, date: a.date, awarder: a.issuer, summary: a.description })),
    publications: resume.papers.map((p) => ({ name: p.title, publisher: p.venue, releaseDate: p.date, url: p.link, summary: p.description })),
    certificates: resume.certificates.map((x) => ({ name: x.name, date: x.date, issuer: x.issuer })),
    skills: resume.skills.map((s) => ({ name: s.name, level: s.level })),
    languages: resume.languages.map((l) => ({ language: l.language, fluency: l.proficiency ? FLUENCY[l.proficiency]?.[zh] : l.certificate })),
    interests: resume.hobbies ? resume.hobbies.split(/[、,，;；\n]/).map((x) => ({ name: x.trim() })) : [],
    projects: resume.projects.map((p) => {
      const { summary, highlights } = lines(p.description);
      return { name: p.name, description: summary, highlights, ...dates(p), url: p.link, roles: [p.role] };
    }),
  });
  return isObject(doc) ? doc : { $schema: JSON_RESUME_SCHEMA };
}
