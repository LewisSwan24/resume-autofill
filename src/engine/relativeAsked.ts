// 父亲姓名, 母亲工作单位, "Father's occupation": a box for one relative by name, wherever it stands. It takes that relative's
// entry and never another's. Pure.
import type { FieldKey } from './types';

export type Relative = 'father' | 'mother' | 'spouse' | 'sibling' | 'child';

const WHO: readonly (readonly [Relative, RegExp])[] = [
  ['father', /^(?:父亲|爸爸)的?|^(?:father|dad)(?:'s)?\s+/i],
  ['mother', /^(?:母亲|妈妈)的?|^(?:mother|mum|mom)(?:'s)?\s+/i],
  ['spouse', /^(?:配偶|爱人)的?|^(?:spouse|partner|husband|wife)(?:'s)?\s+/i],
  ['sibling', /^(?:兄弟姐妹|兄弟|姐妹|哥哥|弟弟|姐姐|妹妹)的?|^(?:brother|sister|sibling)(?:'s)?\s+/i],
  ['child', /^(?:子女|孩子|儿子|女儿)的?|^(?:child|son|daughter)(?:'s)?\s+/i],
];
const WHAT: readonly (readonly [RegExp, FieldKey])[] = [
  [/^(?:姓名|名字|(?:full )?name)$/, 'family.name'],
  [/^(?:工作单位|单位|单位名称|工作单位名称|所在单位|公司|工作单位及部门|employer|company|workplace)$/, 'family.employer'],
  [/^(?:职务|职位|职业|岗位|工作岗位|occupation|job title|position|profession)$/, 'family.position'],
  [/^(?:电话|手机|手机号|手机号码|联系电话|联系方式|电话号码|phone|phone number|mobile|contact number)$/, 'family.phone'],
  [/^(?:工作)?单位(?:及|和|与|、)(?:职务|职位|岗位)$/, 'family.employerAndPosition'],
  [/^政治面貌$/, 'family.politicalStatus'],
  [/^(?:出生日期|出生年月|生日|date of birth)$/, 'family.birthDate'],
  [/^(?:学历|文化程度|最高学历|education|highest education)$/, 'family.education'],
  [/^(?:年龄|age)$/, 'family.age'],
  [/^(?:住址|地址|家庭住址|现住址|address)$/, 'family.address'],
];

const tidy = (label: string): string => label.normalize('NFKC').replace(/[‘’]/g, "'").replace(/^\s*(?:\d{1,2}|[一二三四五六七八九十]{1,2})[.、)]\s*/, '').replace(/[\s*＊:：]+$/, '').trim();

const ABOUT = "(?:的)?(?:信息|情况|基本信息|基本情况|个人信息|资料|(?:'s)? (?:details|information|info))?";
const TITLES: readonly (readonly [Relative, RegExp])[] = [
  ['father', new RegExp(`^(?:父亲|爸爸|father|dad)${ABOUT}$`, 'i')],
  ['mother', new RegExp(`^(?:母亲|妈妈|mother|mum|mom)${ABOUT}$`, 'i')],
  ['spouse', new RegExp(`^(?:配偶|爱人|丈夫|妻子|spouse|partner|husband|wife|spouse or partner)${ABOUT}$`, 'i')],
  ['sibling', new RegExp(`^(?:兄弟姐妹|兄弟|姐妹|siblings?|brothers? and sisters?)${ABOUT}$`, 'i')],
  ['child', new RegExp(`^(?:子女|孩子|children|child|dependants?|dependents?)${ABOUT}$`, 'i')],
];

/** The relative a part of the form is about, from its heading: 父亲, 母亲信息, "Father's details". */
export function whoseSection(title: string | null | undefined): Relative | null {
  const text = title ? tidy(title) : '';
  return text ? (TITLES.find(([, re]) => re.test(text))?.[0] ?? null) : null;
}

/** Whose and what, when the label is that and nothing more, or stands under a heading that says whose. */
export function relativeAsked(label: string, title?: string | null): { who: Relative; key: FieldKey } | null {
  const text = tidy(label);
  for (const [who, re] of WHO) {
    const m = re.exec(text);
    if (!m) continue;
    const what = text.slice(m[0].length).trim().toLowerCase();
    const key = WHAT.find(([words]) => words.test(what))?.[1];
    return key ? { who, key } : null;
  }
  const under = whoseSection(title);
  const bare = under && WHAT.find(([words]) => words.test(text.toLowerCase()))?.[1];
  return under && bare ? { who: under, key: bare } : null;
}

const PRINTED: readonly (readonly [Relative, RegExp])[] = [
  ['father', /^(?:父亲?|爸爸|father|dad)$/i],
  ['mother', /^(?:母亲?|妈妈|mother|mum|mom)$/i],
  ['spouse', /^(?:配偶|爱人|丈夫|妻子|spouse|husband|wife|partner)$/i],
  ['sibling', /^(?:兄弟姐妹|siblings?)$/i],
];
/** 哥哥, 祖父, 父亲或母亲: somebody, and the resume does not say who of the family that is. */
const SOMEONE = /^(?:[大二三长次小])?(?:兄长?|弟弟?|姐姐?|妹妹?|哥哥?|兄弟|姐妹|兄弟\/姐妹|外?祖[父母]|外?祖父母|爷爷|奶奶|外[公婆]|姥姥|姥爷|岳[父母]|公公|婆婆|儿子?|女儿?|子女|孩子|父母|父亲?(?:或|\/|、)母亲?|其他(?:亲属|成员)?|亲属|(?:elder |younger )?(?:brother|sister)|son|daughter|child(?:ren)?|parents?|grand(?:father|mother|parents?)|(?:father|mother)-in-law|other)$/i;

/** Who a printed 父亲 or "Mother" stands for: one of the family, somebody the resume cannot tell, or nobody at all. */
export function relativePrinted(text: string): Relative | 'unsure' | null {
  const said = text.normalize('NFKC').replace(/^\s*\d{1,2}[.、)]\s*/, '').replace(/[\s*:]+$/, '').trim();
  const word = /[\u3400-\u9fff]/.test(said) ? said.replace(/\s+/g, '').replace(/\d$/, '') : said;
  return PRINTED.find(([, re]) => re.test(word))?.[0] ?? (SOMEONE.test(word) ? 'unsure' : null);
}

const RELATION = /^\s*(?:与?(?:本人|申请人|应聘者)?的?关系|称谓|称呼|relation(?:ship)?(?: to (?:you|applicant))?)\s*[*＊]?\s*$/i;
/** What stands over a cell, when the table has a line of headings and the cells of both lines pair up. */
function headOf(cell: Element): string {
  const line = cell.parentElement;
  const heads = cell.closest('table')?.querySelector('tr');
  if (!line || !heads || heads === line || heads.children.length !== line.children.length) return '';
  return heads.children[[...line.children].indexOf(cell)]?.textContent ?? '';
}

/** The same for the line of a table a box stands in, from the cells that hold words and no box. */
export function relativeOfLine(el: Element): Relative | 'unsure' | null {
  const line = el.closest('tr, [role="row"]');
  if (!line) return null;
  for (const cell of line.querySelectorAll('td, th, [role="cell"], [role="gridcell"], [role="rowheader"]')) {
    const text = cell.textContent ?? '';
    if (text.length > 24 || cell.contains(el) || cell.querySelector('input, select, textarea, [contenteditable], [role="combobox"]')) continue;
    const who = relativePrinted(text);
    if (who) return who;
    // 舅舅, "Godmother" under 关系: whatever the word, it is somebody, and nobody the resume tells of.
    if (/\p{L}/u.test(text) && !/\p{L}/u.test(headOf(cell).replace(RELATION, '')) && RELATION.test(headOf(cell))) return 'unsure';
  }
  return null;
}
