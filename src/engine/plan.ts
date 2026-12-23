// Plan: turn contexts + classifications + resume into fill steps, reports for everything that will not
// be filled, and the number of cards each repeated section needs.
import {
  draftLongText, isDraftKind, langOf, lengthLimitOf, longTextKindOf, type JobContext, type TemplateLang, type Templates,
} from '../answers';
import { countryAskedAbout, livesInCountry } from '../dictionary/places';
import { FIELD_SYNONYMS } from '../dictionary';
import type { FillStep } from '../drivers/execute';
import type { FileData } from '../drivers/types';
import { matchRecipesForPage, resolveRecipeForControl } from '../recipes';
import type { Locale, Resume, SiteRecipe } from '../schema';
import { getFieldKeyDef } from '../schema/fieldKeys';
import { isSensitiveFieldKey, type SensitiveFieldMode } from '../schema/sensitive';
import type { MappingPresetId } from '../templates/presets';
import { everySkill } from './allSkills';
import { FILL_THRESHOLD, REVIEW_THRESHOLD } from './classify';
import { schoolCountryAt } from './schoolingOptions';
import type { Classification, FieldContext, FieldKey, FieldReport, SectionKey } from './types';
import { classYearOf, entryCount, everyEnglishTest, resolveValue, toIntent } from './values';

export type { FillStep };

export interface CardDemand {
  section: SectionKey;
  /** Repeated-card signature (FieldGroup.key) or null when the section's fields are not grouped. */
  groupKey: string | null;
  /** Cards on the page now. */
  have: number;
  /** Resume entries for this section. */
  need: number;
}

export interface FillPlan {
  steps: FillStep[];
  /** Reports for fields that get no step: unmatched, needs_review, no_data (steps report after execution). */
  reports: FieldReport[];
  cardDemand: CardDemand[];
}

/** Float slack: confidences are rounded to 3 decimals. */
const EPS = 1e-9;

/** Human label of a field key in the resume's language ("education.school" → 学校 / Institution). */
export function fieldKeyLabel(key: FieldKey, locale: Locale): string {
  const syn = FIELD_SYNONYMS[key];
  if (!syn) return key;
  const list = locale === 'zh-CN' ? syn.zh : syn.en;
  return list[0] ?? syn.zh[0] ?? syn.en[0] ?? key;
}

const UNNAMED_REQUIRED = { 'zh-CN': '未命名的必填项', 'en-AU': 'Required field with no name' };

const MAX_REPORT_LABEL = 80;
/** A row is named by a label. All there may be to name it by is a passage, and a row does not show a passage. */
const shortLabel = (text: string | undefined): string | undefined =>
  text && text.length > MAX_REPORT_LABEL ? `${text.slice(0, MAX_REPORT_LABEL)}…` : text;

/**
 * 毕业时间 on a form with no part for schools: asked once, away from any card, so it means the highest schooling. Not a
 * supervisor, who away from a card is someone else's.
 */
export const askedOnItsOwn = (ctx: FieldContext, cls: Classification): boolean =>
  cls.section === 'education' && !ctx.group && !ctx.sectionRoot && !!cls.fieldKey?.startsWith('education.') && cls.fieldKey !== 'education.supervisor';

export function baseReport(ctx: FieldContext, cls: Classification, locale: Resume['locale']): FieldReport {
  return {
    fieldId: ctx.control.id,
    label: shortLabel(ctx.evidence[0]?.text) ?? UNNAMED_REQUIRED[locale],
    fieldKey: cls.fieldKey,
    section: cls.section,
    outcome: 'unmatched',
    confidence: cls.confidence,
  };
}

