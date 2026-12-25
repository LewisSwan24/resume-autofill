// A cover letter for one application: the applicant's own template, with the sentences of their resume that they chose
// for this job. The text is theirs to change; only the first draft is made here.
import { draftLongText, langOf } from '../answers/draft';
import type { TemplateLang, Templates } from '../answers/templates';
import type { Resume } from '../schema';
import { resumeFullName } from '../templates/presets';
import { evidenceText, type Evidence } from './evidence';

export interface LetterInput {
  resume: Resume;
  company: string;
  position: string;
  /** Who it is addressed to, if known. */
  to: string;
  chosen: readonly Evidence[];
  templates?: Templates | undefined;
  /** Local day, YYYY-MM-DD. */
  today: string;
}

export function dateLine(today: string, lang: TemplateLang): string {
  const [y, m, d] = today.split('-').map(Number) as [number, number, number];
  if (lang === 'zh') return `${y}年${m}月${d}日`;
  return new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(y, m - 1, d));
}

export function draftLetter({ resume, company, position, to, chosen, templates, today }: LetterInput): string {
  const lang = langOf(resume);
  const uses = [...new Set(chosen.flatMap((e) => e.uses))];
  const body =
    draftLongText('coverLetter', resume, {
      job: { company, position },
      highlight: evidenceText(chosen, lang),
      skillsFirst: uses,
      paragraphs: true,
      ...(templates ? { templates } : {}),
    })?.text ?? evidenceText(chosen, lang);
  const name = resumeFullName(resume);
  if (lang === 'zh') {
    const greeting = `尊敬的${to.trim() || (company ? `${company}招聘负责人` : '招聘负责人')}：`;
    return [greeting, body.replace(/^您好[！!，,]?\s*/, '您好！'), '此致\n敬礼', [name, dateLine(today, lang)].filter(Boolean).join('\n')].filter(Boolean).join('\n\n');
  }
  const named = to.trim();
  return [dateLine(today, lang), `Dear ${named || 'Hiring Manager'},`, body, `${named ? 'Yours sincerely' : 'Yours faithfully'},${name ? `\n${name}` : ''}`].filter(Boolean).join('\n\n');
}

/** Places in a letter that still need the applicant: a blank left open, or another company's name. */
export function letterProblems(text: string, company: string, otherCompanies: readonly string[]): { kind: 'blank' | 'otherCompany' | 'noCompany'; word: string }[] {
  const out: { kind: 'blank' | 'otherCompany' | 'noCompany'; word: string }[] = [];
  const blank = /\{[^{}\n]{1,20}\}|\[[^\]\n]{1,30}\]|【[^】\n]{1,20}】|[_＿]{3,}|\bXX+\b|某某/.exec(text);
  if (blank) out.push({ kind: 'blank', word: blank[0] });
  const low = text.toLowerCase();
  const own = company.trim().toLowerCase();
  for (const other of new Set(otherCompanies.map((c) => c.trim()).filter((c) => [...c].length > 1))) {
    const o = other.toLowerCase();
    if (o === own || own.includes(o) || o.includes(own || '\0')) continue;
    const at = low.indexOf(o);
    if (at < 0) continue;
    // A short Latin name inside a longer word is not that company.
    if (/^[a-z0-9]+$/.test(o) && (/[a-z0-9]/.test(low[at - 1] ?? '') || /[a-z0-9]/.test(low[at + o.length] ?? ''))) continue;
    out.push({ kind: 'otherCompany', word: other });
  }
  if (own && text.trim() && !low.includes(own)) out.push({ kind: 'noCompany', word: company });
  return out;
}
