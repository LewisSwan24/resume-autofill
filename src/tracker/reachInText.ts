// A phone number, a chat account or a home address inside a long answer: "……可以打 139 1111 4444 找我。" The answer is worth
// keeping and the number is not, so the clause that has it can be taken out and what is left still reads. Only what is
// plainly one counts: a figure, a year, the street of a shop in a story are none. Pure.

export interface InText {
  text: string;
  /** The clauses taken out, in their order. */
  gone: string[];
}

type Span = [start: number, end: number];

/** Full-width digits and signs, letter for letter, so that places in the text stay the same. */
const plain = (text: string): string => text.replace(/[\uff01-\uff5e]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[\u3000\u00a0]/g, ' ').replace(/[‐-―]/g, '-');

/** 13800000000 条记录 is a figure. */
const COUNTED = String.raw`(?!\d)(?!\s*(?:余|多)?\s*(?:条|元|次|个|行|人|台|部|万|亿|份|件|名|位用户|%|rows?\b|records?\b|users?\b|requests?\b|people\b|units?\b|times\b|dollars?\b|items?\b|downloads?\b|orders?\b))`;
const SEP = String.raw`[ .-]?`;
const PHONES = [
  new RegExp(String.raw`(?<![\w./=-])(?:(?:\+|00)?86${SEP})?1[3-9]\d${SEP}\d{4}${SEP}\d{4}${COUNTED}`, 'g'),
  new RegExp(String.raw`(?<![\w./=-])(?:(?:\+|00)61${SEP}(?:\(0\) ?)?|\(?0)4\d{2}\)?${SEP}\d{3}${SEP}\d{3}${COUNTED}`, 'g'),
  // By its shape alone: 010-12345678, (02) 5550 1234.
  new RegExp(String.raw`(?<![\w./=-])(?:0\d{2,3}-\d{7,8}(?:-\d{1,5})?|\(0\d{1,3}\) ?\d{3,4}[ -]?\d{4})${COUNTED}`, 'g'),
];
/** Any other number only where the words before it say what it is. */
const CALLED = new RegExp(
  String.raw`(?:电话|手机|座机|致电|拨打|打给我|联系方式|\b(?:tel|phone|mobile|cell|whatsapp|call|ring|text|reach|contact) ?(?:me|us)?)(?:号码?|number|no\.?|是|为|at|on|is|[:( ]){0,6}(\+?\(?\d[\d ().-]{5,18}\d)${COUNTED}`,
  'gi',
);
const YEARS = /^\(?(?:19|20)\d{2}\)?(?:[ .-]+\d{1,2}){0,2}(?: ?- ?(?:19|20)\d{2}(?:[ .-]+\d{1,2}){0,2})?$/;
const CHAT = [
  /(?:微信号|我的微信|加我?微信|\bwechat id|\bmy wechat|\bweixin id)(?:号|是|为|is|[: ]){1,4}[a-z][\w-]{5,19}(?![\w@.])/gi,
  /(?:微信|\bwechat) ?: ?[a-z][\w-]{5,19}(?![\w@.])/gi,
  new RegExp(String.raw`(?:QQ ?号码?|我的 ?QQ|加我? ?QQ|\bQQ ?:)(?:是|为|[: ]){0,3}\d{5,11}${COUNTED}`, 'gi'),
];

