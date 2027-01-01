// String similarity used by the classifier and the option matcher.
import { containsPhrase, hasCjk, normalizeLabel } from './normalize';

/** A text in Latin letters, taken apart. */
interface Words {
  count: number;
  /** What it is about: without the words every question has. */
  content: ReadonlySet<string>;
  /** Those again, in order, without the ones about attaching a file, each in the singular. */
  own: string[];
  /** All of it written together, in the singular. */
  joined: string;
}

interface Shape {
  chars: string[];
  /** Nothing but Han characters, and any Chinese, Japanese or Korean at all. */
  allHan: boolean;
  cjk: boolean;
  words: Words | null;
  grams: Map<string, number>;
  /** Number of bigrams, repeats counted: characters minus one. */
  total: number;
}

/**
 * A label is compared with every synonym of the dictionary, so what each string is made of is worked out once and kept:
 * rebuilding them for every pair took most of a scan's time on a long form.
 */
const shapeCache = new Map<string, Shape>();
const MAX_SHAPE_CACHE = 20_000;

function shapeOf(s: string): Shape {
  const known = shapeCache.get(s);
  if (known) return known;
  const chars = [...s];
  const grams = new Map<string, number>();
  for (let i = 0; i + 1 < chars.length; i++) {
    const g = chars[i]! + chars[i + 1]!;
    grams.set(g, (grams.get(g) ?? 0) + 1);
  }
  const made = { chars, allHan: ALL_HAN.test(s), cjk: hasCjk(s), words: null, grams, total: Math.max(0, chars.length - 1) };
  if (shapeCache.size >= MAX_SHAPE_CACHE) shapeCache.clear();
  shapeCache.set(s, made);
  return made;
}

/** Without two characters in a row in common, no pair gets past this (0.4 of a full Jaro–Winkler, and nothing else). */
const MOST_APART = 0.4;

/**
 * Of many known texts, the ones `normalizedSimilarity` could put at `floor` or above for a given text. All others come
 * out lower for certain, so they need not be compared: most of a dictionary has nothing in common with a question.
 */
export function createNeighbours(known: Iterable<string>, floor: number): (text: string) => ReadonlySet<string> {
  const all = new Set(known);
  if (floor <= MOST_APART) return () => all;
  const holding = new Map<string, string[]>();
  const tiny: string[] = [];
  for (const k of all) {
    const { grams, total } = shapeOf(k);
    if (total === 0) tiny.push(k);
    for (const g of grams.keys()) {
      const at = holding.get(g);
      if (at) at.push(k);
      else holding.set(g, [k]);
    }
  }
  return (text) => {
    const { grams, total } = shapeOf(text);
    if (total === 0) return all;
    const near = new Set(tiny);
    for (const g of grams.keys()) for (const k of holding.get(g) ?? []) near.add(k);
    return near;
  };
}

/** Sørensen–Dice coefficient on character bigrams (multiset). Strings shorter than 2 chars only match when equal. */
export function dice(a: string, b: string): number {
  if (a === b) return a.length === 0 ? 0 : 1;
  const ga = shapeOf(a);
  const gb = shapeOf(b);
  if (ga.total === 0 || gb.total === 0) return 0;
  const [few, many] = ga.grams.size <= gb.grams.size ? [ga.grams, gb.grams] : [gb.grams, ga.grams];
  let common = 0;
  for (const [g, n] of few) common += Math.min(n, many.get(g) ?? 0);
  return (2 * common) / (ga.total + gb.total);
}

// Used again for every pair: marks of the characters matched, one array for each side.
let marksA = new Uint8Array(256);
let marksB = new Uint8Array(256);

function jaro(a: string[], b: string[]): number {
  if (a.length === 0 && b.length === 0) return 1;
  if (a.length === 0 || b.length === 0) return 0;
  const window = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  if (marksA.length < a.length) marksA = new Uint8Array(a.length * 2);
  if (marksB.length < b.length) marksB = new Uint8Array(b.length * 2);
  const aMatched = marksA.fill(0, 0, a.length);
  const bMatched = marksB.fill(0, 0, b.length);
  let matches = 0;
  for (let i = 0; i < a.length; i++) {
    const lo = Math.max(0, i - window);
    const hi = Math.min(b.length - 1, i + window);
    for (let j = lo; j <= hi; j++) {
      if (!bMatched[j] && a[i] === b[j]) {
        aMatched[i] = 1;
        bMatched[j] = 1;
        matches++;
        break;
      }
    }
  }
  if (matches === 0) return 0;
  let transpositions = 0;
  let k = 0;
  for (let i = 0; i < a.length; i++) {
    if (!aMatched[i]) continue;
    while (!bMatched[k]) k++;
    if (a[i] !== b[k]) transpositions++;
    k++;
  }
  const m = matches;
  return (m / a.length + m / b.length + (m - transpositions / 2) / m) / 3;
}

