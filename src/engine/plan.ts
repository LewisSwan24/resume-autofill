// Plan: turn contexts + classifications + resume into fill steps, reports for everything that will not
// be filled, and the number of cards each repeated section needs.
import { relativeOfLine } from './relativeAsked';
import { refereeAsked, refereesFor, type RefereeCard } from './refereeKind';
import { askKey } from '../library/askKey';
import { rightsWithoutSponsor } from './rightsAndSponsorship';
import { rightsAskedNear } from './rightsCountry';
import { ASKED_OF_RESUME, answerFromResume, askedOfResume } from './askedOfResume';
import { askedWithUnit } from './unitBeside';
import { OWN_ANSWER_KEY, oneOfAKind, ownAnswer } from './ownAnswers';
import { applyTaught, taughtIn } from '../library/taught';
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
import { schoolingAt } from './schoolingOptions';
import type { Classification, FieldContext, FieldKey, FieldReport, SectionKey } from './types';
import { languageOf } from './languageAsked';
import { matchSection } from '../dictionary/sections';
import { isPresentJob, isPriorJob, isPriorSchooling, isStreetNumber, levelAsked, sectionLevel, type LevelAsked } from './whichOne';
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

/** What was asked, whole: the country, the unit or the year may be its last words, which a row's label cuts off. */
const askedInFull = (ctx: FieldContext, shown: string): string => ctx.evidence[0]?.text.slice(0, 400) ?? shown;

const MAX_REPORT_LABEL = 80;
/** A row is named by a label. All there may be to name it by is a passage, and a row does not show a passage. */
const shortLabel = (text: string | undefined): string | undefined =>
  text && text.length > MAX_REPORT_LABEL ? `${text.slice(0, MAX_REPORT_LABEL)}…` : text;

/**
 * 毕业时间 on a form with no part for schools: asked once, away from any card, so it means the highest schooling. Not a
 * supervisor, who away from a card is someone else's.
 */
export const askedOnItsOwn = (ctx: FieldContext, cls: Classification): boolean =>
  cls.section === 'education' && !ctx.group && (!ctx.sectionRoot || (matchSection(ctx.sectionTitle ?? '') === null && !sectionLevel(ctx.sectionTitle) && !isPriorSchooling(ctx.sectionTitle))) && !!cls.fieldKey?.startsWith('education.') && cls.fieldKey !== 'education.supervisor';

