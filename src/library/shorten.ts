// Cutting an answer down by leaving whole sentences out: the ones that say least go first, and the applicant decides.
// No sentence is reworded. Pure.
import { lengthOf, type LengthLimit } from '../answers/limit';
import { contentWords } from './match';

export interface Sentence {
  text: string;
  /** What stood between it and the next one: nothing, a space, a new line. */
  after: string;
  keep: boolean;
}

/** The dot in 3.5 or Node.js ends none. */
const SPLIT = /(?:[^。！？!?.\n]|\.(?=[^\s。！？!?."”’)]))+(?:[。！？!?.]+["”’）)]*|(?=\n)|$)/g;

/** "e.g. 18.2", "Dr. Lee": the dot belongs to the word. */
const SHORT_FORM = /\b(?:e\.g|i\.e|etc|vs|dr|mrs?|ms|prof|no|approx|incl)\.$/i;

const parted = (text: string): Omit<Sentence, 'keep'>[] => {
  const whole = text.trim();
  const found: { from: number; to: number }[] = [];
  for (const m of whole.matchAll(SPLIT)) {
    if (!m[0].trim()) continue;
    const last = found.at(-1);
    if (last && SHORT_FORM.test(whole.slice(last.from, last.to)) && !m[0].startsWith('\n')) last.to = m.index + m[0].length;
    else found.push({ from: m.index, to: m.index + m[0].length });
  }
  return found.map(({ from, to }, i) => {
    const next = found[i + 1];
    return { text: whole.slice(from, to).trim(), after: next ? whole.slice(to, next.from) || (/\s/.test(whole[next.from]!) ? ' ' : '') : '' };
  });
};

/** The kept sentences as one text; a paragraph left out leaves no empty line behind. */
export const shortened = (sentences: readonly Sentence[]): string => {
  let out = '';
  let gap = '';
  for (const s of sentences) {
    if (s.keep) out += (out ? gap : '') + s.text;
    if (s.keep) gap = s.after;
    else if (/\n/.test(s.after)) gap = s.after;
  }
  return out.trim();
};

/** Words that open or close an answer and say nothing in it. */
const FILLER = /^(?:总之|综上|此外，?我(?:相信|认为)|我相信|相信我|希望(?:能|有机会)|期待|感谢|谢谢|非常(?:荣幸|感谢))|\b(?:i (?:firmly |strongly |truly )?believe|i am confident|thank you|i look forward|in conclusion|to sum up|i would love|i am (?:very |really )?(?:excited|passionate))\b/i;
const RESULT = /\d|提升|提高|降低|减少|增长|完成|获得|上线|节省|\b(?:increas|reduc|cut|sav|improv|grew|won|deliver|launch|led|built|achiev)\w*/i;

/** Every sentence with whether it stays, so that the kept ones fit. Null when the text is one sentence or fits already. */
export function shortenTo(text: string, limit: LengthLimit, question = ''): Sentence[] | null {
  const parts = parted(text);
  if (parts.length < 2 || lengthOf(text, limit.unit) <= limit.max) return null;
  const asked = contentWords(question);
  const words = parts.map((p) => contentWords(p.text));
  const worth = parts.map((p, i) => {
    const own = words[i]!;
    const answers = [...own].filter((w) => asked.has(w)).length;
    // What another sentence says as well is missed least.
    const others = new Set(words.flatMap((w, j) => (j === i ? [] : [...w])));
    const news = own.size === 0 ? 0 : [...own].filter((w) => !others.has(w)).length / own.size;
    // A greeting, a signature, a heading: no sentence, and what is around it needs it.
    if (!/[。！？!?.]["”’）)]*$/.test(p.text) && p.text.length < 60) return 99;
    return (i === 0 ? 3 : 0) + (RESULT.test(p.text) ? 2.5 : 0) + Math.min(2, answers) + news - (FILLER.test(p.text) ? 3 : 0);
  });
  const sentences: Sentence[] = parts.map((p) => ({ ...p, keep: true }));
  while (sentences.some((s) => s.keep) && lengthOf(shortened(sentences), limit.unit) > limit.max) {
    const over = lengthOf(shortened(sentences), limit.unit) - limit.max;
    const left = sentences.flatMap((s, i) => (s.keep ? [i] : []));
    if (left.length === 1) return null;
    if (left.every((i) => worth[i] === 99)) return null;
    // The least worth goes. Of two that are close, the one long enough to settle it by itself.
    const least = Math.min(...left.map((i) => worth[i]!));
    const pick = left.filter((i) => worth[i]! - least < 0.6).sort((a, b) => Number(lengthOf(parts[b]!.text, limit.unit) >= over) - Number(lengthOf(parts[a]!.text, limit.unit) >= over) || worth[a]! - worth[b]!)[0]!;
    sentences[pick]!.keep = false;
  }
  return sentences;
}
