// A text box that asks for a date often says how in its placeholder: "MM/YYYY", "请输入 YYYY-MM-DD", "年/月/日",
// or by an example, "例如 2024-06-30".

const TOKEN = /Y{4}|Y{2}|M{2}|D{2}/gi;
const PATTERN = /^(?:Y{4}|(?:Y{2}|Y{4}|M{2}|D{2})(?:\s*[-/.]\s*(?:Y{4}|Y{2}|M{2}|D{2}))+)$/i;

export interface DateParts {
  year: number;
  month: number;
  day?: number;
}

/** True for text that is nothing but a date pattern with a year in it. */
export function isDatePattern(text: string): boolean {
  const t = text.trim();
  return PATTERN.test(t) && /y/i.test(t);
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Month-only data on a pattern with a day takes the first of the month, as on a native date input. */
export function formatByPattern(pattern: string, date: DateParts): string {
  return pattern.trim().replace(TOKEN, (token) => {
    const kind = token[0]!.toUpperCase();
    if (kind === 'Y') return token.length === 4 ? String(date.year).padStart(4, '0') : pad(date.year % 100);
    return kind === 'M' ? pad(date.month) : pad(date.day ?? 1);
  });
}

export interface DateHint {
  /** YYYY, MM and DD where the box wants them, with the marks it wants between. */
  pattern: string;
  asksDay: boolean;
}

/** A pattern among other words: 格式：YYYY-MM-DD, yyyy年mm月dd日. */
const PATTERN_INSIDE = /(?<![a-z])(?:Y{4}\s*[-/.年]\s*M{2}(?:\s*[-/.月]\s*D{2}\s*日?|\s*月)?|(?:M{2}\s*[-/.]\s*D{2}|D{2}\s*[-/.]\s*M{2}|M{2})\s*[-/.]\s*Y{4})(?![a-z])/i;
/** 2024-06-30, 2024/6/30, 2024年6月30日, 2024.06. The digits around rule out a phone or an ID number. */
const EXAMPLE_YEAR_FIRST = /(?<!\d)(?:19|20)\d{2}\s*([-/.年])\s*(?:0?[1-9]|1[0-2])(?:\s*([-/.月])\s*(?:0?[1-9]|[12]\d|3[01])(\s*日)?(?!\d)|(\s*月)|(?![-/.\d]))/;
/** 06/30/2024 or 30/06/2024: told apart only when one of the two cannot be a month. */
const EXAMPLE_YEAR_LAST = /(?<!\d)(\d{1,2})\s*([-/.])\s*(\d{1,2})\s*[-/.]\s*(?:19|20)\d{2}(?!\d)/;
const SPAN = /[~～至到]|\bto\b/i;

/** How a box wants its date written, from its hint; null when the hint does not say. */
export function readDateHint(text: string | null | undefined): DateHint | null {
  const hint = (text ?? '').replace(/\s+/g, ' ').trim();
  if (!hint || hint.length > 60) return null;
  if (isDatePattern(hint)) return { pattern: hint, asksDay: /dd/i.test(hint) };
  // 2020-09 ~ 2024-06 is a span, which one date cannot answer.
  if (SPAN.test(hint) && (hint.match(/(?:19|20)\d{2}|Y{4}/gi)?.length ?? 0) > 1) return null;
  const inside = PATTERN_INSIDE.exec(hint)?.[0].replace(/\s+/g, '');
  if (inside) return { pattern: inside, asksDay: /dd/i.test(inside) };
  const first = EXAMPLE_YEAR_FIRST.exec(hint);
  if (first) {
    const [, a, b, ri, yue] = first;
    if (b) return { pattern: `YYYY${a}MM${b}DD${ri || a === '年' ? '日' : ''}`, asksDay: true };
    return { pattern: `YYYY${a}MM${yue || a === '年' ? '月' : ''}`, asksDay: false };
  }
  const last = EXAMPLE_YEAR_LAST.exec(hint);
  if (last) {
    const [, x, mark, y] = last;
    if (Number(y) > 12 && Number(x) <= 12) return { pattern: `MM${mark}DD${mark}YYYY`, asksDay: true };
    if (Number(x) > 12 && Number(y) <= 12) return { pattern: `DD${mark}MM${mark}YYYY`, asksDay: true };
    return null;
  }
  const words = /年\s*([-/.、]?)\s*月\s*([-/.、]?)\s*日/.exec(hint);
  if (words) return { pattern: words[1] && words[1] !== '、' ? `YYYY${words[1]}MM${words[1]}DD` : 'YYYY-MM-DD', asksDay: true };
  return null;
}
