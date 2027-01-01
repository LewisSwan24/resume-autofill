// Pure offline Job Description (JD) keyword extractor, match scorer, and non-destructive VariantMeta recommender.
import type { Resume, VariantMeta } from '../schema';
import { findKeywords, mentions, namesFor } from './keywords';

export interface ExperienceRelevance {
  section: 'work' | 'projects';
  index: number;
  title: string;
  score: number;
  matchedTerms: string[];
}

export interface JdAnalysisResult {
  targetRole: string;
  matchScore: number;
  totalKeywords: number;
  matchedKeywords: string[];
  missingKeywords: string[];
  experienceRelevance: ExperienceRelevance[];
}

/** What the job asks for (max 25), the most telling first. */
export function extractJdKeywords(jdText: string, maxKeywords = 25): string[] {
  return findKeywords(jdText, maxKeywords);
}

function resumeSearchText(resume: Resume): string {
  const parts: string[] = [
    resume.selfIntroduction,
    resume.hobbies,
    ...resume.jobIntention.positions,
    ...resume.skills.map((s) => `${s.name} ${s.level}`),
    ...resume.work.map((w) => `${w.company} ${w.position} ${w.description}`),
    ...resume.projects.map((p) => `${p.name} ${p.role} ${p.description}`),
    ...resume.education.map((e) => `${e.major} ${e.courses} ${e.thesis}`),
    ...resume.certificates.map((c) => c.name),
    ...resume.languages.map((l) => [l.language, l.certificate, ...l.tests.map((x) => (x.test ?? '').replace(/^cet(?=\d)/i, 'CET-'))].join(' ')),
    ...resume.training.map((x) => `${x.name} ${x.certificate} ${x.description}`),
    ...resume.papers.map((p) => `${p.title} ${p.description}`),
    ...resume.customAnswers.map((a) => `${a.question} ${a.answer}`),
  ];
  return parts.join('\n');
}

/** Asks one resume many times whether it says a word. */
export function saidBy(resume: Resume): (keyword: string) => boolean {
  const text = resumeSearchText(resume);
  return (keyword) => mentions(text, keyword);
}

export function inferTargetRoleFromJd(jdText: string): string {
  const firstNonEmpty = jdText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.length > 1 && l.length <= 80);
  if (!firstNonEmpty) return '';
  return firstNonEmpty.replace(/^(?:职位|岗位|title|role|position)[:：\s]+/i, '').slice(0, 80);
}

/** Run pure offline JD keyword coverage analysis and rank experiences without external requests. */
export function analyzeResumeAgainstJd(resume: Resume, jdText: string, known: { role?: string } = {}): JdAnalysisResult {
  const keywords = extractJdKeywords(jdText, 24);
  const fullText = resumeSearchText(resume);

  const matchedKeywords: string[] = [];
  const missingKeywords: string[] = [];
  for (const kw of keywords) {
    if (mentions(fullText, kw)) matchedKeywords.push(kw);
    else missingKeywords.push(kw);
  }

  const matchScore = keywords.length === 0 ? 0 : Math.round((matchedKeywords.length / keywords.length) * 100);

  const scoreItem = (title: string, body: string): { score: number; matchedTerms: string[] } => {
    if (keywords.length === 0) return { score: 0, matchedTerms: [] };
    const text = `${title}\n${body}`;
    const hits = keywords.filter((kw) => mentions(text, kw));
    return {
      score: Number((hits.length / Math.min(keywords.length, 8)).toFixed(3)),
      matchedTerms: hits,
    };
  };

  const experienceRelevance: ExperienceRelevance[] = [
    ...resume.work.map((w, index) => {
      const res = scoreItem(`${w.company} ${w.position}`, w.description);
      return { section: 'work' as const, index, title: `${w.company} · ${w.position}`.trim(), ...res };
    }),
    ...resume.projects.map((p, index) => {
      const res = scoreItem(`${p.name} ${p.role}`, p.description);
      return { section: 'projects' as const, index, title: `${p.name} · ${p.role}`.trim(), ...res };
    }),
  ].sort((a, b) => b.score - a.score);

  return {
    targetRole: known.role?.trim().slice(0, 80) || inferTargetRoleFromJd(jdText),
    matchScore,
    totalKeywords: keywords.length,
    matchedKeywords,
    missingKeywords,
    experienceRelevance,
  };
}

/** Build a non-destructive VariantMeta preset promoting covered JD skills and hiding zero-relevance overflow items. */
export function buildVariantMetaFromJd(resume: Resume, analysis: JdAnalysisResult): VariantMeta {
  // In the order the job asks for them, so the first ones shown are the first ones wanted.
  const rankOf = (name: string) => {
    const low = name.trim().toLowerCase();
    if (!low) return -1;
    return analysis.matchedKeywords.findIndex((k) => mentions(name, k) || namesFor(k).some((n) => n.toLowerCase() === low));
  };
  const highlightedSkills = resume.skills
    .map((s) => ({ name: s.name, rank: rankOf(s.name) }))
    .filter((s) => s.rank >= 0)
    .sort((a, b) => a.rank - b.rank)
    .map((s) => s.name);

  // Only suggest hiding excess items if there are > 2 items and at least one scores 0 while others match.
  const hiddenWork =
    resume.work.length > 2 && analysis.experienceRelevance.some((e) => e.section === 'work' && e.score > 0)
      ? analysis.experienceRelevance.filter((e) => e.section === 'work' && e.score === 0).map((e) => e.index)
      : [];
  const hiddenProjects =
    resume.projects.length > 2 && analysis.experienceRelevance.some((e) => e.section === 'projects' && e.score > 0)
      ? analysis.experienceRelevance.filter((e) => e.section === 'projects' && e.score === 0).map((e) => e.index)
      : [];

  return {
    ...(analysis.targetRole ? { targetRole: analysis.targetRole } : {}),
    highlightedSkills: highlightedSkills.slice(0, 20).map((n) => n.slice(0, 64)),
    jdKeywords: [...analysis.matchedKeywords, ...analysis.missingKeywords].slice(0, 30).map((k) => k.slice(0, 64)),
    ...((hiddenWork.length > 0 || hiddenProjects.length > 0)
      ? {
          hiddenIndices: {
            ...(hiddenWork.length > 0 ? { work: hiddenWork } : {}),
            ...(hiddenProjects.length > 0 ? { projects: hiddenProjects } : {}),
          },
        }
      : {}),
  };
}
