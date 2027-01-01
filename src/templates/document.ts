// A resume as the parts of a page, the same for the printed page and the Word file. Codes become words in the resume's own
// language, and a part with nothing in it is not there.
import { weekText } from '../editor/week';
import { OPTION_SYNONYMS, hasCjk } from '../dictionary';
import { languageLine, type Resume } from '../schema';
import { endLike } from '../schema/optionalDay';
import { LAYOUT_SECTIONS, ResumeLayoutSchema, type LayoutSection, type ResumeLayout, type ResumeTemplateId } from '../schema/layout';
import { resumeFullName } from './presets';

export interface Labels {
  summary: string;
  workRights: string;
  education: string;
  work: string;
  projects: string;
  works: string;
  papers: string;
  training: string;
  campus: string;
  skills: string;
  awards: string;
  languages: string;
  certificates: string;
  hobbies: string;
  referees: string;
  present: string;
  gpa: string;
  average: string;
  rank: string;
  courses: string;
  thesis: string;
  rights: string;
  availableFrom: string;
  week: string;
}

const ZH: Labels = {
  summary: '个人简介', workRights: '求职意向', education: '教育背景', work: '工作与实习经历', projects: '项目经历', works: '作品', papers: '论文与专利', training: '培训经历', campus: '校园经历', skills: '专业技能',
  awards: '荣誉奖项', languages: '语言能力', certificates: '资格证书', hobbies: '兴趣爱好', referees: '推荐人', present: '至今', gpa: 'GPA', average: '均分', rank: '排名', courses: '主修课程',
  thesis: '毕业论文', rights: '工作许可', availableFrom: '到岗时间', week: '可工作时间',
};
const EN: Labels = {
  summary: 'Profile Summary', workRights: 'Career Objective & Work Rights', education: 'Education', work: 'Experience', projects: 'Projects', works: 'Selected Work', papers: 'Publications & Patents', training: 'Training',
  campus: 'Leadership & Activities', skills: 'Skills', awards: 'Awards & Honours', languages: 'Languages', certificates: 'Certifications', hobbies: 'Interests', referees: 'Referees',
  present: 'Present', gpa: 'GPA', average: 'Average', rank: 'Rank', courses: 'Coursework', thesis: 'Thesis', rights: 'Work rights', availableFrom: 'Available from', week: 'Availability',
};
export const labelsFor = (resume: Resume): Labels => (resume.locale === 'zh-CN' ? ZH : EN);

export function formatPeriod(start: string, end: string | null, ongoing: boolean | undefined, present: string): string {
  const s = start.trim();
  const e = ongoing ? present : endLike(s, (end ?? '').trim());
  if (s && e) return `${s} – ${e}`;
  return s || e;
}

export function splitBullets(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*[-•·*]\s*/, '').trim())
    .filter(Boolean);
}

export function joinContact(resume: Resume): string[] {
  const c = resume.contact;
  const items: string[] = [];
  if (c.phone.trim()) {
    const code = c.phoneCountryCode.trim();
    items.push(code && !c.phone.includes(code) ? `${code} ${c.phone.trim()}` : c.phone.trim());
  }
  if (c.email.trim()) items.push(c.email.trim());
  const place = [c.address.city, c.address.province, c.address.country].map((s) => s.trim()).filter(Boolean).join(', ');
  if (place) items.push(place);
  for (const link of [c.linkedin, c.github, c.portfolio, c.website]) if (link.trim() && !items.includes(link.trim())) items.push(link.trim());
  return items;
}

/** A code of the resume in the words of its language: 本科, Bachelor. Empty for "other", which says nothing. */
export function word(domain: string, code: string | null, zh: boolean): string {
  if (!code || code === 'other') return '';
  const synonyms = OPTION_SYNONYMS[domain]?.[code] ?? [];
  return synonyms.find((s) => hasCjk(s) === zh) ?? '';
}

export interface DocEntry {
  title: string;
  /** Beside the title: a role, a degree. */
  sub: string;
  period: string;
  /** Smaller lines under it. */
  details: string[];
  link: string;
  bullets: string[];
}
export type DocSection = { id: LayoutSection; title: string } & (
  | { kind: 'text'; paragraphs: string[] }
  | { kind: 'entries'; entries: DocEntry[] }
  /** Short items on one running line. */
  | { kind: 'inline'; items: string[] }
  | { kind: 'list'; items: string[] }
);

export interface ResumeDoc {
  name: string;
  /** The position sought, for a template that puts it under the name. */
  headline: string;
  contact: string[];
  sections: DocSection[];
  zh: boolean;
}

