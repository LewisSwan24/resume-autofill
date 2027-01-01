// The letters of one Word paragraph, each with the piece of markup it sits in, so that a stretch of them can be changed and
// the look of the rest stays. Boxes to tick come out as □ whichever of Word's ways drew them. Pure DOM.
export const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const W14 = 'http://schemas.microsoft.com/office/word/2010/wordml';
const XML = 'http://www.w3.org/XML/1998/namespace';

export const isW = (node: Node, name: string): boolean => node.nodeType === 1 && (node as Element).namespaceURI === W && (node as Element).localName === name;
export const kids = (el: Element, name: string): Element[] => [...el.children].filter((c) => isW(c, name));
export const kid = (el: Element, name: string): Element | undefined => [...el.children].find((c) => isW(c, name));
export const wAttr = (el: Element | undefined, name: string): string | null => el?.getAttributeNS(W, name) ?? el?.getAttribute(`w:${name}`) ?? null;

/** Every way a form draws an empty box: a letter, or a picture letter of the Wingdings fonts. */
const BOX_LETTERS = /[□☐◻▢❏❑]/;
const BOX_SYMBOLS = /^F0(?:A8|6F|71|72|A3|8F)$/i;
export const BOX = '□';
export const TICKED = '☑';

export interface Letter {
  ch: string;
  /** w:t for a letter, w:tab, w:br or w:sym for the rest. */
  node: Element;
  /** Which letter of its w:t. */
  at: number;
  underlined: boolean;
}

const isOn = (el: Element | undefined): boolean => !!el && !/^(?:0|false|off|none)$/i.test(wAttr(el, 'val') ?? '');

/** What the styles of a file say about writing: their own look, what they build on, and whether they colour what is behind. */
interface Style { look?: Element | undefined; on: string | null; shaded: boolean }
interface Styles { byId: ReadonlyMap<string, Style>; look?: Element | undefined; plain: string | null }
const stylesOf = new WeakMap<Document, Styles>();

/** Tells the document what its styles part says, so that writing hidden by a style counts as hidden. */
export function useStyles(doc: Document, styles: Document | null): void {
  if (!styles) return;
  const root = styles.documentElement;
  const list = kids(root, 'style');
  const defaults = kid(kid(root, 'docDefaults') ?? root, 'rPrDefault');
  stylesOf.set(doc, {
    byId: new Map(list.map((s) => [wAttr(s, 'styleId') ?? '', { look: kid(s, 'rPr'), on: wAttr(kid(s, 'basedOn'), 'val'), shaded: s.getElementsByTagNameNS(W, 'shd').length > 0 }])),
    look: defaults && kid(defaults, 'rPr'),
    plain: wAttr(list.find((s) => wAttr(s, 'type') === 'paragraph' && wAttr(s, 'default') === '1'), 'styleId'),
  });
}

/** A style and the ones under it, nearest first. */
function chain(styles: Styles, id: string | null): Style[] {
  const out: Style[] = [];
  for (let s = styles.byId.get(id ?? ''); s && out.length < 20 && !out.includes(s); s = styles.byId.get(s.on ?? '')) out.push(s);
  return out;
}

const upTo = (el: Element, name: string): Element | undefined => {
  for (let up = el.parentElement; up; up = up.parentElement) if (isW(up, name)) return up;
  return undefined;
};