/** Jaro–Winkler similarity (prefix scale 0.1, up to 4 prefix chars, boost only when Jaro > 0.7). */
export function jaroWinkler(a: string, b: string): number {
  const ca = shapeOf(a).chars;
  const cb = shapeOf(b).chars;
  const j = jaro(ca, cb);
  if (j <= 0.7) return j;
  let prefix = 0;
  while (prefix < 4 && prefix < ca.length && prefix < cb.length && ca[prefix] === cb[prefix]) prefix++;
  return j + prefix * 0.1 * (1 - j);
}

/** Words every question has. Two sentences that share only these are not about the same thing. */
const SMALL_WORDS = new Set(
  ('a an and any are as at be been but by can could did do does for from had has have how i if in into is it its many ' +
    'may me much my no not of on or our please should so than that the their them there this to was we were what when ' +
    'where which who why will with would yes you your').split(' '),
);

function wordsIn(s: string): Words {
  const shape = shapeOf(s);
  if (shape.words) return shape.words;
  const all = s.split(/[^a-z0-9]+/).filter(Boolean);
  const content = all.filter((w) => !SMALL_WORDS.has(w));
  return (shape.words = { count: all.length, content: new Set(content), own: content.filter((w) => !FILE_ACT_WORDS.has(w)).map(singular), joined: singular(s.replace(/[^a-z0-9]+/g, '')) });
}

/** How a yes or no question opens and closes in Chinese, whatever it asks about. */
const ZH_ASKING = /^(?:请问)?(?:您|你|本人)?(?:目前|现在|当前|曾经|曾)?(?:是否|有无|有没有|能否|可否|是不是)(?:曾经|已经|曾|已)?(?:愿意|能够|可以|接受|服从|同意|具有|具备|拥有|持有|存在|有|受过|受到过|是)?(?:过)?/;
const ZH_CLOSING = /(?:工作|学习)?(?:经历|经验|情况|记录)$/;

/** 是否有实习经历 and 是否有海外经历 share all but the two characters that matter. Those have to be shared too. */
function asksTheSame(a: string, b: string): boolean {
  if (!ZH_ASKING.test(a) || !ZH_ASKING.test(b)) return true;
  const [pa, pb] = [a, b].map((t) => new Set(t.replace(ZH_ASKING, '').replace(ZH_CLOSING, '')));
  if (pa!.size === 0 || pb!.size === 0) return pa!.size === pb!.size;
  const shared = [...pa!].filter((c) => pb!.has(c)).length;
  return shared * 2 >= Math.min(pa!.size, pb!.size) * 2 - 1 || shared * 2 > Math.max(pa!.size, pb!.size);
}

/**
 * Letters are good at spotting a typo and poor at comparing sentences: long questions look alike because of
 * "are you" and "how many". From four words on, most of what the longer text is about must be shared.
 */
function aboutTheSameThing(a: string, b: string): boolean {
  const [sa, sb] = [shapeOf(a), shapeOf(b)];
  if (sa.allHan && sb.allHan) return asksTheSame(a, b);
  if (sa.cjk || sb.cjk) return true;
  const [wa, wb] = [wordsIn(a), wordsIn(b)];
  if (Math.max(wa.count, wb.count) < 4) return true;
  const [ca, cb] = [wa.content, wb.content];
  let shared = 0;
  for (const x of ca) if (cb.has(x)) shared++;
  return shared * 2 > Math.max(ca.size, cb.size);
}

/** Edits between two words, a swap of neighbours counting as one. */
function editDistance(a: string, b: string): number {
  let before: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(last[j]! + 1, row[j - 1]! + 1, last[j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) best = Math.min(best, before[j - 2]! + 1);
      row[j] = best;
    }
    before = last;
    last = row;
  }
  return last[b.length]!;
}

/** "Current" and "currency" share a stem and differ too much for a typo. */
const MAX_TYPO_SHARE = 0.2;

const singular = (w: string): string => w.replace(/ies$/, 'y').replace(/(ss|x|ch|sh)es$/, '$1').replace(/s$/, '');

/** Typing rarely misses the first letter, and one letter away from there is often another word: "Sender", "Estate". */
function isTypoOf(sa: string, sb: string): boolean {
  if (sa === sb) return true;
  if (sa[0] !== sb[0]) return false;
  const most = MAX_TYPO_SHARE * Math.max(sa.length, sb.length);
  return Math.abs(sa.length - sb.length) <= most && editDistance(sa, sb) <= most;
}

/** Words about the act of attaching a file, and not about which file it is. */
const FILE_ACT_WORDS = new Set(['upload', 'choose', 'file', 'attach', 'drag', 'drop']);
/** From this many words on, one different word no longer changes the meaning: "need" or "require" visa sponsorship. */
const MANY_WORDS = 4;

/**
 * "Current pay" and "current age" share most of their letters and mean different things. Each word of a short
 * label has to be there in the other one, give or take a typo. Written together, as in "postcode", also counts.
 */
