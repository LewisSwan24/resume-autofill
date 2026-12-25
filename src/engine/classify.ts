// Classify: score every control against the field-key dictionary, then assign keys globally (assign.ts).
import { askedOfResume } from './askedOfResume';
import { certificateAsked } from './certificateAsked';
import { GRADE_AND_SCALE } from './whichOne';
import { settleDatesByNeighbours } from './neighbourDates';
import { settlePlacesByNeighbours } from './neighbourPlaces';
import { datePartOf, type DatePart } from './datePart';
import { relativeAsked, whoseSection } from './relativeAsked';
import {
  FIELD_SYNONYMS,
  askedFor,
  plainLabelOf,
  isExactOnlySynonym,
  isExcluded,
  countryAskedAbout,
  isNeverFill,
  namesSpareAddressLine,
  isOtherPersonHeading,
  isResumeParser,
  matchSection,
  normalizeLabel,
  normalizedSimilarity,
} from '../dictionary';
import { ABOUT_SOMEONE_ELSE } from '../dictionary/sections';
import { FIELD_KEYS, getFieldKeyDef, type FieldKeyDef } from '../schema/fieldKeys';
import { assign, scopeKey } from './assign';
import type { Classification, Control, FieldContext, FieldKey, SectionKey } from './types';

export const FILL_THRESHOLD = 0.75;
export const REVIEW_THRESHOLD = 0.5;

// ---- tuning constants -----------------------------------------------------------------------------------

/** Added to the score of a key that legitimately appears in the control's section. */
const IN_SECTION_BONUS = 0.05;
/** Extra bonus when the section is the key's own (first listed) section: family.name beats emergencyContact.name in 家庭成员. */
const PRIMARY_SECTION_BONUS = 0.03;
/** The bonus only lifts evidence that is already a plausible match. */
const BONUS_MIN_RAW = 0.4;
/** basics.* / contact.* keys may appear in any section. */
const GLOBAL_MODULE_FACTOR = 0.9;
/** Any other key outside its sections (kept as a weaker candidate so "About you" can still reach selfIntroduction). */
const OUT_OF_SECTION_FACTOR = 0.85;
/** Penalty when the control kind cannot hold the key's value type. */
const TYPE_MISMATCH_FACTOR = 0.5;
/** A name/id attribute equal to a multi-word synonym ("linkedin_url") is deliberate: weigh it more than a fuzzy guess. */
const NAME_ID_DISTINCT_WEIGHT = 0.8;
/** Candidates this close to the best are ambiguous: none may exceed AMBIGUOUS_CAP (→ needs review). */
const AMBIGUITY_MARGIN = 0.02;
export const AMBIGUOUS_CAP = 0.7;
/** This many bare labels (name, email, phone...) under no heading read as one person's details. */
const MIN_BARE_LABELS_FOR_ONE_PERSON = 3;
/** Similarities below this are ignored. */
const MIN_SIMILARITY = 0.45;
const MIN_CANDIDATE = 0.3;
/** The whole of a question, word for word. */
const WORD_FOR_WORD = 0.98;
/** "Willing to relocate?", 是否接受加班: enough words to mean one thing under any heading. */
const saysItAll = (text: string): boolean => (/\p{Script=Han}/u.test(text) ? (text.match(/\p{Script=Han}/gu) ?? []).length >= 6 : text.trim().split(/\s+/).length >= 3);
const ASKED_ANYWHERE: ReadonlySet<string> = new Set(['questions', 'diversity', 'jobIntention']);
/** Inferred sections (no usable heading) are reported with a discount. */
const INFERRED_SECTION_FACTOR = 0.8;

const round3 = (n: number) => Math.round(n * 1000) / 1000;

// ---- synonym index --------------------------------------------------------------------------------------

interface Synonym {
  norm: string;
  exactOnly: boolean;
}
interface KeyEntry {
  def: FieldKeyDef;
  synonyms: Synonym[];
}

let keyEntries: KeyEntry[] | null = null;

