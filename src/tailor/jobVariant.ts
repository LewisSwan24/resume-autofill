// A version of a resume for one job: it follows its base in everything but the role, the order of skills, the entries
// left out and, when given, a summary of its own.
import { ResumeSchema, ensureEntryIds, hiddenIndicesToIds, materializeResume, type Profile, type Resume } from '../schema';
import { addResume } from '../editor/mutations';
import { buildVariantMetaFromJd, type JdAnalysisResult } from './analyzer';

export interface JobVariantOptions {
  /** Used in the title when the job has no name. */
  fallbackRole?: string;
  company?: string;
  summary?: string;
  /** Entries to leave out, by their place in the analysed resume; otherwise those that say nothing the job asks for. */
  hidden?: { work: readonly number[]; projects: readonly number[] };
  activate?: boolean;
  newId?: () => string;
}

export function createJobVariant(profile: Profile, resume: Resume, analysis: JdAnalysisResult, options: JobVariantOptions = {}): { profile: Profile; variant: Resume } {
  const baseId = resume.variantOf ?? resume.id;
  // Hidden entries are keyed by entry id, so the entries of the analysed resume and its bases get ids first.
  const chain = new Set<string>();
  for (let cursor: Resume | undefined = resume; cursor && !chain.has(cursor.id); ) {
    chain.add(cursor.id);
    const parentId: string | undefined = cursor.variantOf;
    cursor = profile.resumes.find((r) => r.id === parentId);
  }
  const resumes = profile.resumes.map((r) => (chain.has(r.id) ? ensureEntryIds(r) : r));
  const analysed = materializeResume(resumes.find((r) => r.id === resume.id) ?? resume, resumes);
  const meta = buildVariantMetaFromJd(analysed, analysis);
  if (options.hidden) {
    const { work, projects } = options.hidden;
    const hiddenIndices = { ...(work.length > 0 ? { work: [...work] } : {}), ...(projects.length > 0 ? { projects: [...projects] } : {}) };
    if (Object.keys(hiddenIndices).length > 0) meta.hiddenIndices = hiddenIndices;
    else delete meta.hiddenIndices;
  }
  const overlay = hiddenIndicesToIds(meta, analysed);
  const summary = options.summary?.trim();
  if (summary) overlay.customSummary = summary;
  const role = [options.company?.trim(), analysis.targetRole || options.fallbackRole || 'JD'].filter(Boolean).join(' ');
  const base = profile.resumes.find((r) => r.id === baseId) ?? resume;
  // Only identity and the overlay: every other field is empty, so the variant follows its base until edited.
  const variant = ResumeSchema.parse({
    id: (options.newId ?? (() => crypto.randomUUID()))(),
    title: `${base.title} · ${role}`.slice(0, 80),
    locale: resume.locale,
    variantOf: baseId,
    variantMeta: overlay,
  });
  return { profile: addResume({ ...profile, resumes }, variant, { activate: options.activate ?? true }), variant };
}
