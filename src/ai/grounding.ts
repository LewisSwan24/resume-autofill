// What a drafted answer claims, checked against the resume it was drafted from. A local model can write a number, a
// year, an employer or a tool the applicant never gave it; each one is found here so the applicant can check it
// before the draft goes anywhere. Pure: no DOM, no storage, no network.
import { toSimplified } from '../dictionary/normalize';
import type { Resume } from '../schema';
import { buildResumeCorpus, tokenize } from './bm25';

export type ClaimKind = 'number' | 'year' | 'name';

export interface DraftClaim {
  text: string;
  kind: ClaimKind;
}

/** A claim the resume does not hold, and where it stands in the draft. */
export interface PlacedClaim extends DraftClaim {
  start: number;
  end: number;
}

export interface DraftSentence {
  text: string;
  start: number;
  end: number;
  /** Which line of the draft it is on, so a list keeps its lines when a sentence is taken out. */
  line: number;
  /** The claims in it that the resume does not hold. */
  claims: PlacedClaim[];
  /** The resume entry it reads most like, when it reads like one. */
  source?: string;
}

export interface DraftGrounding {
  ok: boolean;
  /** Each claim the resume does not hold, once, in the order the draft makes them. */
  unsupported: DraftClaim[];
  sentences: DraftSentence[];
  /** The resume entries the sentences come from, once each. */
  sources: string[];
}

// A date written with its month counts as its year; anything else that is a number counts as written. A digit glued
// to letters ("p99", "K8s", "3D") names a thing, not an amount.
const TOKEN =
  /(?<![A-Za-z0-9.])(?:((?:19|20)\d{2})\s*[-./年]\s*\d{1,2}(?:\s*月)?(?!\d)|(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(%|[kKmM](?![A-Za-z])|万|千|倍)?(?![A-Za-z0-9]))/g;
const YEAR = /^(?:19|20)\d{2}$/;
/** "1. ", "2) ", "3、": a list's own numbers. */
const ORDINAL = /^\s*\d+[.)、]\s*$/;

/** Words that start with a capital and name nothing in particular. */
const COMMON_CAPITALS = new Set([
  'I', 'Im', 'Ive', 'Id', 'Ill',
  'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December',
  'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday',
  'English', 'Chinese', 'Mandarin', 'Cantonese',
  'AI', 'API', 'APIs', 'UI', 'UX', 'KPI', 'KPIs', 'MVP', 'QA', 'HR', 'IT', 'CEO', 'CTO', 'PhD', 'OK',
]);
const CAPITAL_WORD = /[A-Z][A-Za-z0-9&+'’.-]*/g;
const ORG = /[\p{Script=Han}A-Za-z0-9]{1,16}?(?:有限责任公司|股份有限公司|有限公司|公司|集团|大学|学院|银行|研究院|研究所|工作室|实验室|医院)/gu;
/** What stands before a name in a Chinese sentence: "我在", "后来加入". */
const ZH_LEAD = /^(?:我们|我|曾经|曾|先后|后来|随后|之后|并且|并|还|也|在|于|到|去|加入|进入|就职|任职|供职|实习|工作|担任|作为|和|与|及|的|了)+/u;

const STOP = new Set([
  'the', 'and', 'with', 'for', 'from', 'that', 'this', 'was', 'were', 'are', 'have', 'has', 'had', 'our', 'you', 'your',
  'their', 'they', 'them', 'into', 'about', 'also', 'which', 'who', 'its', 'not', 'but', 'all', 'can', 'will', 'would',
  'been', 'more', 'most', 'very', 'such', 'than', 'then', 'there', 'here', 'what', 'when', 'where', 'how', 'why', 'did',
  'does', 'out', 'over', 'only', 'each', 'other', 'some', 'any', 'one', 'my', 'me', 'we', 'us', 'an', 'at', 'in', 'on',
  'of', 'to', 'by', 'as', 'is', 'it', 'be', 'or', 'so', 'if', 'do',
]);
const MIN_SHARED = 2;
const MIN_SHARE = 0.3;

/** Every value the resume holds, as text: the facts a draft may use. */
function resumeTexts(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const v of value) resumeTexts(v, out);
  else if (value && typeof value === 'object') for (const v of Object.values(value)) resumeTexts(v, out);
  return out;
}

interface NumberToken {
  key: string;
  kind: 'number' | 'year';
  start: number;
  end: number;
}

function numbersIn(text: string): NumberToken[] {
  const out: NumberToken[] = [];
  for (const m of text.matchAll(TOKEN)) {
    const start = m.index!;
    if (m[1]) {
      out.push({ key: m[1], kind: 'year', start, end: start + m[1].length });
      continue;
    }
    // A list's own number is the way the answer is set out.
    const lineStart = text.lastIndexOf('\n', start - 1) + 1;
    if (ORDINAL.test(text.slice(lineStart, start + m[0].length + 1)) && /[.)、]/.test(text[start + m[0].length] ?? '')) continue;
    const key = `${m[2]!.replace(/,/g, '')}${m[3] ?? ''}${(m[4] ?? '').toLowerCase()}`;
    out.push({ key, kind: !m[3] && !m[4] && YEAR.test(m[2]!) ? 'year' : 'number', start, end: start + m[0].length });
  }
  return out;
}

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const holds = (known: string, phrase: string): boolean =>
  new RegExp(`(?<![a-z0-9])${escape(phrase.toLowerCase())}(?![a-z0-9])`).test(known);

