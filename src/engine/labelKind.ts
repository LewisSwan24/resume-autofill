// What kind of thing a label asks for, by its last words: a day, a phone, a number. A label that is only like one the
// dictionary knows has to ask for the same kind of thing.

const KINDS: readonly (readonly [string, RegExp])[] = [
  ['kind', /(?:类型|类别|种类|性质)$|(?:^| )(?:type|kind|category)$/],
  ['date', /(?:时间|日期|年月|年份|年月日|时候)$|(?:^| )(?:date|dates|year|start|finish|started|ended|commenced)$/],
  ['phone', /(?:电话|手机|手机号|手机号码|电话号码|联系方式)$|(?:^| )(?:phone|telephone|mobile|tel|phone number|mobile number|telephone number|contact number)$/],
  ['email', /(?:邮箱|邮件|邮箱地址)$|(?:^| )(?:e ?mails?|email address(?:es)?|e mail address(?:es)?)$/],
  ['address', /(?:地址|住址)$|(?:^| )address(?:es)?$/],
  ['code', /(?:代码|编码|邮编)$|(?:^| )(?:code|postcode|zip|zipcode)$/],
  ['number', /(?:编号|号码|号)$|(?:^| )(?:number|no|id)$/],
];

interface Kind {
  name: string;
  /** The words before it: 退伍 of 退伍时间. */
  of: string;
}

function kindOf(norm: string): Kind | null {
  // "When did you leave?" is no "Why did you leave?".
  const when = /^(?:when|what (?:year|date))\b(.*)$/.exec(norm);
  if (when) return { name: 'date', of: when[1]!.replace(/\b(?:did|do|does|can|could|will|would|you|your|the|a|is|was|are|were)\b/g, ' ').replace(/\s+/g, ' ').trim() };
  // "Date of graduation", "Address of employer".
  const first = /^(date|year|address|type|telephone|phone|email|number) of (.+)$/.exec(norm);
  if (first) return { name: first[1] === 'year' ? 'date' : first[1] === 'type' ? 'kind' : first[1] === 'telephone' ? 'phone' : first[1]!, of: first[2]! };
  for (const [name, re] of KINDS) {
    const m = re.exec(norm);
    if (m) return { name, of: norm.slice(0, m.index).trim() };
  }
  return null;
}

const shares = (a: string, b: string): boolean => {
  if (/\p{Script=Han}/u.test(a) || /\p{Script=Han}/u.test(b)) return [...a].some((c) => /\p{Script=Han}/u.test(c) && b.includes(c));
  const words = new Set(a.split(' '));
  return b.split(' ').some((w) => words.has(w));
};

/** "Degree start" is no "Degree", "Telephone" no "Telephone type", and 退伍时间 no 获奖时间. Both already normalized. */
export function sameKind(label: string, known: string): boolean {
  // Dateofbirth, 证件号码 and 证件号: the same words, run together or cut short.
  if (label.replace(/ /g, '') === known.replace(/ /g, '')) return true;
  // 出生日期 Date of birth: said twice, and either half will do.
  if (/\p{Script=Han}/u.test(label) && /[a-z]{2}/.test(label)) {
    const halves = [label.replace(/[^\p{Script=Han}]+/gu, ' ').trim(), label.replace(/\p{Script=Han}+/gu, ' ').replace(/\s+/g, ' ').trim()];
    return halves.some((h) => h !== '' && sameKind(h, known));
  }
  const [a, b] = [kindOf(label), kindOf(known)];
  if (!a && !b) return true;
  if (a?.name !== b?.name) return false;
  return !a!.of || !b!.of || shares(a!.of, b!.of);
}
