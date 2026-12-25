// "Address the selection criteria": the list a public or university post gives, one answer to each, and a document of
// them. The criteria come from the job's own text; the answers live in the answer library. Pure.
import { limitInLabel, type LengthLimit } from '../answers/limit';
import { normalizeLabel } from '../dictionary/normalize';
import { matchAnswers, QUESTION_MAX, type AnswerMatch, type SavedAnswer } from '../library';

export interface CriteriaAsked {
  criteria: { text: string; desirable: boolean }[];
  /** 不超过 500 字, no more than 300 words each; null when it is not said, or said for all of them together. */
  each: LengthLimit | null;
}

const CRITERIA_MAX = 20;
const START = /^(?:the\s+)?(?:key\s+)?(?:(essential|mandatory|desirable|preferred|assessment|selection)\s+)?(?:selection\s+|assessment\s+)?criteria(?:\s*\((essential|desirable)\))?\s*[:：]?$|^(?:选拔标准|遴选标准|评选标准|评审标准)\s*[:：]?$/i;
const PART = /^(essential|mandatory|desirable|preferred)\s*[:：]?$/i;
const OTHER_HEADING =
  /^(?:how to apply|to apply|about (?:us|the (?:role|team|university|company))|what we offer|benefits|salary|remuneration|contact|enquiries|further information|application|closing date|the role|responsibilities|key responsibilities|duties|working (?:at|with)|our |why |联系|薪|福利|申请|报名|岗位职责|工作职责)/i;
const MARK = /^\s*(?:[-–—•·*▪●◦]|\(?\d{1,2}[.)、．]|[（(]?[一二三四五六七八九十]{1,3}[)）、.]|\(?[a-z][.)]|[A-Z]{2,4}\d{1,2}[.:)]?)\s*/;

export function readCriteria(text: string): CriteriaAsked | null {
  const lines = text.normalize('NFC').replace(/\r\n?/g, '\n').split('\n');
  const found: CriteriaAsked['criteria'] = [];
  let inside = false;
  let desirable = false;
  let marked = false;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const start = START.exec(line);
    if (start) {
      inside = true;
      marked = false;
      desirable = /desirable|preferred/i.test(start[1] ?? start[2] ?? '');
      continue;
    }
    if (!inside) continue;
    const part = PART.exec(line);
    if (part) {
      desirable = /desirable|preferred/i.test(part[1]!);
      marked = false;
      continue;
    }
    const isItem = MARK.test(line);
    // A list with marks ends at the first long line without one; a list without marks, at the next heading.
    if (OTHER_HEADING.test(line) || (marked && !isItem && line.length < 40 && !/[.。;；,，]$/.test(line))) {
      inside = false;
      continue;
    }
    if (marked && !isItem) {
      // The rest of a criterion that runs over two lines.
      const last = found.at(-1);
      if (last && /^[a-z]/.test(line)) last.text = `${last.text} ${line}`.slice(0, QUESTION_MAX);
      continue;
    }
    // "In your application, address each of the following": an instruction, no criterion.
    if (!isItem && /[:：]$|\b(?:please|applicants?|you (?:must|should|will need to)|address(?:ing)?|following)\b/i.test(line)) continue;
    marked ||= isItem;
    const words = line.replace(MARK, '').trim();
    if (words.length < 8 || found.some((f) => normalizeLabel(f.text) === normalizeLabel(words))) continue;
    found.push({ text: words.slice(0, QUESTION_MAX), desirable });
    if (found.length === CRITERIA_MAX) break;
  }
  if (found.length === 0) return null;
  const said = lines.find((l) => /\b(?:each|per|every)\b.{0,40}criteri|criteri\w*.{0,60}\beach\b|每(?:条|项|个)/i.test(l) && limitInLabel(l) !== null);
  return { criteria: found, each: said ? limitInLabel(said) : null };
}

export interface CriterionRow {
  text: string;
  desirable: boolean;
  /** The answer written to these very words, for this employer first. */
  own: SavedAnswer | null;
  /** Answers to other wordings, which may be a start. */
  alike: AnswerMatch[];
}

export function criteriaRows(asked: CriteriaAsked, library: readonly SavedAnswer[], company: string): CriterionRow[] {
  return asked.criteria.map(({ text, desirable }) => {
    const matches = matchAnswers(text, library, { company, limit: 4 });
    const own = matches.find((m) => m.why === 'same' && !m.otherCompany)?.answer ?? null;
    return { text, desirable, own, alike: matches.filter((m) => m.answer !== own && m.why !== 'topic').slice(0, 2) };
  });
}

/** The answers one under another, each below its criterion. */
export const criteriaText = (rows: readonly CriterionRow[]): string =>
  rows.flatMap((r, i) => (r.own ? [`${i + 1}. ${r.text}\n\n${r.own.answer.trim()}`] : [])).join('\n\n\n');