function entries(): KeyEntry[] {
  if (!keyEntries) {
    keyEntries = FIELD_KEYS.map((def) => {
      const syn = FIELD_SYNONYMS[def.key];
      const all = syn ? [...syn.zh, ...syn.en] : [];
      const seen = new Set<string>();
      const synonyms: Synonym[] = [];
      for (const s of all) {
        const norm = normalizeLabel(s);
        if (!norm || seen.has(norm)) continue;
        seen.add(norm);
        synonyms.push({ norm, exactOnly: isExactOnlySynonym(s) });
      }
      return { def, synonyms };
    });
  }
  return keyEntries;
}

interface SimHit {
  key: FieldKey;
  sim: number;
  /** Exact equality with a multi-word synonym. */
  distinct: boolean;
}

/** A question that asks for X counts as the label X, a little below X said plainly. */
const ASKED_FACTOR = 0.95;
/**
 * "Your phone number" is the applicant's. Outside a section about someone else, a family member's or a referee's key
 * drops this far behind, so it no longer ties with the applicant's own.
 */
const YOURS_FACTOR = 0.9;

const simCache = new Map<string, SimHit[]>();
const MAX_SIM_CACHE = 4000;

/** Best similarity of one evidence text to every key (exclusion words and exact-only synonyms honoured). */
function similarityHits(text: string): SimHit[] {
  const norm = normalizeLabel(text);
  if (!norm) return [];
  if (GRADE_AND_SCALE.test(text)) return similarityHits('GPA');
  const asked = plainLabelOf(text);
  const askedNorm = asked ? normalizeLabel(asked) : '';
  const viaAsk = askedNorm !== '' && askedNorm !== norm;
  const cacheKey = viaAsk ? JSON.stringify([norm, askedNorm]) : norm;
  const cached = simCache.get(cacheKey);
  if (cached) return cached;
  const hits: SimHit[] = [];
  for (const { def, synonyms } of entries()) {
    let best = 0;
    let distinct = false;
    for (const s of synonyms) {
      let sim: number;
      if (s.exactOnly) sim = s.norm === norm ? 1 : 0;
      else sim = normalizedSimilarity(norm, s.norm);
      if (viaAsk) {
        const askedSim = ASKED_FACTOR * (s.exactOnly ? (s.norm === askedNorm ? 1 : 0) : normalizedSimilarity(askedNorm, s.norm));
        if (askedSim > sim) sim = askedSim;
      }
      if (sim > best) {
        best = sim;
        distinct = sim === 1 && s.norm.includes(' ');
      }
    }
    if (best < MIN_SIMILARITY) continue;
    if (isExcluded(def.key, text)) continue;
    hits.push({ key: def.key, sim: best, distinct });
  }
  if (simCache.size >= MAX_SIM_CACHE) simCache.clear();
  simCache.set(cacheKey, hits);
  return hits;
}

// ---- type compatibility ---------------------------------------------------------------------------------

function isSingleCheckbox(c: Control): boolean {
  return c.kind === 'checkbox' && !c.options;
}

/** 1 when a control of this kind can hold the key's value, else TYPE_MISMATCH_FACTOR. `part`: the piece of a date it takes. */
export function typeFactor(def: FieldKeyDef, control: Control, part: DatePart | null = null): number {
  const t = def.type;
  const kind = control.kind;
  if (kind === 'file') return t === 'file' ? 1 : TYPE_MISMATCH_FACTOR;
  if (t === 'file') return TYPE_MISMATCH_FACTOR;
  if (isSingleCheckbox(control)) return t === 'bool' ? 1 : TYPE_MISMATCH_FACTOR;
  if (kind === 'date') return t === 'date' || t === 'period' ? 1 : TYPE_MISMATCH_FACTOR;
  const text = kind === 'text' || kind === 'textarea' || kind === 'richtext';
  switch (t) {
    case 'bool':
      return text || kind === 'cascader' ? TYPE_MISMATCH_FACTOR : 1;
    case 'longtext':
      // The whole resume as text goes into no single line.
      if (def.key === 'misc.resumeText' && kind === 'text') return TYPE_MISMATCH_FACTOR;
      return kind === 'textarea' || kind === 'richtext' || kind === 'text' ? 1 : TYPE_MISMATCH_FACTOR;
    case 'date':
      return kind === 'text' || part ? 1 : TYPE_MISMATCH_FACTOR;
    case 'period':
      return text ? 1 : TYPE_MISMATCH_FACTOR;
    default:
      return 1;
  }
}

// ---- scoring --------------------------------------------------------------------------------------------

