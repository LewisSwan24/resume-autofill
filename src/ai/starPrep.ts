// Factual STAR (Situation / Task / Action / Result) interview outline generator with Fact Guard.
import type { Resume, Settings } from '../schema';
import { checkRewriteFactPreservation, type FactPreservationCheck } from '../tailor/rewriter';
import { retrieveHybridMatches } from './hybridRetriever';
import { generateReviewDraft, resolveAiLayerMode, type AiSourceKind } from './suggest';

export interface StarOutline {
  situation: string;
  task: string;
  action: string;
  result: string;
}

export interface StarPrepResult {
  entryKind: 'work' | 'projects';
  entryIndex: number;
  entryTitle: string;
  targetRole: string;
  outline: StarOutline;
  formattedText: string;
  source: AiSourceKind;
  fallbackUsed: boolean;
  factCheck: FactPreservationCheck;
}

const METRIC_CLAUSE_RE = /\d+(?:\.\d+)?\s*(?:%|倍|x|ms|s|万|亿|k|qps|rps|dau|mau)/i;

function splitClauses(desc: string): string[] {
  return desc
    .split(/[\r\n;；。]+/)
    .map((s) => s.replace(/^[-*•\d.)、\s]+/, '').trim())
    .filter(Boolean);
}

export function formatStarOutline(outline: StarOutline, isZh: boolean): string {
  const labels = isZh
    ? { s: 'S (情境)', t: 'T (任务)', a: 'A (行动)', r: 'R (结果)' }
    : { s: 'Situation', t: 'Task', a: 'Action', r: 'Result' };
  return [
    `${labels.s}: ${outline.situation}`,
    `${labels.t}: ${outline.task}`,
    `${labels.a}: ${outline.action}`,
    `${labels.r}: ${outline.result}`,
  ].join('\n');
}

function parseStarResponse(text: string): StarOutline | null {
  const pick = (re: RegExp) => re.exec(text)?.[1]?.trim() ?? '';
  const situation = pick(/(?:^|\n)\s*(?:S(?:\s*\([^)]*\))?|Situation|情境)\s*[:：]\s*(.+)/i);
  const task = pick(/(?:^|\n)\s*(?:T(?:\s*\([^)]*\))?|Task|任务)\s*[:：]\s*(.+)/i);
  const action = pick(/(?:^|\n)\s*(?:A(?:\s*\([^)]*\))?|Action|行动)\s*[:：]\s*(.+)/i);
  const result = pick(/(?:^|\n)\s*(?:R(?:\s*\([^)]*\))?|Result|结果)\s*[:：]\s*(.+)/i);
  if (!situation || !action) return null;
  return {
    situation,
    task: task || situation,
    action,
    result: result || action,
  };
}

/** Words that say how something turned out, for a line without a number. */
const OUTCOME_RE = /提升|提高|降低|减少|增长|节省|缩短|上线|获得|获奖|通过验收|\b(?:increased|reduced|cut|improved|saved|grew|launched|shipped|won|achieved|delivered)\b/i;

/**
 * Build a strictly grounded STAR outline directly from existing resume fields. A part the resume says nothing about is
 * left for the applicant, in brackets, and never filled with something that sounds right.
 * The target role is written into the outline, so it also counts as an original fact for Fact Guard.
 */
export function buildDeterministicStarOutline(
  resume: Resume,
  entryKind: 'work' | 'projects',
  entryIndex: number,
  targetRole: string,
): { entryTitle: string; originalFacts: string; outline: StarOutline } | null {
  const isZh = resume.locale.startsWith('zh');
  const work = entryKind === 'work' ? resume.work[entryIndex] : undefined;
  const project = entryKind === 'projects' ? resume.projects[entryIndex] : undefined;
  const entry = work ?? project;
  if (!entry) return null;
  const place = (work?.company ?? project?.name ?? '').trim();
  const role = (work?.position ?? project?.role ?? '').trim();
  const end = entry.current ? (isZh ? '至今' : 'Present') : (entry.endDate ?? '');
  const period = [entry.startDate, end].filter(Boolean).join('–');
  const title = [place, role].filter(Boolean).join(' · ') || `${entryKind === 'work' ? 'Work' : 'Project'} #${entryIndex + 1}`;

  const clauses = splitClauses(entry.description);
  const result = clauses.find((c) => METRIC_CLAUSE_RE.test(c)) ?? clauses.find((c) => OUTCOME_RE.test(c));
  const others = clauses.filter((c) => c !== result);
  const actions = others.length > 1 ? others.slice(1, 3) : others;
  const where = isZh
    ? `${place ? (work ? `在${place}` : `在“${place}”里`) : ''}${role ? `担任${role}` : ''}`
    : [role ? `${work ? 'Worked as' : 'Took part as'} ${role}` : '', place ? `${work ? 'at' : 'in'} ${work ? place : `"${place}"`}` : ''].filter(Boolean).join(' ');
  const when = period ? (isZh ? `（${period}）` : ` (${period})`) : '';
  const towards = targetRole ? (isZh ? `应聘 ${targetRole} 时可以讲这段。` : `A story for ${targetRole}.`) : '';
  const own = (what: string) => (isZh ? `【简历里没写${what}，自己补上】` : `[Your resume does not say ${what}: add it]`);

  return {
    entryTitle: title,
    originalFacts: `${title} ${period} ${targetRole} ${entry.description}`,
    outline: {
      situation: where ? `${where}${when}${isZh ? '。' : '. '}${towards}`.trim() : own(isZh ? '当时的情况' : 'what the situation was'),
      task: others[0] ?? own(isZh ? '你负责什么' : 'what you were responsible for'),
      action: actions.length > 0 ? actions.join(isZh ? '；' : '; ') : own(isZh ? '你做了什么' : 'what you did'),
      result: result ?? own(isZh ? '结果怎样' : 'how it turned out'),
    },
  };
}