function sharesItsWords(a: string, b: string): boolean {
  if (shapeOf(a).cjk || shapeOf(b).cjk) return true;
  const [all, others] = [wordsIn(a), wordsIn(b)];
  const [wa, wb] = [all.own, others.own];
  if (wa.length === 0 || wb.length === 0) return true;
  // Small words count here: "date of birth" written together is "dateofbirth".
  if (all.count !== others.count && all.joined === others.joined) return true;
  const [fewer, more] = wa.length <= wb.length ? [wa, wb] : [wb, wa];
  if (fewer.length >= MANY_WORDS) return true;
  return fewer.every((w) => more.some((m) => isTypoOf(w, m)));
}

/** Enough to put a question in front of the user, and too little to fill it. */
const PHRASE_IN_QUESTION = 0.55;
const MIN_PHRASE_WORDS = 3;

/** What can follow a name in Chinese and still be about the same thing. */
const SAME_SUBJECT_TAIL = /^(?:名称|名字|全称|简称|信息|号码|号|账号|帐号|中文)$/;
const HAN = /\p{Script=Han}/u;
const ALL_HAN = /^\p{Script=Han}+$/u;
const MIN_HAN_OVERLAP = 0.5;

/**
 * Chinese puts what a phrase is about at its end: 公司规模 is a size and 工作年限 a number of years, whatever they start
 * with. So words at the start of a label name its subject only if nothing but a word like 名称 comes after them.
 */
/** A measure, and the unit a form writes after it in brackets: 实习时长（月）, 工作年限（年）, 期望月薪（元）. */
const MEASURE_END = /(?:时长|天数|年限|年数|月数|数量|人数|个数|月薪|年薪|薪资|薪酬|工资|待遇|期限|周期)$/;
const UNIT_TAIL = /^(?:年|月|天|日|周|小时|元|万|万元|千元|份|个|人)$/;

function endsOnAnotherSubject(longer: string, shorter: string): boolean {
  const tail = longer.slice(longer.lastIndexOf(shorter) + shorter.length);
  if (UNIT_TAIL.test(tail) && MEASURE_END.test(shorter)) return false;
  return HAN.test(tail) && !SAME_SUBJECT_TAIL.test(tail);
}

function containment(longer: string, shorter: string): number {
  if (!shorter || shorter.length >= longer.length) return 0;
  if (!containsPhrase(longer, shorter)) return 0;
  if (hasCjk(shorter) && endsOnAnotherSubject(longer, shorter)) return 0;
  const ratio = shorter.length / longer.length;
  if (ratio >= 0.5) return 0.9 * (0.8 + 0.2 * ratio);
  if (hasCjk(shorter)) return 0;
  const said = shorter.split(/[^a-z0-9]+/).filter((w) => w && !SMALL_WORDS.has(w));
  return said.length >= MIN_PHRASE_WORDS ? PHRASE_IN_QUESTION : 0;
}

/**
 * Label similarity in [0, 1]: max of exact (1), containment (0.81–0.9, scaled by length ratio ≥ 0.5,
 * word-bounded for latin text) and a fuzzy blend 0.6·dice + 0.4·Jaro–Winkler. Inputs are normalized first.
 */
export function labelSimilarity(a: string, b: string): number {
  return normalizedSimilarity(normalizeLabel(a), normalizeLabel(b));
}

/** The most `jaroWinkler` can come to for texts of these lengths: every character of the shorter found, in order, from the first on. */
function mostJaroWinkler(a: number, b: number): number {
  const jaro = (2 + Math.min(a, b) / Math.max(a, b)) / 3;
  return jaro <= 0.7 ? jaro : jaro + 0.4 * (1 - jaro);
}

/**
 * `labelSimilarity` for inputs that already went through `normalizeLabel` (hot path of the classifier). Two texts that
 * come out below `floor` may be given any lower number: whoever asks has no use for it.
 */
export function normalizedSimilarity(na: string, nb: string, floor = 0): number {
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const [longer, shorter] = na.length >= nb.length ? [na, nb] : [nb, na];
  const contain = containment(longer, shorter);
  if (!aboutTheSameThing(na, nb) || !sharesItsWords(na, nb)) return contain;
  const overlap = dice(na, nb);
  const [sa, sb] = [shapeOf(na), shapeOf(nb)];
  // Nothing below could bring these two up to what is asked for.
  if (floor > 0 && 0.6 * overlap + 0.4 * mostJaroWinkler(sa.chars.length, sb.chars.length) < floor - 1e-9) return contain;
  // A different start or end is a different field: 工作年限 and 工作地点, 专业类别 and 行业类别. Only a little of the middle
  // can vary: 毕业学校名称 and 毕业院校名称, though not 学校类型 and 学历类型.
  if (sa.allHan && sb.allHan && (na[0] !== nb[0] || na[na.length - 1] !== nb[nb.length - 1] || overlap < MIN_HAN_OVERLAP)) return contain;
  const fuzzy = 0.6 * overlap + 0.4 * jaroWinkler(na, nb);
  return Math.max(contain, fuzzy);
}
