// Option dictionary lookup and the option matcher used when filling select / radio / checkbox controls.
import type { OptionMatch } from '../drivers/types';
import type { OptionInfo } from '../engine/types';
import { OPTION_SYNONYMS, SAYS_MORE } from './optionData';
import { compactKey, containsPhrase, hasCjk, normalizeLabel } from './normalize';
import { HEDGES, isOnlyThisCode, saysOnly } from './sameAnswer';
import { labelSimilarity } from './similarity';

export { OPTION_SYNONYMS };

// ------------------------------------------------------------------ confidence per tier

const CONF_SYNONYM = 0.95;
const CONF_SYNONYM_CONTAINMENT = 0.85;
const CONF_EXACT = 1;
const CONF_DIAL_CODE = 0.9;
const MIN_FUZZY = 0.85;
const FUZZY_MARGIN = 0.1;
const MIN_FUZZY_LENGTH = 4;
const MIN_CONTAIN_RATIO = 0.5;

// ------------------------------------------------------------------ placeholders

const PLACEHOLDER_LATIN =
  /^[\s\-–—_.…]*(?:please\s+)?(?:select|choose|pick)(?:\s+(?:one|an?\s+option|an?\s+item|an?\s+value|option|item|value|from\s+(?:the\s+)?list))?[\s\-–—_.…]*$/i;
