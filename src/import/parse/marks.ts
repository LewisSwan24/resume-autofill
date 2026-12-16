// Reading turns every full-width mark into its plain form, so one pattern finds a label however it was typed. What goes
// into a form should look the way the applicant wrote it: "访谈，每轮 4 到 6 人", not "访谈,每轮 4 到 6 人".
const WIDE: Record<string, string> = { ',': '，', ':': '：', ';': '；', '?': '？', '!': '！' };
const CHINESE = /[\p{Script=Han}，。：；？！、（）“”《》]/u;

/** Whether a file writes its marks the full-width way. One that does not keeps the marks it has. */
export const usesWideMarks = (texts: readonly string[]): boolean => texts.some((t) => /[，：；（）]/.test(t));

/** "1.0.0,11 月": two numbers, and not the thousands of one. */
const between = /^\d,(?!\d{3}(?!\d))\d/;

export function withWideMarks(text: string): string {
  const chars = [...text];
  const open: { at: number; wide: boolean }[] = [];
  const isChinese = (i: number): boolean => chars[i] !== undefined && CHINESE.test(chars[i]!);
  chars.forEach((c, i) => {
    if (c === '(') {
      const close = chars.indexOf(')', i);
      const inside = chars.slice(i + 1, close < 0 ? undefined : close).join('');
      const wide = isChinese(i - 1) || /\p{Script=Han}/u.test(inside);
      open.push({ at: i, wide });
      if (wide) chars[i] = '（';
    } else if (c === ')') {
      if (open.pop()?.wide) chars[i] = '）';
    } else if (WIDE[c] && (isChinese(i - 1) || isChinese(i + 1) || (c === ',' && between.test(chars.slice(i - 1, i + 5).join(''))))) {
      chars[i] = WIDE[c]!;
    }
  });
  return chars.join('');
}
