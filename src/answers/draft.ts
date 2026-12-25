// A draft long-text answer from the applicant's own resume, the page's company and job, and a template. Only what the
// resume and the page say goes in; the applicant reads it in the side panel before anything reaches the form.
import type { Resume } from '../schema';
import type { JobContext } from './jobContext';
import type { LongTextKind } from './kinds';
import { bestEvidence, evidenceIn, evidenceText, inResumeOrder } from '../letters/evidence';
import { fitLength, type LengthLimit } from './limit';
import { DEFAULT_TEMPLATES, PLACEHOLDER_NAMES, type TemplateKind, type TemplateLang, type Templates } from './templates';

export interface LongTextDraft {
  text: string;
  /** True when the draft was shortened to fit the box. */
  cut: boolean;
  /** Where the words came from: a resume path, or the template of a kind. */
  source: string;
}

export interface DraftOptions {
  job?: JobContext;
  /** The card's entry, for project duties and outcomes. */
  entryIndex?: number;
  limit?: LengthLimit | null;
  /** The applicant's own templates in the resume's language; a kind left out uses the default. */
  templates?: Templates;
  /** The experiences to tell of, in place of the first one of the resume. */
  highlight?: string;
  /** Words of the job: skills that match one are named first. */
  skillsFirst?: readonly string[];
  /** Each line of the template is a paragraph, as on a letter; a form box gets them as one. */
  paragraphs?: boolean;
}

export const langOf = (resume: Resume): TemplateLang => (/^zh/i.test(resume.locale ?? '') ? 'zh' : 'en');

const ZH_END = /[。！？…]$/;
const EN_END = /[.!?…]$/;

const firstSentence = (text: string): string => {
  const t = text.trim().replace(/\s+/g, ' ');
  const m = /^.+?(?:[。！？]|[.!?](?=\s|$))/.exec(t);
  return (m ? m[0] : t).trim();
};

const asSentence = (text: string, lang: TemplateLang): string => {
  const t = text.trim();
  if (!t) return '';
  if (lang === 'zh') return ZH_END.test(t) ? t : `${t.replace(/[，,；;：:]$/, '')}。`;
  return EN_END.test(t) ? t : `${t.replace(/[,;:]$/, '')}.`;
};

/** Lower-cases the first letter of an English clause unless it starts an acronym or a name like "TypeScript". */
const lowerFirst = (text: string): string => (/^[A-Z][a-z]/.test(text) ? text[0]!.toLowerCase() + text.slice(1) : text);

const list = (items: string[], lang: TemplateLang): string => {
  const names = items.map((i) => i.trim()).filter(Boolean).slice(0, 5);
  if (lang === 'zh' || names.length < 2) return names.join('、');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
};

function highlightOf(resume: Resume, lang: TemplateLang): string {
  const work = resume.work.find((w) => w.description.trim() && w.company.trim());
  if (work) {
    const first = firstSentence(work.description);
    const at = work.position.trim();
    if (lang === 'zh') return asSentence(at ? `在${work.company}担任${at}期间，${first}` : `在${work.company}期间，${first}`, lang);
    return asSentence(at ? `As ${at} at ${work.company}, ${lowerFirst(first)}` : `At ${work.company}, ${lowerFirst(first)}`, lang);
  }
  const project = resume.projects.find((p) => p.description.trim() && p.name.trim());
  if (project) {
    const first = firstSentence(project.description);
    const role = project.role.trim();
    if (lang === 'zh') return asSentence(role ? `在${project.name}项目中担任${role}，${first}` : `在${project.name}项目中，${first}`, lang);
    return asSentence(role ? `As ${role} on ${project.name}, ${lowerFirst(first)}` : `On ${project.name}, ${lowerFirst(first)}`, lang);
  }
  return '';
}

function nameOf(resume: Resume, lang: TemplateLang): string {
  const { familyName, givenName, englishName } = resume.basics;
  if (lang === 'zh') return `${familyName}${givenName}`.trim();
  return (englishName.trim() || [givenName, familyName].filter((n) => n.trim()).join(' ')).trim();
}

