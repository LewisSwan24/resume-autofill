// Institution 1, Qualification 1, Institution 2, Qualification 2 one under another: entries told apart by the number in
// each label, with no card or row around them.
import type { FieldContext } from './types';

const ENTRY_WORD =
  /\b(?:institution|school|university|college|qualification|degree|course|subject|major|employer|company|organi[sz]ation|firm|job|title|position|role|dates?|from|to|start|end|started|finished|grade|result|gpa|duties|responsibilities|supervisor|manager|reason|referee|reference|project|award|name|relationship|year)\b|学校|院校|专业|学历|学位|公司|单位|职位|职务|岗位|部门|时间|起止|经历|项目|推荐人|证明人|姓名|关系|奖项/i;
/** Two lines of one address, two choices of job, two telephones: none of them entries of the resume. */
const NO_ENTRY = /address|\bline\b|street|phone number|\btel\b|prefer|choice|desired|unit\b|campus|store|document|file|question|a-?level|language|skill|地址|志愿|意向|期望|应聘|报考|选择|城市|附件|材料|问题|语言|技能/i;
const PEOPLE = /^(?:(?:professional |academic |character )?(?:referee|reference)|推荐人|证明人)$/i;
/** "Second referee name", 第二推荐人电话. */
const ORDINAL_PERSON = /^(?:(first|second|third|1st|2nd|3rd)\s(referee|reference)(?:'s)?\s?(.*)|第[一二三1-3](推荐人|证明人)(.*))$/i;
const DIGIT: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, one: 1, two: 2, three: 3 };
const N = '([1-9]|[一二三四五]|one|two|three)';

const AT_THE_END = new RegExp(`^(.*?[^\\d\\s#(（])\\s*[#(（]?\\s*${N}\\s*[)）]?\\s*[*＊:：]?\\s*$`, 'i');
const NTH = /^第([一二三四五1-5])[段份个位家所]\s*(.+)$/;
const WORD_FIRST = new RegExp(`^((?:(?:professional|academic|character)\\s+)?(?:referee|reference|employer|job|education|degree|school|institution|qualification|project|position|role)|推荐人|证明人|学校|公司|单位|项目|工作经历|教育经历|项目经历)\\s*#?${N}\\s*(?:[:：,，–—-]\\s*|\\s+|(?=\\p{Script=Han}))(.+)$`, 'iu');

/** What the label asks once its number is out, and which entry the number means. */
export function numberIn(label: string): { asks: string; nth: number } | null {
  const text = label.trim();
  if (text.length > 60 || NO_ENTRY.test(text) || !ENTRY_WORD.test(text)) return null;
  const digit = (d: string): number => DIGIT[d.toLowerCase()] ?? Number(d);
  const nth = NTH.exec(text);
  if (nth) return { asks: nth[2]!, nth: digit(nth[1]!) };
  const ordinal = ORDINAL_PERSON.exec(text);
  if (ordinal) return { asks: `${ordinal[2] ?? ordinal[4]} ${ordinal[3] ?? ordinal[5]}`.trim(), nth: ordinal[1] ? (/^(?:first|1st)$/i.test(ordinal[1]) ? 1 : /^(?:second|2nd)$/i.test(ordinal[1]) ? 2 : 3) : digit(/第(.)/.exec(text)![1]!) };
  const first = WORD_FIRST.exec(text);
  if (first) return { asks: PEOPLE.test(first[1]!) ? `${first[1]}${/\p{Script=Han}$/u.test(first[1]!) ? '' : ' '}${first[3]}` : first[3]!, nth: digit(first[2]!) };
  const last = AT_THE_END.exec(text);
  if (last && !(/\p{Script=Latin}$/u.test(last[1]!) && /\p{Script=Han}/u.test(last[2]!))) return { asks: last[1]!, nth: digit(last[2]!) };
  return null;
}

/** Puts such boxes into the entry their number says. A number that stands alone in its part (Project 1) is left as it is. */
export function groupNumbered(contexts: readonly FieldContext[]): FieldContext[] {
  const found = contexts.map((c) => (c.group ? null : numberIn(c.evidence[0]?.text ?? '')));
  const parts = new Map<string, Map<string, Set<number>>>();
  const roots = new Map<Element | null, number>();
  const partOf = (c: FieldContext): string => {
    if (!roots.has(c.sectionRoot)) roots.set(c.sectionRoot, roots.size);
    return `${roots.get(c.sectionRoot)}|${c.sectionTitle ?? ''}`;
  };
  contexts.forEach((c, i) => {
    const f = found[i];
    if (!f) return;
    const asks = f.asks.toLowerCase().replace(/\s+/g, ' ').trim();
    const part = parts.get(partOf(c)) ?? new Map<string, Set<number>>();
    parts.set(partOf(c), part.set(asks, (part.get(asks) ?? new Set<number>()).add(f.nth)));
  });
  return contexts.map((c, i) => {
    const f = found[i];
    if (!f) return c;
    // At least one question of this part is asked of the first and of the second.
    const part = [...parts.get(partOf(c))!.values()];
    if (!part.some((ns) => ns.has(1) && ns.has(2)) && !(f.nth > 1 && /^(?:referee|reference|推荐人|证明人)/i.test(f.asks))) return c;
    const [head, ...rest] = c.evidence;
    return {
      ...c,
      evidence: [{ ...head!, text: f.asks, shown: head!.shown ?? head!.text }, ...rest],
      group: { key: `${partOf(c)}|numbered`, index: f.nth - 1, root: c.sectionRoot ?? c.control.el },
    };
  });
}