/** Generate a grounded STAR interview prep outline with hybrid entry ranking and Fact Guard validation. */
export async function generateStarInterviewPrep(options: {
  resume: Resume;
  targetRole?: string;
  entryKind?: 'work' | 'projects' | 'auto';
  entryIndex?: number;
  settings?: Partial<Settings>;
}): Promise<StarPrepResult | null> {
  const { resume, settings } = options;
  const targetRole = (options.targetRole ?? resume.jobIntention.positions[0] ?? '').trim();
  const isZh = resume.locale.startsWith('zh');

  let kind: 'work' | 'projects' = options.entryKind === 'projects' ? 'projects' : 'work';
  let index = options.entryIndex ?? 0;

  if (!options.entryKind || options.entryKind === 'auto') {
    if (targetRole) {
      const hits = await retrieveHybridMatches(targetRole, resume, { limit: 6 });
      const expHit = hits.find((h) => h.id.startsWith('work:') || h.id.startsWith('proj:'));
      if (expHit) {
        const [prefix, idxStr] = expHit.id.split(':');
        kind = prefix === 'proj' ? 'projects' : 'work';
        index = Number(idxStr) || 0;
      }
    }
    if (kind === 'work' && resume.work.length === 0 && resume.projects.length > 0) {
      kind = 'projects';
      index = 0;
    } else if (kind === 'projects' && resume.projects.length === 0 && resume.work.length > 0) {
      kind = 'work';
      index = 0;
    }
  }

  const base = buildDeterministicStarOutline(resume, kind, index, targetRole);
  if (!base) return null;

  const allowAi = resolveAiLayerMode(settings) !== 'bm25_only';
  if (allowAi) {
    // The instruction is the extension's own and stays outside the fence. The role may come from a JD-derived
    // variant, so it is the only part that is fenced.
    const task = [
      `Create a concise 4-line STAR interview answer strictly using ONLY facts from "${base.entryTitle}".`,
      'Format lines strictly as: Situation: ... / Task: ... / Action: ... / Result: ...',
      'Never invent numbers, percentages, employers, or dates.',
    ].join(' ');

    const draft = await generateReviewDraft({
      questionLabel: targetRole ? `Target role: ${targetRole}` : '',
      sectionHint: kind,
      task,
      resume,
      ...(settings ? { settings } : {}),
    });

    if (draft && draft.source !== 'bm25') {
      const parsed = parseStarResponse(draft.text);
      if (parsed) {
        const formatted = formatStarOutline(parsed, isZh);
        const factCheck = checkRewriteFactPreservation(base.originalFacts, formatted);
        if (factCheck.ok) {
          return {
            entryKind: kind,
            entryIndex: index,
            entryTitle: base.entryTitle,
            targetRole,
            outline: parsed,
            formattedText: formatted,
            source: draft.source,
            fallbackUsed: draft.fallbackUsed,
            factCheck,
          };
        }
        // Fact Guard rejected invented numbers: fall back cleanly while preserving diagnostic flag.
        return {
          entryKind: kind,
          entryIndex: index,
          entryTitle: base.entryTitle,
          targetRole,
          outline: base.outline,
          formattedText: formatStarOutline(base.outline, isZh),
          source: 'bm25',
          fallbackUsed: true,
          factCheck,
        };
      }
    }
  }

  const formattedText = formatStarOutline(base.outline, isZh);
  return {
    entryKind: kind,
    entryIndex: index,
    entryTitle: base.entryTitle,
    targetRole,
    outline: base.outline,
    formattedText,
    source: 'bm25',
    // The template is a fallback whenever a model was allowed but gave nothing usable.
    fallbackUsed: allowAi,
    factCheck: checkRewriteFactPreservation(base.originalFacts, formattedText),
  };
}