export interface ScoredCandidate {
  fieldKey: FieldKey;
  confidence: number;
  /** Weight of the strongest evidence behind this candidate (assignment tie-break). */
  weight: number;
  /** Confidence before the cap at 1: keeps strong candidates ordered (bonuses can lift several above 1). */
  score: number;
  /** A key of another part of the form than the one the control is in (a school's city under 基本信息). */
  elsewhere?: true;
}

export interface FieldScores {
  /** Captcha / password / consent control: never fill. */
  neverFill: boolean;
  /** Sorted by confidence desc. */
  candidates: ScoredCandidate[];
}

/** A question that names its country and only that: clear enough to fill, on a list with the answers on it. */
const ASKED_COUNTRY_CONFIDENCE = 0.85;
const RELATIVE_CONFIDENCE = 0.95;
/** Where a question about a place is about where the applicant is, not a job, a school or a project. */
const ABOUT_THE_APPLICANT = new Set<SectionKey>(['basics', 'contact', 'jobIntention', 'workRights', 'diversity', 'selfIntro', 'other']);

const ASKED_WITH_THE_NAME = new Set<FieldKey>(['education.degree', 'education.endDate', 'education.school', 'education.major']);

const WHOSE_IS_UNSAID = /^联系人(?:信息)?$/;
const BARE_COUNTRY = /^(?:所在)?国家(?:\s*[/／和或]?\s*地区)?\s*[*：:]?$|^country(?:\s*(?:\/|or)\s*region)?\s*[*:]?$/i;
const BARE_PLACE = /^所在地点?$/;

/** A key of a part of the form other than `section`, that no word in a label could bring here. */
function belongsElsewhere(def: FieldKeyDef, section: SectionKey | null): boolean {
  if (!section || def.sections.length === 0 || def.sections.includes(section)) return false;
  if ((section === 'basics' || section === 'jobIntention') && ASKED_WITH_THE_NAME.has(def.key)) return false;
  const module = def.key.split('.')[0];
  return module !== 'basics' && module !== 'contact';
}

/**
 * Modules whose words are shared with fields asked anywhere (作品附件 is the portfolio file on its own): their keys
 * count only inside their own section, and anywhere else, a page with no heading included, stand back.
 */
const SECTION_BOUND_MODULES: ReadonlySet<string> = new Set(['works', 'papers', 'training']);
/** Keys of other modules with words that mean the applicant, or the job sought, anywhere outside their own section. */
const SECTION_BOUND_KEYS: ReadonlySet<string> = new Set([
  'work.kind', 'work.companyIndustry', 'work.companySize', 'work.salary', 'work.reportsTo', 'work.teamSize', 'work.referenceName', 'work.referencePhone', 'work.mayContact',
  'projects.company', 'projects.teamSize', 'projects.tools', 'certificates.expiryDate', 'skills.years',
  'family.birthDate', 'family.age', 'family.education', 'family.address',
]);
const isSectionBound = (key: string): boolean => SECTION_BOUND_MODULES.has(key.split('.')[0]!) || SECTION_BOUND_KEYS.has(key);

/** Parts of a form with one entry per job, where a referee (证明人) and how to reach them may be asked. */
const REFEREE_ENTRY_SECTIONS: ReadonlySet<SectionKey> = new Set<SectionKey>(['work', 'internship']);
/** Phones that are never a referee's. */
const NOT_A_REFEREES_PHONE: ReadonlySet<string> = new Set(['contact.phone', 'family.phone', 'emergencyContact.phone']);