const clean = (items: readonly string[]): string[] => items.map((s) => s.trim()).filter(Boolean);

function sectionOf(resume: Resume, id: LayoutSection, l: Labels): DocSection | null {
  const zh = resume.locale === 'zh-CN';
  const between = zh ? '：' : ': ';
  const said = (label: string, value: string) => (value.trim() ? `${label}${between}${value.trim()}` : '');
  const text = (title: string, value: string): DocSection | null => (value.trim() ? { id, title, kind: 'text', paragraphs: clean(value.split(/\r?\n/)) } : null);
  const items = (kind: 'inline' | 'list', title: string, list: readonly string[]): DocSection | null => (clean(list).length > 0 ? { id, title, kind, items: clean(list) } : null);
  const entries = (title: string, list: DocEntry[]): DocSection | null => (list.length > 0 ? { id, title, kind: 'entries', entries: list } : null);
  const period = (x: { startDate: string; endDate: string | null; current: boolean }) => formatPeriod(x.startDate, x.endDate, x.current, l.present);

  switch (id) {
    case 'summary':
      return text(l.summary, resume.selfIntroduction);
    case 'intention': {
      const j = resume.jobIntention;
      const list = zh ? '、' : ', ';
      return items('inline', l.workRights, [
        j.positions.join(list),
        j.cities.join(list),
        said(l.availableFrom, j.availableFrom),
        // The days and hours belong on a resume for part-time work; a full-time one has an ordinary week.
        j.employmentType === 'full_time' || j.employmentType === 'graduate_program' ? '' : said(l.week, weekText(j.week, zh ? 'zh' : 'en')),
        said(l.rights, word('workRightsStatus', resume.workRights.status, zh)),
      ]);
    }
    case 'education':
      return entries(
        l.education,
        resume.education.map((e) => ({
          title: (zh ? e.school : e.schoolEn || e.school) || e.schoolEn,
          // "Master of Computer Science" says which degree it is.
          sub: clean([e.major, !zh && /\b(?:bachelor|master|doctor|diploma|certificate)\b/i.test(e.major) ? '' : word('degree', e.degree, zh)]).join(' · '),
          period: period(e),
          details: clean([
            clean([e.gpa.trim() ? `${l.gpa} ${e.gpa.trim()}${e.gpaScale.trim() ? ` / ${e.gpaScale.trim()}` : ''}` : '', said(l.average, e.averageMark), said(l.rank, e.ranking), e.honors.replace(/\s*\n\s*/g, zh ? '、' : ', ')]).join(' · '),
            said(l.courses, e.courses.replace(/\s*\n\s*/g, zh ? '、' : ', ')),
            said(l.thesis, e.thesis),
          ]),
          link: '',
          bullets: [],
        })),
      );
    case 'work':
      return entries(
        l.work,
        resume.work.map((w) => ({ title: w.company, sub: clean([w.position, w.department]).join(' · '), period: period(w), details: clean([w.city]), link: '', bullets: splitBullets(w.description) })),
      );
    case 'projects':
      return entries(l.projects, resume.projects.map((p) => ({ title: p.name, sub: p.role, period: period(p), details: [], link: p.link.trim(), bullets: splitBullets(p.description) })));
    case 'works':
      return entries(l.works, resume.works.map((w) => ({ title: w.title, sub: '', period: '', details: [], link: w.link.trim(), bullets: splitBullets(w.description) })));
    case 'papers':
      return entries(
        l.papers,
        resume.papers.map((p) => ({ title: p.title, sub: clean([p.venue, p.authorship]).join(' · '), period: p.date, details: clean([clean([word('paperKind', p.kind, zh), p.number]).join(' ')]), link: p.link.trim(), bullets: splitBullets(p.description) })),
      );
    case 'training':
      return entries(
        l.training,
        resume.training.map((x) => ({ title: x.name, sub: x.organization, period: period(x), details: clean([clean([x.city, x.certificate]).join(' · ')]), link: '', bullets: splitBullets(x.description) })),
      );
    case 'campus':
      return entries(l.campus, resume.campus.map((c) => ({ title: c.organization, sub: c.role, period: period(c), details: [], link: '', bullets: splitBullets(c.description) })));
    case 'skills':
      return items('inline', l.skills, resume.skills.map((s) => (s.level.trim() ? (zh ? `${s.name}（${s.level.trim()}）` : `${s.name} (${s.level.trim()})`) : s.name)));
    case 'languages':
      return items('inline', l.languages, resume.languages.map((x) => clean([languageLine(x), word('proficiency', x.proficiency, zh)]).join(zh ? ' ' : ', ')));
    case 'certificates':
      return items('list', l.certificates, resume.certificates.map((c) => clean([c.name, c.issuer, c.date]).join(' · ')));
    case 'awards':
      return items('list', l.awards, resume.awards.map((a) => clean([a.name, word('awardLevel', a.level, zh), a.issuer, a.date]).join(' · ')));
    case 'hobbies':
      return text(l.hobbies, resume.hobbies);
    case 'referees':
      return items('list', l.referees, resume.referees.map((r) => clean([r.name, r.title, r.company, r.relationship, r.email, r.phone]).join(' · ')));
  }
}