export function planFill(
  contexts: FieldContext[],
  classifications: Classification[],
  resume: Resume,
  files: Record<string, FileData> = {},
  opts: {
    now?: Date;
    presetId?: MappingPresetId;
    pageTitle?: string;
    pageUrl?: string;
    recipes?: readonly SiteRecipe[];
    /** Absent means the default: remind. */
    sensitiveFields?: SensitiveFieldMode;
    /** The page's company and job, for long-text drafts (jobContextOf). */
    job?: JobContext;
    /** The applicant's own long-text templates, per language. */
    answerTemplates?: Partial<Record<TemplateLang, Templates>>;
    /** How the whole page was read, when only part of it is planned. */
    page?: readonly Classification[];
  } = {},
): FillPlan {
  const hasInternshipSection = classifications.some((c) => c.section === 'internship');
  const matchingRecipes =
    opts.recipes && opts.recipes.length > 0 && opts.pageUrl
      ? matchRecipesForPage(opts.recipes, opts.pageUrl)
      : [];
  const steps: FillStep[] = [];
  const reports: FieldReport[] = [];
  let skillsInOneBox = false;

  contexts.forEach((ctx, i) => {
    const cls = classifications[i];
    if (!cls) return;
    const report = baseReport(ctx, cls, resume.locale);

    // Nothing to call it by and nothing to fill it from. If it is required the user still has to hear about it.
    if (ctx.evidence.length === 0 && !ctx.required) return;
    if (cls.reason === 'never_fill') {
      reports.push({ ...report, fieldKey: null, confidence: 1 });
      return;
    }

    // Check explicit SiteRecipe matches before falling back to heuristic classification.
    if (matchingRecipes.length > 0) {
      const recipeRes = resolveRecipeForControl(ctx, matchingRecipes, resume, {
        section: cls.section,
        hasInternshipSection,
        files,
        askedAs: report.label,
        ...(opts.now ? { now: opts.now } : {}),
        ...(opts.presetId ? { presetId: opts.presetId } : {}),
        ...(opts.pageTitle ? { pageTitle: opts.pageTitle } : {}),
        ...(opts.pageUrl ? { pageUrl: opts.pageUrl } : {}),
      });
      if (recipeRes.hit) {
        steps.push({
          fieldId: ctx.control.id,
          fieldKey: (recipeRes.hit.fieldKey ?? ('customAnswers.answer' as FieldKey)),
          intent: recipeRes.hit.intent,
          confidence: 1,
          source: recipeRes.hit.source,
          label: report.label,
          section: recipeRes.hit.section ?? cls.section,
        });
        return;
      }
      if (recipeRes.noDataFieldKey) {
        reports.push({
          ...report,
          fieldKey: recipeRes.noDataFieldKey,
          outcome: 'no_data',
          confidence: 1,
          ...(recipeRes.ruleSource ? { source: recipeRes.ruleSource } : {}),
        });
        return;
      }
    }
    const def = cls.fieldKey ? getFieldKeyDef(cls.fieldKey) : undefined;
    if (!cls.fieldKey || !def || cls.confidence < REVIEW_THRESHOLD - EPS) {
      reports.push({ ...report, fieldKey: null });
      return;
    }
    if (cls.confidence < FILL_THRESHOLD - EPS) {
      const keys = cls.candidates.length > 0 ? cls.candidates : [{ fieldKey: cls.fieldKey, confidence: cls.confidence }];
      reports.push({
        ...report,
        outcome: 'needs_review',
        candidates: keys.map((c) => ({ label: fieldKeyLabel(c.fieldKey, resume.locale), fieldKey: c.fieldKey })),
      });
      return;
    }

    // A field the applicant keeps to themselves stays empty, and the row tells them it is theirs to fill.
    if (isSensitiveFieldKey(cls.fieldKey) && opts.sensitiveFields !== 'fill') {
      reports.push({ ...report, outcome: 'needs_review', note: 'sensitive_held' });
      return;
    }

    const entryIndex = ctx.group?.index ?? 0;

    // A long-text question gets a draft the applicant reads in the side panel first; only a self evaluation that
    // fits whole is filled straight from the resume, as before.
    const kind = longTextKindOf(cls.fieldKey);
    if (kind) {
      const templates = opts.answerTemplates?.[langOf(resume)];
      const draft = draftLongText(kind, resume, {
        job: opts.job ?? {},
        entryIndex,
        limit: lengthLimitOf(ctx.control.el, ctx.evidence[0]?.text ?? ''),
        ...(templates ? { templates } : {}),
      });
      if (!draft) {
        reports.push({ ...report, outcome: 'no_data' });
        return;
      }
      if (isDraftKind(kind) || draft.cut) {
        reports.push({ ...report, outcome: 'needs_review', note: 'draft', value: draft.text, source: draft.source });
        return;
      }
    }

    const resolved =
      cls.fieldKey === 'contact.inNamedCountry'
        ? inNamedCountry(ctx, resume)
        : resolveValue(cls.fieldKey, resume, entryIndex, askedOnItsOwn(ctx, cls) ? 'other' : cls.section, {
            hasInternshipSection,
            askedAs: report.label,
            ...(ctx.sectionNote ? { sectionNote: ctx.sectionNote } : {}),
            ...(opts.now ? { now: opts.now } : {}),
            ...classYearFor(report.label, opts.pageTitle),
            ...(opts.sensitiveFields ? { sensitiveFields: opts.sensitiveFields } : {}),
          });
    if (!resolved) {
      reports.push({ ...report, outcome: 'no_data' });
      return;
    }
    const skills = cls.fieldKey === 'skills.name' ? everySkill(ctx, cls, opts.page ?? classifications, resume, report.label) : null;
    if (skills) {
      skillsInOneBox = true;
      steps.push({
        fieldId: ctx.control.id,
        fieldKey: cls.fieldKey,
        ...skills,
        confidence: cls.confidence,
        label: report.label,
        section: cls.section,
      });
      return;
    }
    const intent = toIntent(def, resolved.raw, ctx.control, resume.locale, {
      files,
      home: resume.contact.address,
      dialCode: resume.contact.phoneCountryCode.trim(),
      genderAnswer: resume.diversity.genderAnswer,
      askedAs: report.label,
      schoolCountry: schoolCountryAt(resume, resolved.source),
      ...(opts.presetId ? { presetId: opts.presetId } : {}),
      presetCtx: { resume, ...(opts.pageTitle ? { pageTitle: opts.pageTitle } : {}), ...(opts.pageUrl ? { pageUrl: opts.pageUrl } : {}) },
    });
    if (intent?.kind === 'multi' && cls.fieldKey === 'languages.certificate') {
      // An English level that takes several answers gets every English test held, each ticked on its own.
      const every = everyEnglishTest(resume, report.label, ctx.sectionNote ?? '');
      if (every) {
        steps.push({
          fieldId: ctx.control.id,
          fieldKey: cls.fieldKey,
          intent: every.intent,
          confidence: cls.confidence,
          source: every.source,
          label: report.label,
          section: cls.section,
        });
        return;
      }
      // Any other list of tests: which of them to tick is for the applicant, shown the resume's own answer.
      reports.push({ ...report, outcome: 'needs_review', value: intent.display, source: resolved.source });
      return;
    }
    if (!intent && def.type === 'period' && ctx.control.kind === 'date') {
      // A job still going, or a picker that holds one date: what to put is for the applicant to say.
      reports.push({ ...report, outcome: 'needs_review', source: resolved.source });
      return;
    }
    if (!intent) {
      // The data exists but this control cannot take it (e.g. a bool for a text box).
      reports.push({ ...report, outcome: 'no_data', source: resolved.source });
      return;
    }
    steps.push({
      fieldId: ctx.control.id,
      fieldKey: cls.fieldKey,
      intent,
      confidence: cls.confidence,
      source: resolved.source,
      label: report.label,
      section: cls.section,
    });
  });

  // A box that takes every skill leaves none waiting for a card.
  const demand = cardDemand(contexts, classifications, resume, hasInternshipSection).filter((d) => !(skillsInOneBox && d.section === 'skills'));
  return { steps, reports, cardDemand: demand };
}