export function baseReport(ctx: FieldContext, cls: Classification, locale: Resume['locale']): FieldReport {
  return {
    fieldId: ctx.control.id,
    label: shortLabel(ctx.evidence[0]?.shown ?? ctx.evidence[0]?.text) ?? UNNAMED_REQUIRED[locale],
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
  let once: ReadonlySet<string> | undefined;
  const asking = contexts.map((c, i) => ({ key: classifications[i]?.fieldKey ?? null, // An answer such as "Australian citizen" says the country as well as the question would.
    label: [c.evidence[0]?.text ?? '', ...(c.control.options ?? []).slice(0, 20).map((o) => o.label)].join(' ') }));
  const highestCard = aboutTheHighest(contexts, classifications);
  const refereeCard = (ctx: FieldContext): RefereeCard => {
    const asked = refereeAsked(ctx.evidence[0]?.text ?? '') ?? refereeAsked(ctx.sectionTitle ?? '');
    return { key: `${asked ?? ''}|${ctx.sectionTitle ?? ''}|${ctx.group?.index ?? 0}`, asked };
  };
  const refereeOf = refereesFor(contexts.flatMap((c, i) => (classifications[i]?.fieldKey?.startsWith('referees.') ? [refereeCard(c)] : [])), resume, localDay(opts.now ?? new Date()));
  const jobCards = classifications.some((c, i) => c.fieldKey?.startsWith('work.') && contexts[i]!.group);
  /** "Previous jobs" after "Current or most recent job". */
  const priorJob = (ctx: FieldContext): boolean =>
    isPriorJob(ctx.sectionTitle) && (contexts.some((c, i) => isPresentJob(c.sectionTitle) && !!classifications[i]?.fieldKey?.startsWith('work.')) || classifications.some((c, i) => /^work\.(?:company|position)/.test(c.fieldKey ?? '') && c.confidence >= FILL_THRESHOLD && contexts[i]!.sectionTitle !== ctx.sectionTitle && !isPriorJob(contexts[i]!.sectionTitle)));
  /** "Prior tertiary study" after "Your degree". On a form with no other part for schooling it is simply the last one. */
  const priorCard = (ctx: FieldContext): boolean =>
    isPriorSchooling(ctx.sectionTitle) && [null, 'highest'].includes(levelAsked(ctx.evidence[0]?.text ?? '')) && classifications.some((c, i) => contexts[i]!.levelAbove !== 'high_school' && /^education\.(?:school|major|degree|schoolAndMajor)$/.test(c.fieldKey ?? '') && c.confidence >= FILL_THRESHOLD && !isPriorSchooling(contexts[i]!.sectionTitle) && [null, 'highest'].includes(sectionLevel(contexts[i]!.sectionTitle)));
  /** Worked out only when there is an answer to give. */
  const onlyOnes = (): ReadonlySet<string> =>
    (once ??= resume.customAnswers.length === 0 ? new Set() : oneOfAKind(contexts.flatMap((c, i) => (c.evidence.length > 0 && classifications[i] ? [baseReport(c, classifications[i], resume.locale).label] : []))));

  contexts.forEach((ctx, i) => {
    const cls = classifications[i];
    if (!cls) return;
    const report = baseReport(ctx, cls, resume.locale);
    /** The label as the rules read it; the report shows it as the page has it. */
    const said = shortLabel(ctx.evidence[0]?.text) ?? report.label;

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
        askedAs: askedInFull(ctx, report.label),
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
      const intent = !ctx.group && onlyOnes().has(askKey(report.label)) ? ownAnswer(report.label, ctx.control, resume) : null;
      if (intent) {
        steps.push({ fieldId: ctx.control.id, fieldKey: OWN_ANSWER_KEY, intent, confidence: 1, source: OWN_ANSWER_KEY, label: report.label, section: cls.section });
        return;
      }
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

    if (ASKED_OF_RESUME.has(cls.fieldKey)) {
      // The applicant's own answer to this very question goes before one worked out.
      const own = onlyOnes().has(askKey(report.label)) ? ownAnswer(report.label, ctx.control, resume) : null;
      const asked = own ? null : askedOfResume(ctx.evidence[0]?.text ?? '');
      const answer = asked ? answerFromResume(asked, resume, localDay(opts.now ?? new Date())) : null;
      const intent = own ?? (answer ? toIntent(def, answer.raw, ctx.control, resume.locale, {}) : null);
      if (intent) steps.push({ fieldId: ctx.control.id, fieldKey: own ? OWN_ANSWER_KEY : cls.fieldKey, intent, confidence: own ? 1 : cls.confidence, source: own ? OWN_ANSWER_KEY : answer!.source, label: report.label, section: cls.section });
      // The resume does not say: a question like any other the page has.
      else reports.push({ ...report, fieldKey: null });
      return;
    }

    // 主要业绩 in a part of its own, on a form with a card for each job: about all of them, and not the first.
    if (cls.fieldKey === 'work.description' && !ctx.group && jobCards && /业绩|成就|achievement/i.test(report.label)) {
      reports.push({ ...report, outcome: 'no_data' });
      return;
    }

    const askedAs = askedWithUnit(askedInFull(ctx, report.label), cls.fieldKey, ctx);
    const resolved =
      cls.fieldKey === 'contact.inNamedCountry'
        ? inNamedCountry(ctx, resume)
        : resolveValue(meantBy(cls.fieldKey, said, classifications), resume, entryIndex, askedOnItsOwn(ctx, cls) ? 'other' : cls.section, {
            hasInternshipSection,
            askedAs,
            ...rightsNear(asking, i),
            ...(ctx.sectionNote ? { sectionNote: ctx.sectionNote } : {}),
            ...(ctx.sectionTitle ? { sectionTitle: ctx.sectionTitle } : {}),
            ...(opts.now ? { now: opts.now } : {}),
            ...(ctx.group ? { oneOfMany: true } : {}),
            ...(cls.fieldKey.startsWith('family.') ? { relativeOfLine: relativeOfLine(ctx.control.el) } : {}),
            ...(cls.fieldKey.startsWith('referees.') && refereeOf.has(refereeCard(ctx).key) ? { referee: refereeOf.get(refereeCard(ctx).key)! } : {}),
            ...(cls.fieldKey.startsWith('work.') ? { oneJob: !ctx.group && (!jobCards || /current|most recent|present|现|目前|当前|最近/i.test(ctx.sectionTitle ?? '')), priorJob: priorJob(ctx) || (ctx.jobBefore ?? false) } : {}),
            ...(cls.fieldKey === 'languages.proficiency' && !ctx.group && (ctx.control.kind === 'textarea' || ctx.control.kind === 'text') && !/英语|english/i.test(report.label) && !classifications.some((c) => c.fieldKey === 'languages.language') ? { wholeAnswer: true } : {}),
            ...(cls.fieldKey === 'contact.addressStreet' && contexts.some((c) => c.sectionRoot === ctx.sectionRoot && isStreetNumber(c.evidence[0]?.text)) ? { streetNumberApart: true } : {}),
            ...(cls.fieldKey.startsWith('education.') && ctx.levelAbove ? { levelAbove: ctx.levelAbove } : {}),
            ...(cls.section === 'education' ? { highestCard: highestCard(ctx), priorCard: priorCard(ctx) } : {}),
            ...classYearFor(askedInFull(ctx, report.label), opts.pageTitle),
            ...(opts.sensitiveFields ? { sensitiveFields: opts.sensitiveFields } : {}),
          });
    if (!resolved) {
      reports.push({ ...report, outcome: 'no_data' });
      return;
    }
    const skills = cls.fieldKey === 'skills.name' ? everySkill(ctx, cls, opts.page ?? classifications, resume, said) : null;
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
      ...(cls.fieldKey === 'jobIntention.salaryMin' && resolved.raw === resume.jobIntention.salaryMin && resume.jobIntention.salaryMax !== null ? { salaryTop: resume.jobIntention.salaryMax } : {}),
      dialCode: resume.contact.phoneCountryCode.trim(),
      genderAnswer: resume.diversity.genderAnswer,
      rights: resume.workRights.status,
      unsponsored: /visa|holiday/.test(resume.workRights.status ?? '') && rightsWithoutSponsor(resume.workRights) === true,
      english: resume.languages.find((l) => languageOf(l) === 'en' && l.proficiency)?.proficiency ?? null,
      askedAs,
      schooling: schoolingAt(resume, resolved.source),
      ...(opts.presetId ? { presetId: opts.presetId } : {}),
      presetCtx: { resume, ...(opts.pageTitle ? { pageTitle: opts.pageTitle } : {}), ...(opts.pageUrl ? { pageUrl: opts.pageUrl } : {}) },
    });
    if (intent?.kind === 'multi' && cls.fieldKey === 'languages.certificate') {
      // An English level that takes several answers gets every English test held, each ticked on its own.
      const every = everyEnglishTest(resume, said, ctx.sectionNote ?? '');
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
    if (intent && cls.fieldKey === 'jobIntention.availableFrom' && resolved.source === cls.fieldKey && isPast(resume.jobIntention.availableFrom, localDay(opts.now ?? new Date()))) {
      // Saved months ago, and that day has gone by: nobody can start then.
      reports.push({ ...report, outcome: 'needs_review', value: resume.jobIntention.availableFrom, source: resolved.source });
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
  const told = applyTaught(steps, taughtIn(resume));
  // Nothing to act on: it is the way they want it.
  for (const s of told.empty) reports.push({ fieldId: s.fieldId, label: s.label, fieldKey: s.fieldKey, section: s.section ?? null, outcome: 'no_control', confidence: s.confidence, note: 'told_empty' });
  return { steps: told.steps, reports, cardDemand: demand };
}

/** 中文名 beside 中文姓 is the given name; alone it is the whole name. */
const meantBy = (key: FieldKey, label: string, page: readonly Classification[]): FieldKey =>
  key === 'basics.givenName' && /^\s*(?:\d{1,2}\s*[.、．)）]\s*)?(?:请问)?(?:(?:您|你)的)?(?:中文名|名字|中文名字)(?:是什么)?\s*[:：*＊?？]*\s*$/.test(label) && !page.some((c) => c.fieldKey === 'basics.familyName') ? 'basics.fullName' : key;

/**
 * 最高学历, 毕业院校 and 专业 on the only schooling card ask about one schooling, the highest. On one of several cards
 * the same words are about the entry that card is for.
 */
function aboutTheHighest(contexts: FieldContext[], classifications: Classification[]): (ctx: FieldContext) => boolean | undefined {
  const part = (c: FieldContext) => c.group?.key ?? `|${c.sectionTitle ?? ''}`;
  const cards = new Map<string, Set<number>>();
  const says = new Set<string>();
  contexts.forEach((c, i) => {
    if (classifications[i]?.section !== 'education') return;
    if (!cards.has(part(c))) cards.set(part(c), new Set());
    cards.get(part(c))!.add(c.group?.index ?? 0);
    if (classifications[i]?.fieldKey === 'education.degree' && levelAsked(c.evidence[0]?.text ?? '') === 'highest') says.add(part(c));
  });
  const withSchool = new Set(contexts.flatMap((c, i) => (classifications[i]?.fieldKey === 'education.school' ? [part(c)] : [])));
  // Rows of 实习/项目, whose part of the form nothing here knows, are no cards of schools.
  const manyCards = [...cards].some(([p, c]) => c.size > 1 && withSchool.has(p));
  return (ctx) => {
    // One card and no way to add another: the highest schooling, whichever way round the resume lists them. The same goes
    // for 研究方向 below a table of schools, on no row of it.
    if (!ctx.group && !(manyCards && withSchool.has(part(ctx)))) return true;
    if ((cards.get(part(ctx))?.size ?? 0) > 1) return false;
    return says.has(part(ctx)) ? true : undefined;
  };
}

const localDay = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** 2026-07-01, or 2026-07 once that month is over. */
const isPast = (day: string, today: string): boolean => /^\d{4}-\d{2}/.test(day) && day < today.slice(0, day.length);

/** The class the question or the page names (2026届), for 应届/往届. */
function rightsNear(asking: { key: string | null; label: string }[], i: number): { rightsNear?: string } {
  const near = rightsAskedNear(asking, i);
  return near ? { rightsNear: near } : {};
}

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
  'education', 'work', 'internship', 'projects', 'works', 'papers', 'training', 'campus', 'awards', 'languages', 'certificates', 'skills',
  'family', 'referees',
]);
const isArraySection = (s: SectionKey) => ARRAY_SECTIONS.has(s);