function sectionAdjust(def: FieldKeyDef, raw: number, section: SectionKey | null): number {
  if (!section) return isSectionBound(def.key) ? raw * OUT_OF_SECTION_FACTOR : raw;
  if (def.sections.includes(section)) {
    if (raw < BONUS_MIN_RAW) return raw;
    return raw + IN_SECTION_BONUS + (def.sections[0] === section ? PRIMARY_SECTION_BONUS : 0);
  }
  const module = def.key.split('.')[0];
  // "联系方式" under a referee is how to reach the referee, whatever else it could mean.
  // No word in the label can make it about the applicant there: at most, the applicant gets to look at it.
  if (ABOUT_SOMEONE_ELSE.has(section)) return Math.min(raw * OUT_OF_SECTION_FACTOR, AMBIGUOUS_CAP);
  // The applicant's own phone, a family member's or an emergency contact's never sits in an entry about a job:
  // 联系方式 on a Moka internship card is the referee's, next to 证明人. At most, the applicant gets to look at it.
  // An email or a phone after a school entry with no heading of its own is still the applicant's.
  if (NOT_A_REFEREES_PHONE.has(def.key) && REFEREE_ENTRY_SECTIONS.has(section)) return Math.min(raw * GLOBAL_MODULE_FACTOR, AMBIGUOUS_CAP);
  // 最高学历 and 毕业院校 sit with the name on many Chinese forms, about the latest schooling.
  if (section === 'basics' && ASKED_WITH_THE_NAME.has(def.key)) return raw;
  // Gender is asked with the voluntary questions as often as with the name.
  if (section === 'diversity' && def.key === 'basics.gender') return raw;
  // 投递信息 and 应聘信息 often head a whole short form, name and school included.
  if (section === 'jobIntention' && (module === 'basics' || module === 'contact' || ASKED_WITH_THE_NAME.has(def.key))) return raw;
  return raw * (module === 'basics' || module === 'contact' ? GLOBAL_MODULE_FACTOR : OUT_OF_SECTION_FACTOR);
}

