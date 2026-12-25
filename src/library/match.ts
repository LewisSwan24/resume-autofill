// Which saved answers fit a question on a page. Everything is compared here, in the extension's own page: a question
// is never sent anywhere, and an answer reaches the page only when the applicant puts it there.
import { hasCjk, normalizeLabel } from '../dictionary/normalize';
import { normalizedSimilarity } from '../dictionary/similarity';
import { sameCompany } from '../tracker/related';
import type { SavedAnswer } from './schema';
import { topicOf, type Topic } from './topics';

export interface AnswerMatch {
  answer: SavedAnswer;
  /** 0 to 1. */
  score: number;
  why: 'same' | 'alike' | 'topic';
  /** Written for another company than this page's. */
  otherCompany: boolean;
}

const SMALL = new Set(
  ('a an and any are as at be been by can could did do does for from had has have how if in into is it its may me my not of on or our please so ' +
    'that the their them there this to us was we were what when where which who why will with would you your about tell describe give explain').split(' '),
);
const CJK_SMALL = /[的了吗呢吧啊是在和与及或并请您你我们有过一个什么怎么如何哪些可以能否是否为对于中到曾把]/g;

/** The words that carry a question: whole words in Latin script, pairs of characters in Chinese. */
export function contentWords(text: string): Set<string> {
  const plain = text.normalize('NFKC').toLowerCase();
  const out = new Set<string>();
  for (const w of plain.match(/[a-z][a-z'+#.-]*/g) ?? []) {
    const word = w.replace(/[.'-]+$/, '').replace(/(?<=[a-z]{3})(?:ies|es|s|ing|ed)$/, '');
    if (word.length > 1 && !SMALL.has(w) && !SMALL.has(word)) out.add(word);
  }
  for (const run of plain.replace(CJK_SMALL, ' ').match(/\p{Script=Han}+/gu) ?? []) {
    if (run.length === 1) out.add(run);
    for (let i = 0; i + 1 < run.length; i++) out.add(run.slice(i, i + 2));
  }
  return out;
}

function shared(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let n = 0;
  for (const w of a) if (b.has(w)) n++;
  return (2 * n) / (a.size + b.size);
}

const SAME = 0.95;
const ALIKE = 0.5;
/** Two questions on one topic with not a word in common, as in two languages. */
const TOPIC_ONLY = 0.45;
/** A topic every form has: sharing it says less than sharing one of the others. */
const LOOSE_TOPICS: ReadonlySet<Topic> = new Set<Topic>(['project', 'extra', 'values']);
/** One character asks nothing. */
const MIN_QUESTION = 2;

export interface MatchContext {
  company?: string;
  /** The page's language: an answer in the other one comes after. */
  language?: 'zh' | 'en';
  limit?: number;
}

export function matchAnswers(question: string, answers: readonly SavedAnswer[], context: MatchContext = {}): AnswerMatch[] {
  const norm = normalizeLabel(question);
  if ([...norm].length < MIN_QUESTION) return [];
  const words = contentWords(question);
  const topic = topicOf(question);
  const matches: AnswerMatch[] = [];
  for (const answer of answers) {
    if (!answer.answer.trim()) continue;
    const other = normalizeLabel(answer.question);
    const alike = Math.max(norm === other && norm !== '' ? 1 : 0, normalizedSimilarity(norm, other), shared(words, contentWords(answer.question)));
    const sameTopic = topic !== null && topicOf(answer.question) === topic;
    const byTopic = sameTopic ? (LOOSE_TOPICS.has(topic) ? 0.3 : TOPIC_ONLY) + alike * 0.4 : 0;
    // Its tags are the applicant's own words for what it is good for.
    const byTag = answer.tags.some((tag) => tag.trim().length > 1 && question.toLowerCase().includes(tag.trim().toLowerCase())) ? 0.4 : 0;
    let score = Math.max(alike, byTopic, byTag);
    if (score < TOPIC_ONLY - 0.05) continue;
    const own = answer.company !== '' && !!context.company && sameCompany(answer.company, context.company);
    const otherCompany = answer.company !== '' && !!context.company && !own;
    if (own) score += 0.1;
    if (otherCompany) score -= 0.15;
    if (context.language && hasCjk(answer.answer) !== (context.language === 'zh')) score -= 0.2;
    matches.push({ answer, score: Math.max(0, Math.min(1, score)), why: alike >= SAME ? 'same' : alike >= ALIKE ? 'alike' : 'topic', otherCompany });
  }
  return matches
    .sort((a, b) => b.score - a.score || (b.answer.usedAt ?? b.answer.updatedAt) - (a.answer.usedAt ?? a.answer.updatedAt))
    .slice(0, context.limit ?? 3);
}

/** Every word typed has to be somewhere in the answer: its question, text, tags or company. */
export function searchAnswers(answers: readonly SavedAnswer[], query: string, tag: string | null = null): SavedAnswer[] {
  const wanted = query.normalize('NFKC').toLowerCase().split(/\s+/).filter(Boolean);
  return answers
    .filter((a) => tag === null || a.tags.includes(tag))
    .filter((a) => {
      const all = `${a.question}\n${a.answer}\n${a.tags.join('\n')}\n${a.company}`.normalize('NFKC').toLowerCase();
      return wanted.every((w) => all.includes(w));
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);
}