/** How light a colour is, 0 to 1. */
function light(hex: string | null): number | null {
  if (!hex || !/^[0-9a-f]{6}$/i.test(hex)) return null;
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** How light it is behind some writing. Null when a table's style or a marker colours it and the shade is not known here. */
function behind(run: Element, styles: Styles | undefined): number | null {
  for (let up: Element | null = run; up && !isW(up, 'body'); up = up.parentElement) {
    const pr = kid(up, `${up.localName}Pr`);
    if (pr && kid(pr, 'highlight')) return null;
    const fill = light(wAttr(pr && kid(pr, 'shd'), 'fill'));
    if (fill !== null) return fill;
    if (styles && isW(up, 'tbl') && chain(styles, wAttr(pr && kid(pr, 'tblStyle'), 'val')).some((s) => s.shaded)) return null;
  }
  return 1;
}

/**
 * Writing nobody can see: marked hidden, too small to read, or in the colour of what is behind it, by itself or by its
 * style. A form could ask with it for what the applicant does not know is being asked, so it is not read at all.
 */
function isUnseen(run: Element): boolean {
  const styles = stylesOf.get(run.ownerDocument);
  const own = kid(run, 'rPr');
  const looks: (Element | undefined)[] = [own];
  if (styles) {
    const p = upTo(run, 'p');
    const tbl = upTo(run, 'tbl');
    const ids = [wAttr(own && kid(own, 'rStyle'), 'val'), wAttr(kid((p && kid(p, 'pPr')) ?? run, 'pStyle'), 'val') ?? styles.plain, wAttr(kid((tbl && kid(tbl, 'tblPr')) ?? run, 'tblStyle'), 'val')];
    looks.push(...ids.flatMap((id) => chain(styles, id).map((s) => s.look)), styles.look);
  }
  const said = (name: string): Element | undefined => {
    for (const look of looks) {
      const el = look && kid(look, name);
      if (el) return el;
    }
    return undefined;
  };
  if (['vanish', 'webHidden', 'specVanish'].some((n) => isOn(said(n)))) return true;
  // Half points: nobody reads four points.
  if (Number(wAttr(said('sz'), 'val') ?? 21) <= 8) return true;
  const ink = light(wAttr(said('color'), 'val'));
  if (ink === null) return false;
  const paper = behind(run, styles);
  return paper !== null && (Math.max(ink, paper) + 0.05) / (Math.min(ink, paper) + 0.05) < 1.25;
}

function lettersIn(node: Element, underlined: boolean, out: Letter[]): void {
  for (const child of [...node.children]) {
    if (isW(child, 'p') || isW(child, 'pPr') || isW(child, 'rPr') || isW(child, 'del') || child.localName === 'Fallback' || child.localName === 'drawing' || child.localName === 'pict') continue;
    if (isW(child, 't')) {
      [...(child.textContent ?? '')].forEach((ch, at) => out.push({ ch: BOX_LETTERS.test(ch) ? BOX : ch, node: child, at, underlined }));
    } else if (isW(child, 'tab')) out.push({ ch: '\t', node: child, at: 0, underlined });
    else if (isW(child, 'br') || isW(child, 'cr')) out.push({ ch: '\n', node: child, at: 0, underlined });
    else if (isW(child, 'sym')) out.push({ ch: BOX_SYMBOLS.test(wAttr(child, 'char') ?? '') ? BOX : ' ', node: child, at: 0, underlined });
    else if (isW(child, 'r')) {
      if (isUnseen(child)) continue;
      const u = kid(kid(child, 'rPr') ?? child, 'u');
      lettersIn(child, u !== undefined && wAttr(u, 'val') !== 'none', out);
    } else lettersIn(child, underlined, out);
  }
}

export function lettersOf(p: Element): Letter[] {
  const out: Letter[] = [];
  lettersIn(p, false, out);
  return out;
}

export const paragraphText = (p: Element): string => lettersOf(p).map((l) => l.ch).join('');

const make = (doc: Document, name: string): Element => doc.createElementNS(W, `w:${name}`);

function setText(t: Element, text: string): void {
  t.textContent = text;
  t.setAttributeNS(XML, 'xml:space', 'preserve');
}

/** Text as the pieces a run holds: letters, with a break for each new line. */
function pieces(doc: Document, text: string): Element[] {
  return text.split('\n').flatMap((line, i) => {
    const t = make(doc, 't');
    setText(t, line);
    return i === 0 ? [t] : [make(doc, 'br'), t];
  });
}

/** A run of its own at the end of a paragraph, looking like the writing beside it. */
/** Seven points, in the halves Word counts in. */
const SMALL = 14;
export function addRun(p: Element, text: string, like?: Element): void {
  const doc = p.ownerDocument;
  const r = make(doc, 'r');
  const look = like ?? kid(kid(p, 'pPr') ?? p, 'rPr');
  if (look) {
    const rPr = make(doc, 'rPr');
    for (const c of [...look.children]) {
      // A paragraph mark holds a few things a run cannot, and grey "click here" is not how an answer looks.
      if (['ins', 'del', 'moveFrom', 'moveTo', 'rPrChange', 'rStyle', 'b', 'bCs', 'vanish'].includes(c.localName)) continue;
      // The mark of an empty cell can be a point high. Nobody could read an answer that small.
      if ((c.localName === 'sz' || c.localName === 'szCs') && Number(wAttr(c, 'val')) < SMALL) continue;
      rPr.append(c.cloneNode(true));
    }
    r.append(rPr);
  }
  r.append(...pieces(doc, text));
  p.append(r);
}

/** 汉字 are as wide as two of a line's marks. */
const widthOf = (text: string): number => [...text].reduce((n, c) => n + (/[ᄀ-ᇿ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]/.test(c) ? 2 : 1), 0);

/**
 * Writes `text` over the letters from `start` up to `end`. What is left of a line of underscores or underlined spaces stays,
 * so that the line keeps its length.
 */
export function writeOver(p: Element, start: number, end: number, text: string): void {
  const letters = lettersOf(p);
  const range = letters.slice(start, end);
  if (range.length === 0) {
    const last = letters[start - 1]?.node ?? letters.at(-1)?.node;
    addRun(p, text, last ? kid(last.parentElement!, 'rPr') : undefined);
    return;
  }
  const keep = range.every((l) => /[_＿]/.test(l.ch) || (l.underlined && /\s/.test(l.ch))) && !text.includes('\n')
    ? Math.max(0, range.reduce((n, l) => n + (l.ch === '　' || l.ch === '＿' ? 2 : l.ch === '\t' ? 8 : 1), 0) - widthOf(text))
    : 0;
  const fill = range[0]!.ch === '＿' || range[0]!.ch === '　' ? range[0]!.ch.repeat(Math.floor(keep / 2)) : (range[0]!.ch === '\t' ? ' ' : range[0]!.ch).repeat(keep);
  const first = range[0]!;
  // Out with the old letters, last piece first so that the places before it stay right.
  const byNode = new Map<Element, number[]>();
  for (const l of range) byNode.set(l.node, [...(byNode.get(l.node) ?? []), l.at]);
  const doc = p.ownerDocument;
  for (const [node, places] of byNode) {
    const isText = isW(node, 't');
    if (node === first.node) {
      const chars = isText ? [...(node.textContent ?? '')] : [];
      const before = chars.slice(0, first.at).join('');
      const after = chars.filter((_, i) => i > first.at && !places.includes(i)).join('');
      const fresh = pieces(doc, `${before}${text}${fill}${after}`);
      node.replaceWith(...fresh);
    } else if (isText) setText(node, [...(node.textContent ?? '')].filter((_, i) => !places.includes(i)).join(''));
    else node.remove();
  }
}

/** Ticks the box at one place, in whichever way it was drawn. */
export function tick(p: Element, at: number): void {
  const letter = lettersOf(p)[at];
  if (!letter) return;
  const { node } = letter;
  // Word's own check box remembers that it is ticked.
  for (let up = node.parentElement; up && !isW(up, 'p'); up = up.parentElement) {
    if (!isW(up, 'sdt')) continue;
    const checked = up.getElementsByTagNameNS(W14, 'checked')[0];
    if (checked) checked.setAttributeNS(W14, `${checked.prefix ?? 'w14'}:val`, '1');
    break;
  }
  if (isW(node, 't')) {
    const chars = [...(node.textContent ?? '')];
    chars[letter.at] = TICKED;
    setText(node, chars.join(''));
    return;
  }
  const t = make(p.ownerDocument, 't');
  setText(t, TICKED);
  node.replaceWith(t);
}