/** Everything a placeholder can stand for; an empty string means the page or the resume does not say. */
function valuesOf(resume: Resume, lang: TemplateLang, job: JobContext, highlight: string | undefined, skillsFirst: readonly string[]): Record<string, string> {
  const wanted = skillsFirst.map((s) => s.toLowerCase());
  const asked = (name: string): number => (wanted.some((w) => name.toLowerCase().includes(w) || (name.length > 1 && w.includes(name.toLowerCase()))) ? 0 : 1);
  const skills = resume.skills.map((s) => s.name).filter((s) => s.trim());
  return {
    company: job.company?.trim() ?? '',
    position: job.position?.trim() ?? '',
    name: nameOf(resume, lang),
    intro: asSentence(resume.selfIntroduction, lang),
    highlight: highlight ?? highlightOf(resume, lang),
    skills: list(wanted.length > 0 ? skills.sort((a, b) => asked(a) - asked(b)) : skills, lang),
    awards: list(resume.awards.map((a) => a.name), lang),
    intention: (resume.jobIntention.positions.find((p) => p.trim()) ?? resume.jobIntention.industry).trim(),
  };
}

const PLACEHOLDER = /\{([^{}]+)\}/g;
const TEMPLATE_SENTENCE = /[^。！？!?.\n]+(?:[。！？!?.]+|$)\s*/g;

/** Fills a template, leaving out each sentence with a placeholder that has nothing behind it. */
function fill(template: string, values: Record<string, string>, lang: TemplateLang, apart = false): { text: string; resolved: number } {
  let resolved = 0;
  const lineJoin = apart ? '\n\n' : lang === 'zh' ? '' : ' ';
  const paragraphs = template.split(/\n\s*\n/).map((paragraph) =>
    paragraph
      .split('\n')
      .map((line) =>
        (line.match(TEMPLATE_SENTENCE) ?? [])
          .filter((sentence) => {
            const names = [...sentence.matchAll(PLACEHOLDER)].map((m) => PLACEHOLDER_NAMES[m[1]!.trim()]);
            const ok = names.every((n) => n !== undefined && values[n] !== '');
            if (ok && names.length > 0) resolved += 1;
            return ok;
          })
          .map((sentence) => sentence.replace(PLACEHOLDER, (_, name: string) => values[PLACEHOLDER_NAMES[name.trim()]!]!))
          .join('')
          .trim(),
      )
      .filter(Boolean)
      .join(lineJoin),
  );
  return { text: paragraphs.filter(Boolean).join('\n\n'), resolved };
}

function projectDuties(resume: Resume, index: number, lang: TemplateLang): { text: string; source: string } | null {
  const project = resume.projects[index];
  if (!project || !project.description.trim()) return null;
  const role = project.role.trim();
  const description = project.description.trim();
  const text = role
    ? lang === 'zh'
      ? `担任${role}，${description}`
      : `As ${role}, ${lowerFirst(description)}`
    : description;
  return { text: asSentence(text, lang), source: `projects[${index}].description` };
}

/** Words and counts that tell of a result, not of the work: 上线后, 缩短了 40%, 200 人, "reduced", "won". */
const RESULT_ZH =
  /成果|成效|结果|最终|上线后|发布后|投入使用|提升|提高|增长|增加了|缩短|降低|减少|节省|节约|获得|获奖|荣获|达到|超过|被采用|\d+(?:\.\d+)?\s*[%％]|\d+\s*(?:多|余)?\s*(?:万|千|百)?\s*(?:人|名|位|次|倍|用户|家|份|星)/;
const RESULT_EN =
  /\b(?:result(?:s|ed)?|outcomes?|increas(?:ed|ing)|improv(?:ed|ing)|reduc(?:ed|ing)|cut|sav(?:ed|ing)|grew|won|awarded|achiev(?:ed|ing)|reached|adopted|launched)\b|\d+(?:\.\d+)?\s*%|\b\d[\d,]*\+?\s+(?:users|people|downloads|customers|teams|stars|times)\b/i;
