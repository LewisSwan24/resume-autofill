// The answer library out to a file somebody can read and change, and questions with answers back in from one: the file
// written here, a table, or notes kept by hand ("问：… 答：…", headings, or a question on a line of its own).
import { parseCsv, csvCell } from '../tracker/csv';
import { keepAnswer, type AnswerInput } from './edit';
import { ANSWERS_MAX, type SavedAnswer } from './schema';
import { normalizeLabel } from '../dictionary/normalize';

export type FileLanguage = 'zh' | 'en';

const WORDS = {
  zh: { title: '答案库', tags: '标签', company: '公司', head: ['问题', '答案', '标签', '公司'] },
  en: { title: 'Answer library', tags: 'Tags', company: 'Company', head: ['Question', 'Answer', 'Tags', 'Company'] },
} as const;

/** A line of an answer that would read as a heading or as one of the lines under it. */
const HELD = /^(\\*)(#{1,6}\s|(?:标签|公司|tags|company)\s*[:：])/gim;

export function answersToMarkdown(list: readonly SavedAnswer[], language: FileLanguage): string {
  const w = WORDS[language];
  const mark = language === 'zh' ? '：' : ': ';
  const parts = list.map((a) =>
    [
      `## ${a.question.replace(/\s+/g, ' ')}`,
      [a.tags.length > 0 ? `${w.tags}${mark}${a.tags.join(language === 'zh' ? '、' : ', ')}` : '', a.company ? `${w.company}${mark}${a.company}` : ''].filter(Boolean).join('\n'),
      a.answer.replace(HELD, '\\$1$2'),
    ]
      .filter(Boolean)
      .join('\n\n'),
  );
  return `# ${w.title}\n\n${parts.join('\n\n')}\n`;
}

/** Starts with a byte-order mark, or Excel reads the Chinese as something else. */
export function answersToCsv(list: readonly SavedAnswer[], language: FileLanguage): string {
  const rows = [WORDS[language].head as readonly string[], ...list.map((a) => [a.question, a.answer, a.tags.join(language === 'zh' ? '、' : ', '), a.company])];
  return `${String.fromCharCode(0xfeff)}${rows.map((r) => r.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

const splitTags = (text: string): string[] => text.split(/[,，、;；|]/).map((s) => s.trim()).filter(Boolean);
/** The mark put before a cell that a spreadsheet would run as a formula. */
const uncell = (text: string): string => text.replace(/^'(?=[=+\-@\t\r])/, '');

const COLUMN: Record<'question' | 'answer' | 'tags' | 'company', RegExp> = {
  question: /^(?:问题|题目|提问|question|prompt|q)$/i,
  answer: /^(?:答案|回答|答复|内容|answer|response|a)$/i,
  tags: /^(?:标签|分类|类别|tags?|categor(?:y|ies)|topic)$/i,
  company: /^(?:公司|适用公司|企业|company|employer)$/i,
};

function fromTable(rows: string[][]): AnswerInput[] | null {
  const head = rows[0]?.map((c) => c.trim()) ?? [];
  const at = (key: keyof typeof COLUMN) => head.findIndex((c) => COLUMN[key].test(c));
  const [q, a, tags, company] = [at('question'), at('answer'), at('tags'), at('company')];
  if (q < 0 || a < 0) return null;
  const cell = (r: string[], i: number) => (i < 0 ? '' : uncell((r[i] ?? '').trim()));
  return rows.slice(1).map((r) => ({ question: cell(r, q), answer: cell(r, a), tags: splitTags(cell(r, tags)), company: cell(r, company) }));
}

const HEADING = /^#{1,6}\s+(.+?)\s*#*$/;
const ABOUT = /^(标签|公司|tags|company)\s*[:：]\s*(.*)$/i;
const Q_MARK = /^(?:\*\*)?(?:问题?|q(?:uestion)?)\s*\d*\s*(?:\*\*)?\s*[:：]\s*(?:\*\*)?\s*(.*)$/i;
const A_MARK = /^(?:\*\*)?(?:答案?|回答|a(?:nswer)?)\s*\d*\s*(?:\*\*)?\s*[:：]\s*(?:\*\*)?\s*(.*)$/i;
/** "3. 为什么选择我们？": short, and a question by its mark. */
const ASKED = /^(?:[-*•]\s*|\(?\d{1,3}\s*[.、)）]\s*)?(.{4,200}[?？])$/;

/** Each question of the text with the lines under it, by one way of telling a question. */
function cut(lines: readonly string[], questionIn: (line: string) => string | null): AnswerInput[] {
  const out: { question: string; body: string[] }[] = [];
  for (const line of lines) {
    const question = questionIn(line);
    if (question !== null) out.push({ question, body: [] });
    else out[out.length - 1]?.body.push(line);
  }
  return out.map(({ question, body }) => {
    const input: AnswerInput = { question: question.replace(/\*\*/g, '').trim(), answer: '' };
    let i = 0;
    for (; i < body.length; i++) {
      const about = ABOUT.exec(body[i]!.trim());
      if (about) {
        if (/标签|tags/i.test(about[1]!)) input.tags = splitTags(about[2]!);
        else input.company = about[2]!.trim();
      } else if (body[i]!.trim()) break;
    }
    const rest = body.slice(i);
    const answered = rest[0] === undefined ? null : A_MARK.exec(rest[0].trim());
    if (answered) rest[0] = answered[1]!;
    input.answer = rest.map((l) => l.replace(/^\\(\\*)(?=#{1,6}\s|(?:标签|公司|tags|company)\s*[:：])/i, '$1').trimEnd()).join('\n').trim();
    return input;
  });
}

/** Every question with an answer under it. A question left empty is no answer, and a question asked twice counts once, as last written. */
export function readAnswers(text: string): AnswerInput[] {
  const source = text.replace(/^\ufeff/, '');
  const table = /^[^\n]*[,\t;]/.test(source) ? fromTable(parseCsv(source)) : null;
  const lines = source.split(/\r?\n/);
  const found =
    table ??
    [(l: string) => Q_MARK.exec(l.trim())?.[1] ?? null, (l: string) => HEADING.exec(l)?.[1] ?? null, (l: string) => ASKED.exec(l.trim())?.[1] ?? null]
      .map((way) => cut(lines, way).filter((x) => x.question && x.answer))
      .find((all) => all.length > 0) ??
    [];
  const once = new Map<string, AnswerInput>();
  for (const x of found) if (x.question && x.answer) once.set(`${normalizeLabel(x.question)}|${(x.company ?? '').toLowerCase()}`, x);
  return [...once.values()].slice(0, ANSWERS_MAX);
}

/** The library with a file's answers in it, and how many are new, changed, or would not fit. */
export function withFileAnswers(list: readonly SavedAnswer[], inputs: readonly AnswerInput[], now = Date.now()): { list: SavedAnswer[]; added: number; changed: number; left: number } {
  let next = [...list];
  let added = 0;
  let changed = 0;
  let left = 0;
  // Last first, since each new one goes to the top: the file's order is kept.
  for (const input of [...inputs].reverse()) {
    const old = next.find((a) => normalizeLabel(a.question) === normalizeLabel(input.question) && a.company.trim().toLowerCase() === (input.company ?? '').trim().toLowerCase());
    if (old && old.answer === input.answer.trim() && (input.tags ?? []).every((x) => old.tags.includes(x))) continue;
    if (!old && next.length >= ANSWERS_MAX) {
      left++;
      continue;
    }
    next = keepAnswer(next, input, now);
    if (old) changed++;
    else added++;
  }
  return { list: next, added, changed, left };
}
