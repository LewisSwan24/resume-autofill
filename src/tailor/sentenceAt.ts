// The sentence of a pasted text in which something was found, to show in the text's own words. Pure.

const SAID_MAX = 160;

/** The sentence a match stands in. */
export function sentenceAt(text: string, at: number): string {
  let from = at;
  while (from > 0 && !/[。；;\n]/.test(text[from - 1]!) && !(/[.!?]/.test(text[from - 1]!) && /\s/.test(text[from] ?? ''))) from -= 1;
  let to = at;
  while (to < text.length && !/[。；;\n]/.test(text[to]!) && !(/[.!?]/.test(text[to]!) && /\s|$/.test(text[to + 1] ?? ' '))) to += 1;
  const said = text.slice(from, to).replace(/\s+/g, ' ').trim();
  if ([...said].length <= SAID_MAX) return said;
  const start = Math.max(0, at - from - 60);
  return `${start > 0 ? '…' : ''}${said.slice(start, start + SAID_MAX)}…`;
}
