// Whether a page and a resume mean the same school, company, project or award. One of them often writes the name in two
// languages in one box (星河理工大学 Xinghe Institute of Technology) and the other in one.
import { isNearName } from '../dictionary/options';
import { withoutCountry } from '../dictionary/places';

interface Name {
  zh?: string;
  en?: string;
}

const HAN = /\p{Script=Han}/u;
const LATIN = /[a-z]/i;
const BETWEEN = /[\s([{/|·,、:\-–—]+$/;
/** An English half that narrows the Chinese one instead of translating it: another school than the Chinese name says. */
const NARROWS = /\b(?:affiliated|attached)\b/i;

/** The name in each language it is written in. Neither for one that mixes them (上海ABC公司 is one name). */
function inEachLanguage(raw: string): Name {
  const name = raw.normalize('NFKC').trim();
  const letters: string[] = [...name].map((c) => (HAN.test(c) ? 'h' : LATIN.test(c) ? 'l' : ' '));
  const order = letters.join('').replace(/ /g, '').replace(/(.)\1+/g, '$1');
  if (order === 'h') return { zh: name };
  if (order === 'l') return { en: name };
  if (order !== 'hl' && order !== 'lh') return {};
  const at = [...name].slice(0, letters.indexOf(order[1]!)).join('').length;
  const first = name.slice(0, at).replace(BETWEEN, '');
  let second = name.slice(at).trim();
  // The bracket around the second name opened before it.
  if (/[)\]}]$/.test(second) && !/[([{]/.test(second)) second = second.slice(0, -1).trim();
  const [zh, en] = order === 'hl' ? [first, second] : [second, first];
  return NARROWS.test(en) && !zh.includes('附属') ? {} : { zh, en };
}

const plain = (s: string): string =>
  s.toLowerCase().replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^the /, '');
/** XHU: short for the name, so it says nothing against another way of writing it. */
const isShort = (en: string): boolean => /^[A-Z]{2,6}$/.test(en);

/** The same name with one side, or both, in two languages: every language both are written in agrees. */
export function sameInOneLanguage(a: string, b: string): boolean {
  const [x, y] = [inEachLanguage(a), inEachLanguage(b)];
  if (!(x.zh && x.en) && !(y.zh && y.en)) return false;
  const zh = x.zh && y.zh ? plain(x.zh) === plain(y.zh) : undefined;
  const en = x.en && y.en ? plain(x.en) === plain(y.en) : undefined;
  if (zh === false || (en === false && !(zh && (isShort(x.en!) || isShort(y.en!))))) return false;
  return zh === true || en === true;
}

/** Words that make a longer English name another school: Xinghe University College is not Xinghe University. */
const ANOTHER_SCHOOL = /^(?:of|for|at|college|school|institute|academy|hospital|affiliated)\b/;
/** After a Chinese name: 浙江大学城市学院, 诺丁汉大学（宁波）. 本部 is the school itself. */
const SAME_SCHOOL_ZH = /^(?:\d*|本部|主校区|[a-z]{2,6}|\p{Script=Han}大)$/u;

/** One name inside the other, with what is left over naming another school: 南星河大学, Xinghe University of Technology. */
function namesAnotherSchool(a: string, b: string): boolean {
  const [short, long] = [plain(a), plain(b)].sort((x, y) => x.length - y.length) as [string, string];
  const at = long.indexOf(short);
  if (at < 0 || short === long) return false;
  const rest = long.slice(short.length).trim();
  return at > 0 || (HAN.test(long) ? /(?:大学|学院)$/.test(short) && !SAME_SCHOOL_ZH.test(rest) : ANOTHER_SCHOOL.test(rest));
}

/**
 * The page shows this entry: under one of its names, in either language, or by an option our fill would have picked for
 * it ("星河理工大学" put in as "星河理工大学（XHU）" or "星河理工"). Else a second run would take its own pick for someone's.
 */
export function showsEntry(shown: string, names: readonly string[], module: string): boolean {
  const picked = (n: string): boolean =>
    isNearName(n, shown) && !(module === 'education' && namesAnotherSchool(n, shown));
  const page = inEachLanguage(shown);
  const alone = module === 'education' ? withoutCountry(shown) : shown;
  return names.some((n) => {
    if (sameInOneLanguage(n, shown) || picked(n) || (alone !== shown && plain(alone) === plain(n))) return true;
    const mine = inEachLanguage(n);
    // A page in one language is held against that half of a name in two.
    const half = page.zh && page.en ? undefined : page.zh ? mine.zh : page.en ? mine.en : undefined;
    return half !== undefined && half !== n && picked(half);
  });
}