/** A heading that is one other person, and nothing else. */
const OTHER_PERSON_TITLE = /^(?:担保人|保证人|介绍人|内推人|内部推荐人|引荐人|推荐老师|导师|指导老师|指导教师|辅导员|班主任|直属上级|直接上级|上级|部门负责人|室友|同行人|经办人|代理人|受益人|referrer|referred by|employee referral|supervisor|manager|line manager|current manager|guarantor|academic advisor|advisor|mentor|teacher|principal|representative|agent|beneficiary)(?:的)?(?:信息|情况|资料|基本信息|(?:'s)? ?(?:details|information|info|contact details))?$/i;

/** Words in a label that say it is about a relative, a referee or a person to call. */
const NAMES_SOMEONE_ELSE = /紧急|应急|家人|relative|relation to|member name|推荐人|证明人|介绍人|家属|家庭|家长|监护|亲属|成员|父|母|配偶|爱人|子女|关系|emergency|refer(?:ee|ence)|next of kin|family|parent|guardian|father|mother|spouse|partner|sibling|relationship/i;

/** Candidates for one control within `section` (null = unknown section: no bonus / penalty). */
const RANGE_CONFIDENCE = 0.9;

/**
 * A range picker holds a span and nothing else, so its part of the file says which one, whatever its label calls it.
 * With no part of the file to go by, only a label about a span or one of its ends can say.
 */
function rangeCandidates(candidates: ScoredCandidate[], section: SectionKey | null): ScoredCandidate[] {
  const own = section ? FIELD_KEYS.find((d) => d.type === 'period' && d.sections.includes(section)) : undefined;
  if (own) return [{ fieldKey: own.key, confidence: RANGE_CONFIDENCE, weight: 1, score: RANGE_CONFIDENCE }];
  if (section) return [];
  const spans = new Map<FieldKey, ScoredCandidate>();
  for (const c of candidates) {
    const key = c.fieldKey.replace(/\.(?:startDate|endDate)$/, '.period');
    if (getFieldKeyDef(key)?.type === 'period' && !spans.has(key)) spans.set(key, { ...c, fieldKey: key, confidence: Math.min(c.confidence, AMBIGUOUS_CAP) });
  }
  return [...spans.values()];
}

export function scoreField(ctx: FieldContext, section: SectionKey | null): FieldScores {
  if (ctx.evidence.some((e) => e.source === 'fine-print' || isNeverFill(e.text))) return { neverFill: true, candidates: [] };
  const el = ctx.control.el;
  if (namesSpareAddressLine(el.getAttribute('name')) || namesSpareAddressLine(el.id)) return { neverFill: true, candidates: [] };
  if (ctx.control.kind === 'file' && ctx.evidence.some((e) => isResumeParser(e.text))) return { neverFill: true, candidates: [] };
  // Worded differently every time, and the name of the country is the point. The plan works out the answer.
  if ((ctx.control.kind === 'select' || ctx.control.kind === 'radio') && (!section || ABOUT_THE_APPLICANT.has(section)) && countryAskedAbout(ctx.evidence[0]?.text ?? '')) {
    return { neverFill: false, candidates: [{ fieldKey: 'contact.inNamedCountry', confidence: ASKED_COUNTRY_CONFIDENCE, weight: 1, score: ASKED_COUNTRY_CONFIDENCE }] };
  }

  // Questions with a name in them: a tool, a language, a degree. Worked out from the resume in the plan.
  if (!ctx.group) {
    const asked = askedOfResume(ctx.evidence[0]?.text ?? '');
    const fits = asked && (asked.key === 'jobIntention.dayTime' ? ctx.control.kind === 'text' || ctx.control.kind === 'textarea' || ctx.control.kind === 'select' : asked.key === 'skills.askedYears' ? ctx.control.kind !== 'checkbox' && ctx.control.kind !== 'file' : ctx.control.kind === 'select' || ctx.control.kind === 'radio');
    if (asked && fits) return { neverFill: false, candidates: [{ fieldKey: asked.key, confidence: ASKED_COUNTRY_CONFIDENCE, weight: 1, score: ASKED_COUNTRY_CONFIDENCE }] };
  }

  // 教师资格证编号: the certificate is named, and which part of it is wanted.
  if (!ctx.group && (ctx.control.kind === 'text' || ctx.control.kind === 'textarea') && certificateAsked(ctx.evidence[0]?.text ?? '')) {
    return { neverFill: false, candidates: [{ fieldKey: 'certificates.named', confidence: ASKED_COUNTRY_CONFIDENCE, weight: 1, score: ASKED_COUNTRY_CONFIDENCE }] };
  }

  // 父亲姓名 is that relative's, on any part of the form and beside 母亲姓名.
  const relative = relativeAsked(ctx.evidence[0]?.text ?? '', ctx.sectionTitle);
  if (relative && ctx.control.kind !== 'file' && typeFactor(getFieldKeyDef(relative.key)!, ctx.control, datePartOf(ctx.control, ctx.evidence[0]?.text ?? '')) === 1) {
    return { neverFill: false, candidates: [{ fieldKey: relative.key, confidence: RELATIVE_CONFIDENCE, weight: 1, score: RELATIVE_CONFIDENCE }] };
  }

  // A legend / nearby heading that merely repeats the section title says nothing about the field itself
  // (unless it is all we have).
  const title = ctx.sectionTitle ? normalizeLabel(ctx.sectionTitle) : null;
  // A "title" that is a question ("Are you over 18 years?", "What's your email?") is the field's own question,
  // which a section never is.
  const titleAsks = ctx.sectionTitle !== undefined && ctx.sectionTitle !== null && (/[?？]\s*$/.test(ctx.sectionTitle) || askedFor(ctx.sectionTitle) !== null);
  const repeatsTitle = (e: FieldContext['evidence'][number]) =>
    title !== null && !titleAsks && (e.source === 'legend' || e.source === 'nearby-text') && normalizeLabel(e.text) === title;
  const usable = ctx.evidence.filter((e) => !repeatsTitle(e));
  const evidence = usable.length > 0 ? usable : ctx.evidence;

  // Asked of the applicant ("What's your email?", "请填写你的邮箱"), outside a section about someone else.
  const askedOfYou = (!section || !ABOUT_SOMEONE_ELSE.has(section)) && evidence.some((e) => askedFor(e.text) !== null);
  const part = datePartOf(ctx.control, ctx.evidence[0]?.text ?? '');
  const parts = new Map<FieldKey, { miss: number; weight: number }>();
  const whole = new Set<FieldKey>();
  for (const e of evidence) {
    for (const hit of similarityHits(e.text)) {
      const def = getFieldKeyDef(hit.key);
      if (!def) continue;
      const weight = e.source === 'name-id' && hit.distinct ? NAME_ID_DISTINCT_WEIGHT : e.weight;
      const s = hit.sim * weight * typeFactor(def, ctx.control, part);
      const acc = parts.get(hit.key) ?? { miss: 1, weight: 0 };
      if (hit.sim >= WORD_FOR_WORD && s > 0 && typeFactor(def, ctx.control, part) === 1 && saysItAll(e.text)) whole.add(hit.key);
      acc.miss *= 1 - s; // noisy-OR
      acc.weight = Math.max(acc.weight, weight);
      parts.set(hit.key, acc);
    }
  }

  const candidates: ScoredCandidate[] = [];
  for (const [fieldKey, { miss, weight }] of parts) {
    const def = getFieldKeyDef(fieldKey)!;
    // Under a project or an award the bare word is where that was, and the resume has no such place.
    if (fieldKey === 'basics.currentLocation' && section && !def.sections.includes(section) && evidence.some((e) => BARE_PLACE.test(normalizeLabel(e.text)))) continue;
    // 导师 under an internship, a project or a club is the mentor there, not anyone from school.
    // Among someone's own details it is the one from school.
    if (fieldKey === 'education.supervisor' && section !== 'education' && section !== 'basics') continue;
    // 英语水平 outside a card of languages asks for the whole of it: every test with its score. Boxes to tick are ticked test by test.
    if (section !== 'languages' && parts.has('languages.english') && fieldKey === (ctx.control.multiple ? 'languages.english' : 'languages.certificate') && parts.has('languages.certificate')) continue;
    // 姓名（中文） beside 姓名拼音 or 英文名: the name in Chinese, and no other.
    if (/^basics\.(?:fullName|givenName|familyName)$/.test(fieldKey) && parts.has('basics.chineseName') && evidence.some((e) => /^(?:姓名|名字|name)\s*[(（]?\s*(?:中文|chinese)\s*[)）]?$/i.test(e.text.trim()))) continue;
    // A country with no heading above it is where the applicant lives, not where a school is.
    if (fieldKey === 'education.country' && !section && parts.has('contact.addressCountry') && evidence.some((e) => BARE_COUNTRY.test(e.text.trim()))) continue;
    const someoneElses = def.sections.length > 0 && def.sections.every((s) => ABOUT_SOMEONE_ELSE.has(s));
    // A yes or no asked in full means the same under Eligibility, Availability or a heading of the site's own.
    const raw = Math.min(1, 1 - miss);
    const anywhere = whole.has(fieldKey) && ASKED_ANYWHERE.has(fieldKey.split('.')[0]!) && !isSectionBound(fieldKey) && (!section || !ABOUT_SOMEONE_ELSE.has(section));
    const adjusted = round3((anywhere ? Math.max(raw, sectionAdjust(def, raw, section)) : sectionAdjust(def, raw, section)) * (askedOfYou && someoneElses ? YOURS_FACTOR : 1));
    // Where neither a heading nor the label speaks of anyone else, a relative's job or a referee's phone is only a guess.
    // It still ties with the applicant's own: a bare 姓名 may be anyone's.
    const guess = someoneElses && !section && !evidence.some((e) => NAMES_SOMEONE_ELSE.test(e.text));
    const score = adjusted;
    if (score >= MIN_CANDIDATE) candidates.push({ fieldKey, confidence: guess ? Math.min(score, AMBIGUOUS_CAP) : Math.min(1, score), weight, score, ...(belongsElsewhere(def, section) ? { elsewhere: true as const } : {}) });
  }
  candidates.sort((a, b) => b.score - a.score || b.weight - a.weight);
  if (ctx.control.dateRange) return { neverFill: false, candidates: rangeCandidates(candidates, section) };
  // 联系人 could be the applicant being reached or someone else to reach. Whoever is looking can tell; the page does not say.
  // 担保人, 内推人信息, 导师信息: a name and a phone there are that person's.
  if (title && (WHOSE_IS_UNSAID.test(title) || (OTHER_PERSON_TITLE.test(title) && !section))) {
    for (const c of candidates) c.confidence = Math.min(c.confidence, AMBIGUOUS_CAP);
  }
  // A span with no part of the file around it does not say whose.
  if (!section) {
    for (const c of candidates) if (getFieldKeyDef(c.fieldKey)?.type === 'period') c.confidence = Math.min(c.confidence, AMBIGUOUS_CAP);
  }

  // Several keys tie for the top: the label does not say which one it is.
  const top = candidates[0];
  if (top && top.confidence > AMBIGUOUS_CAP) {
    const close = candidates.filter((c) => top.score - c.score < AMBIGUITY_MARGIN);
    // All of them: a key below the tie must not outrank it by having been left uncapped.
    if (close.length > 1) for (const c of candidates) c.confidence = Math.min(c.confidence, AMBIGUOUS_CAP);
  }
  return { neverFill: false, candidates };
}

// ---- sections -------------------------------------------------------------------------------------------

export interface SectionResult {
  section: SectionKey | null;
  confidence: number;
  /** True when guessed from the field itself rather than read from a heading. */
  inferred?: boolean;
}

/**
 * Section of a control: its heading via `matchSection`; without a usable heading, the primary section
 * of the best field match (discounted).
 */
export function classifySection(ctx: FieldContext): SectionResult {
  if (ctx.sectionTitle) {
    if (whoseSection(ctx.sectionTitle)) return { section: 'family', confidence: 1 };
    const m = matchSection(ctx.sectionTitle);
    if (m) return { section: m.section, confidence: m.confidence };
  }
  const best = scoreField(ctx, null).candidates[0];
  const def = best ? getFieldKeyDef(best.fieldKey) : undefined;
  if (!best || !def || best.confidence < REVIEW_THRESHOLD) return { section: null, confidence: 0 };
  return { section: def.sections[0] ?? null, confidence: round3(best.confidence * INFERRED_SECTION_FACTOR), inferred: true };
}

// ---- entry point ----------------------------------------------------------------------------------------

const isApplicantKey = (key: FieldKey): boolean => {
  const module = key.split('.')[0];
  return module === 'basics' || module === 'contact';
};

/** The one applicant key among the candidates tied for the top, if the control has such a tie. */
function tiedApplicantCandidate(scores: FieldScores): ScoredCandidate | null {
  const top = scores.candidates[0];
  if (!top) return null;
  const tied = scores.candidates.filter((c) => top.score - c.score < AMBIGUITY_MARGIN);
  if (tied.length < 2) return null;
  const own = tied.filter((c) => isApplicantKey(c.fieldKey));
  return own.length === 1 && own[0]!.score > AMBIGUOUS_CAP ? own[0]! : null;
}

/**
 * A bare "Email" under no heading may be anyone's, so alone it goes to review. On a page that is clearly
 * the applicant's own form it is the applicant's: some other field asks about the applicant outright,
 * or several bare labels together read as one person's details.
 */
function settleBareLabels(contexts: FieldContext[], scores: FieldScores[], sections: SectionResult[]): void {
  const bare = scores.flatMap((_, i) => {
    if (sections[i]!.section && !sections[i]!.inferred) return [];
    // Most headings on a flat form are the job title or "Apply". "Who referred you?" is about someone else.
    const title = contexts[i]!.sectionTitle;
    return title && isOtherPersonHeading(title) ? [] : [i];
  });
  const ties = bare.flatMap((i) => {
    const cand = tiedApplicantCandidate(scores[i]!);
    return cand ? [{ i, cand }] : [];
  });
  const outright = bare.some((i) => {
    const top = scores[i]!.candidates[0];
    if (!top || top.confidence < FILL_THRESHOLD) return false;
    return isApplicantKey(top.fieldKey) || top.fieldKey === 'attachments.resume';
  });
  if (!outright && ties.length < MIN_BARE_LABELS_FOR_ONE_PERSON) return;
  for (const { i, cand } of ties) {
    const s = scores[i]!;
    cand.confidence = Math.min(1, cand.score);
    s.candidates = [cand, ...s.candidates.filter((c) => c !== cand)];
    const def = getFieldKeyDef(cand.fieldKey);
    sections[i] = { section: def?.sections[0] ?? null, confidence: round3(cand.confidence * INFERRED_SECTION_FACTOR), inferred: true };
  }
}

/**
 * The resume keeps one rank, the one in the major. An entry that asks for 专业排名 as well as 班级排名 or 年级排名 gets it
 * there, whichever comes first; the others are left to the applicant.
 */
function settleRanks(contexts: FieldContext[], scores: FieldScores[], sections: SectionResult[]): void {
  const label = (i: number) => contexts[i]!.evidence[0]?.text ?? '';
  const ranks = contexts.flatMap((ctx, i) => (scores[i]!.candidates[0]?.fieldKey === 'education.ranking' ? [{ i, scope: scopeKey(ctx, sections[i]!.section) }] : []));
  const inMajor = new Set(ranks.filter(({ i }) => /专业/.test(label(i))).map((r) => r.scope));
  for (const { i, scope } of ranks) {
    if (inMajor.has(scope) && !/专业/.test(label(i))) scores[i]!.candidates = scores[i]!.candidates.filter((c) => c.fieldKey !== 'education.ranking');
  }
}

/**
 * 紧急联系人, 与本人关系, 紧急联系人电话 among the applicant's own details: the relationship is that person's, as the boxes
 * on either side say.
 */
function settleRelationship(contexts: FieldContext[], scores: FieldScores[]): void {
  const about = (i: number): boolean => {
    const top = scores[i]?.candidates[0];
    return !!top && top.confidence >= FILL_THRESHOLD && top.fieldKey.startsWith('emergencyContact.') && contexts[i]!.sectionRoot === contexts[i - 1]?.sectionRoot;
  };
  contexts.forEach((ctx, i) => {
    const own = scores[i]!.candidates.find((c) => c.fieldKey === 'emergencyContact.relationship');
    if (!own || own.confidence > AMBIGUOUS_CAP || scores[i]!.candidates[0]!.score - own.score >= AMBIGUITY_MARGIN || i === 0) return;
    const before = scores[i - 1]!.candidates[0];
    const named = !!before && before.confidence >= FILL_THRESHOLD && before.fieldKey.startsWith('emergencyContact.') && contexts[i - 1]!.sectionRoot === ctx.sectionRoot;
    if (!named && !about(i + 1)) return;
    own.confidence = FILL_THRESHOLD + 0.05;
    scores[i]!.candidates = [own, ...scores[i]!.candidates.filter((c) => c !== own && c.fieldKey !== 'family.relationship')];
  });
}

/** The widget always takes the number with its code, and any other box that says so by example or in words. */
function takesDialCode(el: HTMLElement): boolean {
  if (el.closest('.PhoneInput')) return true;
  return (el.getAttribute('placeholder') ?? '').trim().startsWith('+') || /country code/i.test(el.getAttribute('aria-label') ?? '');
}

/** A list to pick from: a select, a radio group or a group of boxes. */
const listsChoices = (c: Control): boolean =>
  c.kind === 'select' || c.kind === 'radio' || (c.kind === 'checkbox' && (c.options?.length ?? 0) > 1);

/** Classification of every control: sections, scores, then one global assignment (see assign.ts). */
export function classifyAll(contexts: FieldContext[]): Classification[] {
  const sections = contexts.map(classifySection);
  // An inferred section is reported but never fed back into scoring (it would confirm its own guess).
  const scores = contexts.map((ctx, i) => scoreField(ctx, sections[i]!.inferred ? null : sections[i]!.section));
  settleBareLabels(contexts, scores, sections);
  settleRanks(contexts, scores, sections);
  settleRelationship(contexts, scores);
  settleDatesByNeighbours(contexts, scores, sections);
  settlePlacesByNeighbours(contexts, scores, sections);
  const assigned = assign(
    contexts,
    scores,
    sections.map((s) => s.section),
  );
  // Given a bare number, such a widget guesses the country. With a code box beside it, the code goes there.
  const hasCodeBox = assigned.some((cls) => cls.fieldKey === 'contact.phoneCountryCode');
  // "Visa type" over a list of kinds of visa (Student, Temporary Graduate…) is answered by the work-rights status,
  // unless another question on the page asks for that.
  const statusAsked = assigned.some((cls) => cls.fieldKey === 'workRights.status');
  // 项目成果 asks for the results only beside a box for the description. As a project's one long box it takes all of it.
  const scopes = contexts.map((ctx, i) => scopeKey(ctx, assigned[i]!.section));
  const described = new Set(scopes.filter((_, i) => assigned[i]!.fieldKey === 'projects.description'));
  return assigned.map((cls, i) => {
    const control = contexts[i]!.control;
    if (cls.fieldKey === 'projects.outcomes' && !described.has(scopes[i]!)) return { ...cls, fieldKey: 'projects.description' as const };
    if (cls.fieldKey === 'contact.phone' && !hasCodeBox && takesDialCode(control.el)) return { ...cls, fieldKey: 'contact.phoneFull' as const };
    if (cls.fieldKey === 'workRights.visaType' && !statusAsked && listsChoices(control)) return { ...cls, fieldKey: 'workRights.status' as const };
    return cls;
  });
}