const FIRST: Record<ResumeTemplateId, readonly LayoutSection[]> = {
  ats_clean: ['summary', 'intention', 'work', 'education', 'projects', 'works', 'papers', 'training', 'campus', 'skills'],
  campus_cn: ['intention', 'education', 'work', 'projects', 'works', 'papers', 'training', 'campus', 'awards', 'skills', 'languages', 'certificates', 'summary'],
  compact_two_col: ['summary', 'intention', 'skills', 'languages', 'certificates', 'awards', 'education', 'work', 'projects', 'works', 'papers', 'training', 'campus'],
  au_grad: ['summary', 'intention', 'education', 'work', 'projects', 'works', 'papers', 'training', 'campus', 'skills'],
  dates_left: ['summary', 'intention', 'education', 'work', 'projects', 'works', 'papers', 'training', 'campus', 'skills'],
  banner: ['intention', 'summary', 'work', 'projects', 'works', 'education', 'papers', 'training', 'campus', 'skills'],
};
/** Referees' phone numbers and hobbies are not on a resume unless the applicant wants them there. */
const LEFT_OUT: Record<ResumeTemplateId, readonly LayoutSection[]> = {
  ats_clean: ['hobbies', 'referees'],
  campus_cn: ['hobbies', 'referees'],
  compact_two_col: ['hobbies', 'referees'],
  au_grad: ['hobbies'],
  dates_left: ['hobbies', 'referees'],
  banner: ['hobbies', 'referees'],
};
/** What stands in the narrow column of the two-column template. */
export const SIDE_SECTIONS: ReadonlySet<LayoutSection> = new Set(['summary', 'intention', 'skills', 'languages', 'certificates', 'awards', 'hobbies', 'referees']);

export const defaultLayout = (template: ResumeTemplateId = 'ats_clean'): ResumeLayout => ResumeLayoutSchema.parse({ template });

/** Every part in the order of this layout, the ones it does not name last. */
export function orderOf(layout: ResumeLayout): LayoutSection[] {
  const first = layout.order ?? FIRST[layout.template];
  return [...new Set([...first, ...FIRST[layout.template], ...LAYOUT_SECTIONS])];
}
export const hiddenOf = (layout: ResumeLayout): readonly LayoutSection[] => layout.hidden ?? LEFT_OUT[layout.template];

export function buildDoc(resume: Resume, layout: ResumeLayout): ResumeDoc {
  const l = labelsFor(resume);
  const hidden = new Set(hiddenOf(layout));
  return {
    name: resumeFullName(resume) || resume.title.trim() || 'Resume',
    headline: resume.jobIntention.positions[0]?.trim() ?? '',
    contact: joinContact(resume),
    sections: orderOf(layout).flatMap((id) => (hidden.has(id) ? [] : (sectionOf(resume, id, l) ?? []))),
    zh: resume.locale === 'zh-CN',
  };
}

/** Which parts this resume has anything in, for the list where they are chosen. */
export const filledSections = (resume: Resume): ReadonlySet<LayoutSection> => new Set(LAYOUT_SECTIONS.filter((id) => sectionOf(resume, id, labelsFor(resume)) !== null));

/** The colour of names and headings; null where the template uses none. */
export const ACCENTS: Record<ResumeLayout['accent'], string | null> = { template: null, black: '1d1d1f', blue: '1d4ed8', green: '166534', red: '9f1239' };
const TEMPLATE_ACCENT: Record<ResumeTemplateId, string> = { ats_clean: '1f2328', campus_cn: '1e3a8a', compact_two_col: '374151', au_grad: '111827', dates_left: '1f2328', banner: '1e3a5f' };
export const accentOf = (layout: ResumeLayout): string => ACCENTS[layout.accent] ?? TEMPLATE_ACCENT[layout.template];