const PLACEHOLDER_CJK = /^[\s\-–—_.…]*请(?:选择|选)[\s\S]*$/;
const PLACEHOLDER_DASHES = /^[\s\-–—_.…]*$/;
/** A search box offering to take what was typed: `Create "x"`, not an answer. */
const CREATE_ROW = /^\s*(?:create|add|use|创建|添加|新增|使用)\s*["'“‘「『]/i;

/** Empty-value, blank, "请选择…", "Select…" and "---" entries are prompts, not choices. */
export function isPlaceholderOption(o: OptionInfo): boolean {
  if (o.value === '') return true;
  const label = o.label.trim();
  return PLACEHOLDER_DASHES.test(label) || PLACEHOLDER_CJK.test(label) || PLACEHOLDER_LATIN.test(label) || CREATE_ROW.test(label);
}

// ------------------------------------------------------------------ synonym indexes

interface DomainIndex {
  /** code → compact keys of its synonyms */
  keys: Map<string, Set<string>>;
  /** compact key → codes that list it */
  owners: Map<string, Set<string>>;
}

const indexCache = new Map<string, DomainIndex>();

function domainIndex(domain: string): DomainIndex | undefined {
  const table = OPTION_SYNONYMS[domain];
  if (!table) return undefined;
  let idx = indexCache.get(domain);
  if (!idx) {
    idx = { keys: new Map(), owners: new Map() };
    for (const [code, syns] of Object.entries(table)) {
      const set = new Set(syns.map(compactKey));
      idx.keys.set(code, set);
      for (const k of set) {
        const owners = idx.owners.get(k) ?? new Set<string>();
        owners.add(code);
        idx.owners.set(k, owners);
      }
    }
    indexCache.set(domain, idx);
  }
  return idx;
}

/**
 * Canonical code for `value` within `domain`: the value itself when it is a code, else the single code
 * whose synonym list contains it. `undefined` when unknown or ambiguous.
 */
export function resolveCode(domain: string | null, value: string): string | undefined {
  if (!domain) return undefined;
  const idx = domainIndex(domain);
  if (!idx) return undefined;
  const v = value.trim();
  if (idx.keys.has(v)) return v;
  if (idx.keys.has(v.toLowerCase())) return v.toLowerCase();
  const owners = idx.owners.get(compactKey(v));
  return owners?.size === 1 ? [...owners][0] : undefined;
}

// ------------------------------------------------------------------ matching helpers

interface Cand {
  index: number;
  norm: string;
  key: string;
  label: string;
}

function candidates(options: OptionInfo[]): Cand[] {
  const out: Cand[] = [];
  options.forEach((o, index) => {
    if (o.disabled || isPlaceholderOption(o)) return;
    const norm = normalizeLabel(o.label);
    if (norm) out.push({ index, norm, key: compactKey(o.label), label: o.label });
  });
  return out;
}

const NEGATION = /(?<![a-z])(?:no|not|non|never|without)(?![a-z])|n't|[不否无没非未勿]/;
const hasNegation = (norm: string) => NEGATION.test(norm);

/** Containment in either direction with length ratio ≥ 0.5; returns the ratio or 0. */
function containmentRatio(a: string, b: string): number {
  const [longer, shorter] = a.length >= b.length ? [a, b] : [b, a];
  if (!shorter || shorter.length === longer.length) return 0;
  const ratio = shorter.length / longer.length;
  if (ratio < MIN_CONTAIN_RATIO || !containsPhrase(longer, shorter)) return 0;
  return ratio;
}

function result(hits: Cand[], confidence: number): OptionMatch | null {
  if (hits.length === 0) return null;
  if (hits.length === 1) return { status: 'matched', index: hits[0]!.index, confidence };
  return { status: 'ambiguous', candidates: hits.map((h) => h.index) };
}

const NONE: OptionMatch = { status: 'none' };

/** Codes whose options often repeat the question after the yes or no. */
const REPEATS_THE_QUESTION: ReadonlySet<string> = new Set(['yesNo', 'diversity']);
/** 不愿透露性别, "Prefer not to disclose my gender": declining says nothing, whatever it goes on to name. */
const DECLINES: ReadonlySet<string> = new Set(['undisclosed', 'prefer_not_to_say']);
/** 是，但不愿透露: it has answered already. */
const ANSWERS_FIRST = /^(?:是|有|否|无|男|女|(?:yes|no|male|female)(?![a-z]))|但|(?<![a-z])but(?![a-z])/;

/** 高中/中专/技校, "Diploma or Certificate", 985/211: one of several, and the answer is among them. */
function namesItAmongOthers(c: Cand, own: ReadonlySet<string>, more: ReadonlySet<string>): boolean {
  const parts = c.label.split(/\s*[/／、|]\s*|或|\s+or\s+/i).filter((p) => p.trim());
  return parts.length > 1 && parts.some((p) => own.has(compactKey(p)) && !more.has(compactKey(p)));
}

const LEADING_ANSWER = /^(yes|no)(?![a-z])[\s,.:;–—-]*/;
const SAYS_NOT = /(?<![a-z])(?:not|no|never|cannot)(?![a-z])|n't(?![a-z])/;
/** What a sentence and its denial differ in, beside the not: "have … or", "do not have … and". */
const SMALL_WORDS = /(?<![a-z])(?:cannot|can't|won't|not|no|never|do|does|did|and|or|any|an?|been|will|can|currently)(?![a-z])|n't(?![a-z])/g;

/**
 * "Yes, I have a disability" beside "No, I do not have a disability": one sentence and its denial, so they say no more
 * than yes and no. Without the yes and no in front only where the question is about the person (diversity): "I can" and
 * "I cannot" may answer a question asked the other way round.
 */
function sentenceAndDenial(domain: string, code: string, cands: Cand[]): Cand | null {
  if (code !== 'yes' && code !== 'no') return null;
  const read = cands.map((c) => {
    const text = c.label.normalize('NFKC').replace(/[‘’]/g, "'").toLowerCase().trim();
    const said = LEADING_ANSWER.exec(text)?.[1] ?? '';
    const rest = text.replace(LEADING_ANSWER, '');
    return { c, said, denies: SAYS_NOT.test(rest), core: rest.replace(SMALL_WORDS, ' ').replace(/[^a-z0-9]+/g, ' ').trim() };
  });
  const pairs = read.flatMap((a) =>
    read.flatMap((b) => {
      if (a.denies || !b.denies || !a.core || a.core !== b.core) return [];
      const marked = a.said === 'yes' && b.said === 'no';
      return marked || (domain === 'diversity' && !a.said && !b.said) ? [{ yes: a.c, no: b.c }] : [];
    }),
  );
  return pairs.length === 1 ? pairs[0]![code] : null;
}

/** Tier (a): options equal to a synonym of `code`, then synonym containment guarded against other codes. */
function matchSynonymGroup(domain: string, code: string, text: string, cands: Cand[]): OptionMatch | null {
  const idx = domainIndex(domain)!;
  const own = idx.keys.get(code)!;
  const more = new Set((SAYS_MORE[domain]?.[code] ?? []).map(compactKey));
  const exact = cands.filter((c) => own.has(c.key));
  // 丈夫 is read as a spouse, and a spouse is not known to be a husband. The resume's own word is another matter.
  const plain = exact.filter((c) => !more.has(c.key) || c.key === compactKey(text));
  if (plain.length > 0) return result(plain, CONF_SYNONYM);
  if (exact.length > 0) return exact.length === 1 ? NONE : result(exact, CONF_SYNONYM);

  const synNorms = OPTION_SYNONYMS[domain]![code]!.filter((s) => !more.has(compactKey(s))).map(normalizeLabel);
  const long = synNorms.filter((n) => (hasCjk(n) ? [...n].length >= 2 : n.length >= 4));
  const hits = cands.filter((c) => {
    const owners = idx.owners.get(c.key);
    if (owners && !owners.has(code)) return false; // the option is another code's label
    if (!long.some((syn) => containmentRatio(c.norm, syn) > 0 && hasNegation(c.norm) === hasNegation(syn))) return false;
    if (DECLINES.has(code)) return !ANSWERS_FIRST.test(c.norm);
    return REPEATS_THE_QUESTION.has(domain) ? !HEDGES.test(c.norm) : isOnlyThisCode(c.norm, synNorms);
  });
  if (hits.length > 0) return result(hits, CONF_SYNONYM_CONTAINMENT);
  if (!REPEATS_THE_QUESTION.has(domain)) return DECLINES.has(code) ? null : result(cands.filter((c) => namesItAmongOthers(c, own, more)), CONF_SYNONYM_CONTAINMENT);
  const one = sentenceAndDenial(domain, code, cands);
  return one ? result([one], CONF_SYNONYM_CONTAINMENT) : null;
}

/**
 * Whether two labels are close enough to be one name, written longer or shorter. For telling an entry that is already on
 * the page from one that is not, never for giving an answer: `matchOption` does that, and takes nothing that is only near.
 */
export function isNearName(a: string, b: string): boolean {
  return compactKey(a) === compactKey(b) || containmentRatio(normalizeLabel(a), normalizeLabel(b)) > 0 || (a.length >= MIN_FUZZY_LENGTH && labelSimilarity(a, b) >= MIN_FUZZY);
}

/**
 * What follows a place name: a comma, a region code ending the label or followed by a comma, or the region
 * written in Chinese, which a search service puts straight after the name ("Canberra 澳大利亞首都特區澳洲").
 */
const REGION_AFTER_PLACE = /^(?:\s*,|\s+[A-Z]{2,4}(?:\s*,|\s*$)|\s*\p{Script=Han})/u;

/** Options that are the named place followed by its region: "Brisbane" ↔ "Brisbane QLD, Australia". */
export function placeOptions(name: string, options: OptionInfo[]): number[] {
  const text = name.trim();
  if (text.length < MIN_FUZZY_LENGTH || hasCjk(text)) return [];
  const prefix = text.toLowerCase();
  return candidates(options)
    .filter((c) => {
      const label = options[c.index]!.label.trim();
      return label.toLowerCase().startsWith(prefix) && REGION_AFTER_PLACE.test(label.slice(text.length));
    })
    .map((c) => c.index);
}

const DIAL_CODE = /^\+?(\d{1,4})$/;

/**
 * Pick the option that best represents `value`.
 *
 * - `value` may be a canonical code of `domain` (e.g. 'master', 'yes'), a boolean (→ yes/no), free text,
 *   or an array (only the first element is considered; callers handle multi-select).
 * - Codes (and free text that is a synonym of exactly one code) use the domain's synonym group and never
 *   fall through to fuzzy matching. Free text cascades: exact → dial code → unique containment → fuzzy.
 * - An option that says more than `value` is never chosen, however near it is (./sameAnswer.ts).
 * - Several equally good options yield `ambiguous`; the first option is never used as a fallback.
 * - Placeholders (`请选择`, `Select…`, empty value) and disabled options are never chosen.
 */
export function matchOption(
  domain: string | null,
  value: string | string[] | boolean,
  options: OptionInfo[],
): OptionMatch {
  const first = Array.isArray(value) ? value[0] : value;
  if (first === undefined) return NONE;

  let text: string;
  let effectiveDomain = domain;
  let code: string | undefined;
  if (typeof first === 'boolean') {
    code = first ? 'yes' : 'no';
    if (!effectiveDomain || !OPTION_SYNONYMS[effectiveDomain]?.[code]) effectiveDomain = 'yesNo';
    text = code;
  } else {
    text = first.trim();
    code = resolveCode(effectiveDomain, text);
  }
  if (!text) return NONE;

  const cands = candidates(options);
  if (cands.length === 0) return NONE;

  if (code && effectiveDomain) {
    const group = matchSynonymGroup(effectiveDomain, code, text, cands);
    if (group) return group;
    // Codes never reach containment/fuzzy tiers; only a literal label equal to the text may still match.
    return result(cands.filter((c) => c.key === compactKey(text)), CONF_EXACT) ?? NONE;
  }

  // (b) exact normalized equality
  const key = compactKey(text);
  const exact = result(cands.filter((c) => c.key === key), CONF_EXACT);
  if (exact) return exact;

  // dial codes: "+61" ↔ "Australia (+61)", but not "+1-242"
  const dial = DIAL_CODE.exec(text);
  if (dial) {
    const re = new RegExp(`\\+${dial[1]}(?![\\d-])`);
    const hit = result(cands.filter((c) => re.test(c.norm)), CONF_DIAL_CODE);
    if (hit) return hit;
  }

  // (c) unique containment, length ratio ≥ 0.5
  const norm = normalizeLabel(text);
  const same = cands.filter((c) => saysOnly(text, options[c.index]!.label));
  const contained = same
    .map((c) => ({ c, ratio: containmentRatio(c.norm, norm) }))
    .filter((x) => x.ratio > 0);
  if (contained.length > 0) {
    const best = Math.max(...contained.map((x) => x.ratio));
    return result(contained.map((x) => x.c), 0.7 + 0.2 * best) ?? NONE;
  }

  // (d) fuzzy: ≥ 0.85 and clear of the runner-up by 0.1
  if (same.length > 0 && norm.length >= MIN_FUZZY_LENGTH) {
    const scored = same.map((c) => ({ c, s: labelSimilarity(text, options[c.index]!.label) }));
    const best = Math.max(...scored.map((x) => x.s));
    if (best >= MIN_FUZZY) {
      const near = scored.filter((x) => best - x.s < FUZZY_MARGIN);
      return result(near.map((x) => x.c), best) ?? NONE;
    }
  }
  return NONE;
}

// ------------------------------------------------------------------ numbers

/** A span of numbers an option stands for; an open end leaves its own number out. */
interface Span {
  lo: number;
  hi: number;
  loOpen?: boolean;
  hiOpen?: boolean;
}

const NUMBER = String.raw`(\d+(?:\.\d+)?)\s*(k|千|万|w)?`;
const RANGE = new RegExp(String.raw`${NUMBER}[^\d]{0,4}?\s*(?:-|–|—|~|～|至|到|\bto\b)\s*${NUMBER}`);
const ONE_NUMBER = new RegExp(NUMBER, 'g');
const SCALE: Record<string, number> = { k: 1e3, 千: 1e3, 万: 1e4, w: 1e4 };
/** An option that means none at all, once its unit is gone: 无, 暂无, None, No experience. */
const NOTHING = /^(?:无|没有|暂无|零|none|nil|zero|no)$/;
const UNIT_WORDS = /份|个|家|年|月|天|日|周|人|次|相关|经验|years?|months?|days?|weeks?|offers?|experience|\s/g;
const AT_MOST = /及以下|或以下|以内|or less|or fewer|at most|up to|≤|<=/;
const BELOW = /以下|不足|少于|不到|未满|less than|fewer than|under|below|</;
const AT_LEAST = /及以上|或以上|以上|or more|and above|and over|at least|\+|≥|>=/;
const ABOVE = /超过|大于|多于|more than|over|>/;

const scaled = (n: string, unit: string | undefined): number => Number(n) * (unit ? SCALE[unit]! : 1);

function spanOf(label: string): Span | null {
  const t = label.normalize('NFKC').toLowerCase().trim();
  const range = RANGE.exec(t);
  if (range) {
    // "10-20万": the unit written once at the end is the unit of both.
    const unit = range[4] ?? range[2];
    return { lo: scaled(range[1]!, range[2] ?? unit), hi: scaled(range[3]!, unit) };
  }
  const numbers = [...t.matchAll(ONE_NUMBER)];
  if (numbers.length === 0) return NOTHING.test(t.replace(UNIT_WORDS, '')) ? { lo: 0, hi: 0 } : null;
  if (numbers.length > 1) return null;
  const n = scaled(numbers[0]![1]!, numbers[0]![2]);
  if (AT_MOST.test(t)) return { lo: -Infinity, hi: n };
  if (BELOW.test(t)) return { lo: -Infinity, hi: n, hiOpen: true };
  if (AT_LEAST.test(t)) return { lo: n, hi: Infinity };
  if (ABOVE.test(t)) return { lo: n, hi: Infinity, loOpen: true };
  return { lo: n, hi: n };
}

const holds = (s: Span, n: number): boolean =>
  (s.loOpen ? n > s.lo : n >= s.lo) && (s.hiOpen ? n < s.hi : n <= s.hi);

/**
 * The option whose count or range holds `n`: "2" or "1-2份" for 2, "5年以上" or "5+ years" for 7, 无 for 0. Two ranges
 * that both hold it, as "1-3年" and "3-5年" for 3, are ambiguous, never a guess.
 */
export function matchNumber(n: number, options: OptionInfo[]): OptionMatch {
  const spans = new Map(candidates(options).map((c) => [c, spanOf(options[c.index]!.label)] as const));
  const hits = [...spans].filter(([, span]) => span !== null && holds(span, n)).map(([c]) => c);
  // An option that says the number itself ("No experience" for 0) beats a range that only holds it ("Less than 2").
  const exact = hits.filter((c) => spans.get(c)!.lo === n && spans.get(c)!.hi === n);
  return result(exact.length ? exact : hits, CONF_EXACT) ?? NONE;
}