/** Somebody's own door: said to be where they live, or a street, a number and a flat. */
const LIVES_ZH = /(?:住在|家住|现住|居住|住址|我家|家里在|家庭地址|联系地址|通讯地址|收件地址|邮寄地址|寄到|寄给我)/;
const DOOR_ZH = /[\p{Script=Han}\dA-Za-z]{0,24}?(?:(?:路|街|大道|巷|胡同|弄)\s*\d+\s*(?:号|弄)|(?:小区|花园|公寓|家园|新村|苑|宿舍|园区|村)[\p{Script=Han}\d]{0,6}?\s*\d+\s*(?:号楼|栋|幢|座|单元|号|室))(?:[\p{Script=Han}\d-]{0,12}?\d+\s*(?:号楼|栋|幢|座|单元|层|楼|室|号|房))*(?:\s*\d{2,4}(?!\d|\s*[年月日天人个次元%]))?/gu;
const FLAT_ZH = /\d+\s*(?:单元|室|房)/;
const SHOP_ZH = /公司|门店|店铺|商店|超市|餐厅|单位|客户|学校|医院|银行|工厂|仓库|分行|网点|项目|活动/;
const STREET_EN = 'Street|St|Road|Rd|Avenue|Ave|Drive|Dr|Lane|Ln|Court|Ct|Place|Pl|Crescent|Cres|Parade|Pde|Terrace|Tce|Boulevard|Blvd|Highway|Hwy|Close|Circuit|Cct|Way';
const DOOR_EN = new RegExp(
  String.raw`(?:\b(?:Unit|Apt|Apartment|Flat|Suite|Level) ?\w{1,5},? ?(?:/ ?)?)?\b\d{1,5}[A-Za-z]?(?:/\d{1,5})? (?:[A-Z][\w'’-]+ ){1,3}(?:${STREET_EN})\b\.?(?:,? [A-Z][a-z'’-]+){0,3}(?:,? [A-Z]{2,3}\b)?(?:,? \d{4,5}\b)?`,
  'g',
);
const LIVES_EN = /\b(?:I(?:'m| am)? (?:currently |now )?(?:live|living|reside|residing|stay|staying)|my (?:home |current |postal |mailing |residential )?address|home address|post(?:al address| it)|mail(?:ing address| it)|send (?:it|them) to|based at)\b/i;
const SHOP_EN = /\b(?:office|store|shop|compan(?:y|ies)|client|clinic|site|branch|restaurant|school|hospital|warehouse|project|building|event)\b/i;
const FULL_EN = /\b(?:NSW|VIC|QLD|ACT|WA|SA|TAS|NT|[A-Z]{2}),? \d{4,5}$/;

const ENDS = /[。！？!?;；\n]/;
const isEnd = (text: string, i: number): boolean => ENDS.test(text[i] ?? '') || (text[i] === '.' && /^(?:\s|$)/.test(text.slice(i + 1, i + 2)) && !/\b(?:St|Rd|Ave|Dr|Ln|Ct|Pl|Mr|Ms|Mrs|No|Tel)$/.test(text.slice(0, i)));
const isPause = (text: string, i: number): boolean => text[i] === '，' || (text[i] === ',' && !/\d/.test(text[i + 1] ?? ''));

/** The clause around a place in the text: from the mark before it to the one after it. */
function clauseOf(text: string, [start, end]: Span): Span {
  let from = start;
  let to = end;
  while (from > 0 && !isEnd(text, from - 1) && !isPause(text, from - 1)) from -= 1;
  while (to < text.length && !isEnd(text, to) && !isPause(text, to)) to += 1;
  return [from, to];
}

function spans(source: string): Span[] {
  const text = plain(source);
  // Every one of them has two digits together, or is a name after the word for the account.
  if (!/\d\d|微信|wechat|weixin|\d\s*号/i.test(text)) return [];
  const out: Span[] = [];
  const add = (at: number, length: number) => out.push([at, at + length]);
  for (const one of [...PHONES, ...CHAT]) for (const m of text.matchAll(one)) add(m.index, m[0].length);
  for (const m of text.matchAll(CALLED)) {
    const number = m[1]!.trim();
    const digits = number.replace(/\D/g, '').length;
    if (digits >= 7 && digits <= 15 && !YEARS.test(number)) add(m.index, m[0].length);
  }
  for (const m of text.matchAll(DOOR_ZH)) {
    const here: Span = [m.index, m.index + m[0].length];
    const [from, to] = clauseOf(text, here);
    const clause = text.slice(from, to);
    if (LIVES_ZH.test(clause) || (FLAT_ZH.test(m[0]) && !SHOP_ZH.test(clause))) out.push(here);
  }
  for (const m of text.matchAll(DOOR_EN)) {
    const here: Span = [m.index, m.index + m[0].length];
    const before = text.slice(clauseOf(text, here)[0], m.index);
    if (LIVES_EN.test(before) || (FULL_EN.test(m[0]) && !SHOP_EN.test(before))) out.push(here);
  }
  return out;
}

/** What is taken out for one of them, with the mark that goes with it. */
function cutOf(text: string, at: Span): Span {
  const [from, to] = clauseOf(text, at);
  const [first, last] = [from === 0 || isEnd(text, from - 1), to >= text.length || isEnd(text, to)];
  if (!first) return [from - 1, to];
  if (!last) return [from, to + 1];
  // A whole sentence, or a whole line.
  if (text[to] === '\n') return [from, text[from - 1] === '\n' || from === 0 ? to + 1 : to];
  return [from, Math.min(to + 1, text.length)];
}

/** The text without them. As it came when there are none. */
export function cutReach(source: string): InText {
  const found = spans(source);
  if (found.length === 0) return { text: source, gone: [] };
  const cuts: Span[] = [];
  for (const [from, to] of found.map((at) => cutOf(plain(source), at)).sort((a, b) => a[0] - b[0])) {
    const last = cuts.at(-1);
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else cuts.push([from, to]);
  }
  let text = '';
  let at = 0;
  for (const [from, to] of cuts) {
    text += source.slice(at, from);
    at = to;
  }
  text = (text + source.slice(at)).replace(/^[\s，,、；;。.]+/, '').replace(/[，,、；;\s]+$/, '').replace(/[，,]\s*(?=[。.！!？?；;])/g, '');
  return { text, gone: cuts.map(([from, to]) => source.slice(from, to).replace(/^[\s，,]+|[\s，,]+$/g, '')) };
}

export const hasReach = (text: string): boolean => spans(text).length > 0;

/** The text of a form file, line by line as its cells are: also a home address in the cell after the one that asks for it. */
export function reachInLines(lines: readonly string[], asks: (label: string) => boolean): string[] {
  const out = new Set<string>();
  const said = lines.map((l) => l.trim()).filter(Boolean);
  said.forEach((line, i) => {
    const label = i > 0 && said[i - 1]!.length <= 20 ? said[i - 1]! : '';
    if (hasReach(line) || (label && asks(label) && !asks(line) && !/[：:]/.test(line) && (line.match(/\d/g) ?? []).length >= 1 && line.length >= 5 && line.length <= 80)) out.add(line.length > 60 ? `${line.slice(0, 60)}…` : line);
  });
  return [...out];
}
