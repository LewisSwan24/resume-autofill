// A list in a Word form that has fewer lines than the resume has jobs: more lines like its last one, as a person would add
// them in Word. Where the lines are not all alike, or the form would read differently afterwards, nothing is added.
import { W, isW, kid, paragraphText, wAttr } from './paragraph';
import { readForm, type FormBox, type WordForm } from './read';

/** Nobody needs more, and a form asking for a hundred would only be a mistake. */
export const MAX_ADDED = 10;

const rowOf = (box: FormBox | string): Element | null => {
  if (typeof box === 'string' || box.place.kind !== 'cell') return null;
  for (let up = box.place.cell.parentElement; up; up = up.parentElement) if (isW(up, 'tr')) return up;
  return null;
};

interface List {
  /** Its last line in the file, and the boxes of that line. */
  last: Element;
  boxes: FormBox[];
}

/** The list a box begins, if every line of it is a line of a table and the last one has nothing printed but its number. */
function listAt(form: WordForm, id: string): List | null {
  const block = form.blocks.find((b) => b.kind === 'rows' && b.rows[0]?.some((c) => typeof c !== 'string' && c.id === id));
  if (block?.kind !== 'rows') return null;
  const trs = block.rows.map((row) => {
    const own = new Set(row.map(rowOf));
    return own.size === 1 ? [...own][0]! : null;
  });
  if (trs.some((tr) => !tr) || new Set(trs).size < trs.length) return null;
  const last = trs.at(-1)!;
  const boxes = block.rows.at(-1)!.filter((c): c is FormBox => typeof c !== 'string');
  const cells = new Set(boxes.map((b) => (b.place.kind === 'cell' ? b.place.cell : null)));
  const others = [...last.getElementsByTagNameNS(W, 'tc')].filter((tc) => !cells.has(tc));
  // 1, 2, 3 go on counting. 父亲, or a name down the side of this line alone, would be said twice.
  const isPlain = others.every((tc) => {
    const text = [...tc.getElementsByTagNameNS(W, 'p')].map(paragraphText).join('').trim();
    const merge = kid(kid(tc, 'tcPr') ?? tc, 'vMerge');
    return text === '' || /^\d{1,2}$/.test(text) || (merge !== undefined && wAttr(merge, 'val') === 'restart' && kid(tc, 'tcPr') !== undefined);
  });
  return isPlain ? { last, boxes } : null;
}

export const canGrow = (form: WordForm, id: string): boolean => listAt(form, id) !== null;

function copyOf(tr: Element, step: number): Element {
  const copy = tr.cloneNode(true) as Element;
  for (const el of [copy, ...copy.getElementsByTagName('*')]) {
    // Two of a kind that Word wants one of.
    for (const a of [...el.attributes]) if (a.localName === 'paraId' || a.localName === 'textId') el.removeAttributeNode(a);
  }
  for (const name of ['bookmarkStart', 'bookmarkEnd', 'commentRangeStart', 'commentRangeEnd']) for (const el of [...copy.getElementsByTagNameNS(W, name)]) el.remove();
  for (const pr of [...copy.getElementsByTagNameNS(W, 'sdtPr')]) kid(pr, 'id')?.remove();
  // What is joined over this line stays joined over the new one, with its words said once.
  for (const merge of [...copy.getElementsByTagNameNS(W, 'vMerge')]) {
    if (wAttr(merge, 'val') !== 'restart') continue;
    for (const a of [...merge.attributes]) if (a.localName === 'val') merge.removeAttributeNode(a);
    const tc = merge.parentElement!.parentElement!;
    for (const t of [...tc.getElementsByTagNameNS(W, 't')]) t.textContent = '';
  }
  for (const tc of [...copy.getElementsByTagNameNS(W, 'tc')]) {
    const texts = [...tc.getElementsByTagNameNS(W, 't')];
    const said = texts.map((t) => t.textContent ?? '').join('').trim();
    if (!/^\d{1,2}$/.test(said)) continue;
    texts.forEach((t, i) => (t.textContent = i === 0 ? String(Number(said) + step) : ''));
  }
  return copy;
}

/** Adds `count` lines to the list that box `id` begins, in the document the form was read from. Says how the ids moved. */
export function growList(doc: Document, id: string, count: number): { form: WordForm; moved: (id: string) => string } | null {
  const before = readForm(doc);
  const list = listAt(before, id);
  if (!list || count < 1 || count > MAX_ADDED) return null;
  let after = list.last;
  for (let i = 1; i <= count; i += 1) {
    const copy = copyOf(list.last, i);
    after.after(copy);
    after = copy;
  }
  const form = readForm(doc);
  const end = Number(list.boxes.at(-1)!.id.slice(1));
  const added = list.boxes.length * count;
  const moved = (old: string): string => {
    const n = Number(old.slice(1));
    return n > end ? `w${n + added}` : old;
  };
  // The rest of the form has to say what it said.
  const now = new Map(form.boxes.map((b) => [b.id, b.label]));
  if (form.boxes.length !== before.boxes.length + added || before.boxes.some((b) => now.get(moved(b.id)) !== b.label)) return null;
  return { form, moved };
}
