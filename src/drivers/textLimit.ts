// How long an answer a box takes ("500字以内", "0/500", maxlength), and a long answer cut to it where a sentence ends.
// A page given more than it takes cuts the text in the middle of a word, or refuses the form at the end.
import { limitInLabel, plainNumbers, type LengthLimit } from '../answers/limit';
import type { Control } from '../engine/types';

export type TextLimit = LengthLimit;

/** A smaller limit is for a name or a code, which cut short would be wrong. */
const LEAST = 50;
const LEVELS = 3;
const MAX_WORDS = 300;

const PATTERNS: readonly [RegExp, TextLimit['unit']][] = [
  [/(?:不(?:得|能|可)?(?:超过|多于|大于)|最多|至多|上限|限制?|少于|控制在|≤)\s*(?:为|在|输入)?\s*(\d{2,5})\s*(?:个)?(?:字|汉字|字符|中文)/, 'chars'],
  [/(\d{2,5})\s*(?:个)?(?:字|汉字|字符)(?:符)?\s*(?:以内|之内|以下|内|为限|上限)/, 'chars'],
  [/(?:max(?:imum)?(?:\s+of)?|up to|no more than|not more than|not exceed(?:ing)?|limit(?:ed)?(?: to)?|within|under|at most)\s*:?\s*(\d{2,5})\s*(?:characters?|chars?)\b/i, 'chars'],
  [/(\d{2,5})\s*(?:-|\s)?(?:characters?|chars?)\s*(?:max(?:imum)?|limit|or (?:less|fewer))/i, 'chars'],
  [/(?:max(?:imum)?(?:\s+of)?|up to|no more than|not more than|not exceed(?:ing)?|limit(?:ed)?(?: to)?|within|under|at most)\s*:?\s*(\d{2,5})\s*words?\b/i, 'words'],
  [/(\d{2,5})\s*(?:-|\s)?words?\s*(?:max(?:imum)?|limit|or (?:less|fewer))/i, 'words'],
];
/** A counter by the box: "0/500", "12 / 500 字". */
const COUNTER = /^\s*(?:已输入\s*)?\d{1,5}\s*[/／]\s*(\d{2,5})\s*(?:个?字符?|characters?|chars?)?\s*$/;

function limitInWords(words: string): TextLimit | null {
  const text = plainNumbers(words.normalize('NFKC'));
  for (const [re, unit] of PATTERNS) {
    const m = re.exec(text);
    const max = Number(m?.[1]);
    if (m && max >= LEAST && !/不$/.test(text.slice(0, m.index))) return { max, unit };
  }
  return null;
}

/** The limit the page states for this box, or null. The label comes in: it often holds the words. */
export function limitOf(control: Control, label: string): TextLimit | null {
  const el = control.el;
  const found: TextLimit[] = [];
  const own = Number(el.getAttribute('maxlength'));
  if (own >= LEAST) found.push({ max: own, unit: 'chars' });
  const said = limitInLabel([label, el.getAttribute('placeholder'), el.getAttribute('aria-label'), ...(el.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean).map((id) => el.ownerDocument.getElementById(id)?.textContent)].filter(Boolean).join('\n'));
  if (said && said.max >= LEAST) found.push(said);
  let at = el.parentElement;
  for (let i = 0; at && i < LEVELS; i++, at = at.parentElement) {
    // With another box in it, the words may be about that one.
    if (at.querySelectorAll('textarea, input:not([type="hidden"]), [contenteditable="true"]').length > 1) break;
    const words = at.textContent ?? '';
    if (words.length > MAX_WORDS) break;
    const near = limitInWords(words);
    if (near) found.push(near);
    for (const part of at.querySelectorAll('*')) {
      const max = part.childElementCount <= 3 ? Number(COUNTER.exec(part.textContent ?? '')?.[1]) : 0;
      if (max >= LEAST) found.push({ max, unit: 'chars' });
    }
    if (found.length > 0) break;
  }
  const characters = found.filter((f) => f.unit === 'chars').sort((a, b) => a.max - b.max)[0];
  const byWords = found.find((f) => f.unit === 'words');
  // The tighter of the two; an English word is about six characters with its space.
  return characters && byWords ? (characters.max < byWords.max * 6 ? characters : byWords) : (characters ?? byWords ?? null);
}