const SENTENCE = /[^。！？!?.\n]+(?:\.(?=\S)[^。！？!?.\n]+)*(?:[。！？!?.]+|$)/g;

/** The sentences of a project's description that say what came of it, in its order. Null when none does. */
function projectOutcomes(resume: Resume, index: number, lang: TemplateLang): { text: string; source: string } | null {
  const told = (resume.projects[index]?.description ?? '')
    .split('\n')
    .flatMap((line) => line.replace(/^\s*[-•·*]\s*/, '').match(SENTENCE) ?? [])
    .map((s) => s.trim())
    .filter((s) => (lang === 'zh' ? RESULT_ZH : RESULT_EN).test(s));
  if (told.length === 0) return null;
  return { text: told.map((s) => asSentence(s, lang)).join(lang === 'zh' ? '' : ' '), source: `projects[${index}].description` };
}

/** The sentences of the resume that speak to this job, at most two from one place. */
function experienceFor(resume: Resume, job: JobContext, lang: TemplateLang): { text: string; source: string } | null {
  const chosen = bestEvidence(evidenceIn(resume, job.position ?? ''), 4);
  if (chosen.length === 0) return null;
  return { text: evidenceText([...chosen].sort(inResumeOrder), lang), source: `${chosen[0]!.section}[${chosen[0]!.index}].description` };
}

/** One project, or one thing achieved anywhere: the one with the most results to tell, whole. */
function oneStory(resume: Resume, job: JobContext, lang: TemplateLang, projectsOnly: boolean): { text: string; source: string } | null {
  const all = evidenceIn(resume, job.position ?? '').filter((e) => !projectsOnly || e.section === 'projects');
  const entries = new Map<string, typeof all>();
  for (const e of all) entries.set(`${e.section}[${e.index}]`, [...(entries.get(`${e.section}[${e.index}]`) ?? []), e]);
  const worth = (list: typeof all): number => list.filter((e) => e.hasResult).length * 2 + Math.max(...list.map((e) => e.score));
  const best = [...entries.entries()].sort(([, a], [, b]) => worth(b) - worth(a))[0];
  // An achievement with no result to it is only a task.
  if (!best || (!projectsOnly && !best[1].some((e) => e.hasResult))) return null;
  return { text: evidenceText([...best[1]].sort(inResumeOrder).slice(0, 5), lang), source: `${best[0]}.description` };
}

export function draftLongText(kind: LongTextKind, resume: Resume, opts: DraftOptions = {}): LongTextDraft | null {
  const lang = langOf(resume);
  let made: { text: string; source: string } | null;
  if (kind === 'selfEvaluation') {
    made = resume.selfIntroduction.trim() ? { text: resume.selfIntroduction.trim(), source: 'selfIntroduction' } : null;
  } else if (kind === 'projectDuties') {
    made = projectDuties(resume, opts.entryIndex ?? 0, lang);
  } else if (kind === 'projectOutcomes') {
    made = projectOutcomes(resume, opts.entryIndex ?? 0, lang);
  } else if (kind === 'experience') {
    made = experienceFor(resume, opts.job ?? {}, lang);
  } else if (kind === 'proudProject' || kind === 'achievement') {
    made = oneStory(resume, opts.job ?? {}, lang, kind === 'proudProject');
  } else {
    const template = opts.templates?.[kind as TemplateKind]?.trim() || DEFAULT_TEMPLATES[lang][kind];
    const { text, resolved } = fill(template, valuesOf(resume, lang, opts.job ?? {}, opts.highlight, opts.skillsFirst ?? []), lang, opts.paragraphs);
    // Only boilerplate left, with nothing from the page or the resume in it: no draft at all.
    made = text && resolved > 0 ? { text, source: `template.${kind}` } : null;
  }
  if (!made) return null;
  const fitted = opts.limit ? fitLength(made.text, opts.limit) : { text: made.text, cut: false };
  return fitted.text ? { text: fitted.text, cut: fitted.cut, source: made.source } : null;
}