/** Runs of capitalised words, broken at "I"; the first word of a sentence is a capital because it comes first. */
function capitalRuns(sentence: string, offset: number, known: string): PlacedClaim[] {
  const words = [...sentence.matchAll(CAPITAL_WORD)].map((m) => {
    const text = m[0].replace(/[.'’-]+$/, '');
    return { text, start: offset + m.index!, end: offset + m.index! + text.length, at: m.index! };
  });
  const runs: (typeof words)[] = [];
  for (const w of words) {
    const last = runs.at(-1)?.at(-1);
    const common = COMMON_CAPITALS.has(w.text.replace(/['’]/g, ''));
    if (common) {
      runs.push([]);
      continue;
    }
    if (last && /^\s+$/.test(sentence.slice(last.end - offset, w.at)) ) runs.at(-1)!.push(w);
    else runs.push([w]);
  }
  const lead = /^[\s\d.)、]*/.exec(sentence)![0].length;
  const out: PlacedClaim[] = [];
  for (let run of runs) {
    if (run.length === 0) continue;
    const phrase = (r: typeof run): string => sentence.slice(r[0]!.start - offset, r.at(-1)!.end - offset);
    if (holds(known, phrase(run))) continue;
    if (run[0]!.at === lead) run = run.slice(1);
    if (run.length === 0 || holds(known, phrase(run))) continue;
    out.push({ text: phrase(run), kind: 'name', start: run[0]!.start, end: run.at(-1)!.end });
  }
  return out;
}

function organisations(sentence: string, offset: number, known: string): PlacedClaim[] {
  const out: PlacedClaim[] = [];
  for (const m of sentence.matchAll(ORG)) {
    const lead = ZH_LEAD.exec(m[0])?.[0].length ?? 0;
    const name = m[0].slice(lead);
    if (name.length < 3 || known.includes(toSimplified(name).toLowerCase())) continue;
    const start = offset + m.index! + lead;
    out.push({ text: name, kind: 'name', start, end: start + name.length });
  }
  return out;
}

/** Sentences of the draft with where they stand. A list's "1." does not end its line's sentence. */
function sentencesOf(text: string): Omit<DraftSentence, 'claims'>[] {
  const out: Omit<DraftSentence, 'claims'>[] = [];
  let line = 0;
  let from = 0;
  const push = (to: number): void => {
    const raw = text.slice(from, to);
    const lead = raw.length - raw.trimStart().length;
    const body = raw.trim();
    if (body) out.push({ text: body, start: from + lead, end: from + lead + body.length, line });
    from = to;
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (c === '\n') {
      push(i);
      from = i + 1;
      line += 1;
      continue;
    }
    const ends = /[。！？；]/.test(c) || (/[.!?;]/.test(c) && /\s|$/.test(text[i + 1] ?? ''));
    if (ends && !/^\s*\d+$/.test(text.slice(from, i))) push(i + 1);
  }
  push(text.length);
  return out;
}

/** Which resume entry a sentence reads like: the one sharing most of its own words. */
function sourceOf(sentence: string, docs: { label: string; tokens: Set<string> }[]): string | undefined {
  const own = new Set(tokenize(sentence).filter((t) => (/^[a-z0-9]+$/.test(t) ? t.length >= 3 && !STOP.has(t) : t.length === 2)));
  if (own.size === 0) return undefined;
  let best: { label: string; shared: number } | undefined;
  for (const doc of docs) {
    const shared = [...own].filter((t) => doc.tokens.has(t)).length;
    if (shared > (best?.shared ?? 0)) best = { label: doc.label, shared };
  }
  return best && best.shared >= MIN_SHARED && best.shared / own.size >= MIN_SHARE ? best.label : undefined;
}

/**
 * Check a draft against the resume. `allowed` is other text the draft may draw on: the question it answers, and a
 * draft the applicant wrote themselves.
 */
export function checkDraftGrounding(draft: string, resume: Resume, allowed: readonly string[] = []): DraftGrounding {
  const knownText = [...resumeTexts(resume), ...allowed].join('\n');
  const known = toSimplified(knownText).toLowerCase();
  const knownNumbers = new Set(numbersIn(knownText).map((n) => n.key));
  const docs = buildResumeCorpus(resume).map((d) => ({ label: d.sourceLabel, tokens: new Set(tokenize(d.answerText)) }));

  const sentences: DraftSentence[] = sentencesOf(draft).map((s) => {
    const numbers = numbersIn(s.text)
      .filter((n) => !knownNumbers.has(n.key))
      .map((n): PlacedClaim => ({ text: s.text.slice(n.start, n.end), kind: n.kind, start: s.start + n.start, end: s.start + n.end }));
    const claims = [...numbers, ...capitalRuns(s.text, s.start, known), ...organisations(s.text, s.start, known)].sort((a, b) => a.start - b.start);
    const source = sourceOf(s.text, docs);
    return source ? { ...s, claims, source } : { ...s, claims };
  });

  const seen = new Set<string>();
  const unsupported: DraftClaim[] = [];
  for (const c of sentences.flatMap((s) => s.claims)) {
    if (seen.has(c.text)) continue;
    seen.add(c.text);
    unsupported.push({ text: c.text, kind: c.kind });
  }
  const sources = [...new Set(sentences.flatMap((s) => (s.source ? [s.source] : [])))];
  return { ok: unsupported.length === 0, unsupported, sentences, sources };
}

/** The draft without the sentences that hold a claim the resume does not support. */
export function withoutUnsupported(report: DraftGrounding): string {
  const lines = new Map<number, string>();
  for (const s of report.sentences) {
    if (s.claims.length > 0) continue;
    const before = lines.get(s.line);
    lines.set(s.line, before === undefined ? s.text : `${before}${/[。！？；]$/.test(before) ? '' : ' '}${s.text}`);
  }
  return [...lines.entries()].sort(([a], [b]) => a - b).map(([, text]) => text).join('\n');
}