/** The class the question or the page names (2026届), for 应届/往届. */
function classYearFor(label: string, pageTitle = ''): { classYear?: number } {
  const year = classYearOf(label) ?? classYearOf(pageTitle);
  return year ? { classYear: year } : {};
}

/** The answer depends on the country in the question, so it is worked out here where the question is known. */
function inNamedCountry(ctx: FieldContext, resume: Resume): { raw: boolean; source: string } | null {
  const asked = countryAskedAbout(ctx.evidence[0]?.text ?? '');
  const raw = asked ? livesInCountry(resume.contact.address.country, asked) : null;
  return raw === null ? null : { raw, source: 'contact.address.country' };
}

/** Per repeated section: cards on the page vs resume entries. Sections without controls are invisible here. */
function cardDemand(
  contexts: FieldContext[],
  classifications: Classification[],
  resume: Resume,
  hasInternshipSection: boolean,
): CardDemand[] {
  interface Bucket {
    section: SectionKey;
    groupKey: string | null;
    cards: Set<number>;
  }
  const buckets = new Map<string, Bucket>();
  contexts.forEach((ctx, i) => {
    const section = classifications[i]?.section;
    if (!section || !isArraySection(section)) return;
    const groupKey = ctx.group?.key ?? null;
    const id = `${section}|${groupKey ?? ''}`;
    let b = buckets.get(id);
    if (!b) buckets.set(id, (b = { section, groupKey, cards: new Set() }));
    if (ctx.group) b.cards.add(ctx.group.index);
  });
  const all = [...buckets.values()];
  // Stray ungrouped controls next to real cards are not an extra card.
  const kept = all.filter(
    (b) => b.groupKey !== null || !all.some((o) => o.section === b.section && o.groupKey !== null),
  );
  return kept.map((b) => ({
    section: b.section,
    groupKey: b.groupKey,
    // A grouped section has as many cards as distinct indexes; ungrouped controls form one implicit card.
    have: b.groupKey === null ? 1 : b.cards.size,
    need: entryCount(resume, b.section, hasInternshipSection),
  }));
}

const ARRAY_SECTIONS: ReadonlySet<SectionKey> = new Set<SectionKey>([
  'education', 'work', 'internship', 'projects', 'works', 'campus', 'awards', 'languages', 'certificates', 'skills',
  'family', 'referees',
]);
const isArraySection = (s: SectionKey) => ARRAY_SECTIONS.has(s);
