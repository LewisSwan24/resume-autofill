// The questions of an interview, written down in one go right after it: one to a line, numbered, or as Q and A. Made into
// the list an interview keeps. Nothing is added to what was written. Pure.
import type { Asked } from '../tracker/schema';

const MARK = /^\s*(?:[•·●▪■◆*–—-]\s*|[(（]?\d{1,2}\s*[.、．)）]\s*(?!\d)|[①-⑳]\s*|[一二三四五六七八九十]{1,2}\s*、\s*)/;
const QUESTION = /^(?:Q\s*\d{0,2}|问题?\s*\d{0,2}|question\s*\d{0,2})\s*[:：.、]\s*/i;
const ANSWER = /^(?:A\s*\d{0,2}|答|回答|我答|我的回答|answer)\s*[:：]\s*/i;
/** 二面：, "Technical round:": what the questions stand under. */
const HEADING = /^(?:(?:[一二三四五终初复]|HR|技术|业务|主管|群|第[一二三四五]轮)\s*面(?:试)?|面试(?:问题|记录|复盘)?|面经|问题|(?:interview )?questions?(?: asked)?|(?:first|second|third|final|technical|hr|phone) (?:round|interview|screen))\s*[:：]?$/i;

export function readAsked(raw: string): Asked[] {
  let lines = raw.replace(/\r\n?/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean);
  // 自我介绍；项目难点；为什么离职: all of them on one line.
  if (lines.length === 1 && /[;；]/.test(lines[0]!)) lines = lines[0]!.split(/\s*[;；]\s*/).filter(Boolean);
  // "1.TCP和UDP的区别 2.HTTP状态码 3.进程和线程": numbered from one, in order, on one line.
  if (lines.length === 1) {
    const cut = lines[0]!.split(/\s+(?=\d{1,2}\s*[.、．)）]\s*(?!\d))/);
    if (cut.length > 1 && cut.every((c, i) => c.startsWith(String(i + 1)))) lines = cut;
  }
  const listed = lines.filter((l) => MARK.test(l) || QUESTION.test(l)).length >= 2 || lines.some((l) => ANSWER.test(l));
  const out: Asked[] = [];
  const addNote = (text: string): void => {
    const open = out[out.length - 1];
    if (open) open.note = [open.note, text].filter(Boolean).join('\n').slice(0, 4000);
  };
  for (const line of lines) {
    if (ANSWER.test(line)) {
      addNote(line.replace(ANSWER, ''));
      continue;
    }
    const starts = MARK.test(line) || QUESTION.test(line);
    const said = line.replace(MARK, '').replace(QUESTION, '').trim();
    if (!said || HEADING.test(said) || (!starts && /[:：]$/.test(said) && said.length <= 20)) continue;
    // Between numbered questions, a line with no number is what was said to the one above it.
    if (listed && !starts && out.length > 0 && !/[?？]$/.test(said)) {
      addNote(said);
      continue;
    }
    // 讲讲难点？说了分库分表: the question, and what was said to it.
    const both = /^(.{4,300}?[?？])\s*(\S.{1,})$/s.exec(said);
    const answered = both && !/[?？]\s*$/.test(both[2]!) ? both : null;
    out.push({ question: (answered ? answered[1]! : said).slice(0, 300), note: (answered ? answered[2]!.replace(ANSWER, '').replace(/^[（(](.+)[)）]$/s, '$1') : '').slice(0, 4000) });
  }
  const seen = new Set<string>();
  return out.filter((a) => {
    const key = a.question.replace(/[\s\p{P}]+/gu, '').toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
