// An answer given to one form, in the terms of another form's box: 可以 is 是 on a list of 是 and 否, and "4" is "3-4 天" on a list
// of spans. Null wherever the box has no one place for it. Pure.
export interface AskedBox {
  takes: 'line' | 'long' | 'day' | 'month' | 'list';
  options: readonly string[];
}

const plain = (text: string): string => text.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
const bare = (text: string): string => plain(text).replace(/[\s,，.。!！;；、]+/g, ' ').trim();

const YES = /^(?:是|是的|可以|可|能|能够|愿意|接受|可以接受|能接受|能够接受|愿意接受|可接受|有|会|同意|没问题|yes|y|true|yes i (?:can|am|do|have|will|would)|i (?:can|am|do|have|will)|willing|able|available|是 (?:可以|愿意|接受|能|有)|yes (?:willing|able|available))$/;
const NO = /^(?:否|不|不是|不可以|不能|不能够|不愿意|不接受|不能接受|不可接受|没有|无|不会|不同意|no|n|false|no i (?:can not|cannot|can't|am not|do not|don't|have not|haven't|will not|won't)|i (?:cannot|can't|am not|do not|don't|have not|haven't)|not (?:willing|able|available)|unwilling|unable|否 (?:不可以|不愿意|不接受|不能|没有))$/;

/** A yes or a no and nothing else. "可以，但需提前通知" is neither: it says more. */
export function yesOrNo(text: string): 'yes' | 'no' | null {
  const t = bare(text).replace(/[’]/g, "'");
  return YES.test(t) ? 'yes' : NO.test(t) ? 'no' : null;
}

const UNITS: readonly (readonly [string, RegExp])[] = [
  ['minute', /^(?:分钟?|mins?|minutes?)/], ['hour', /^(?:个?小时|hrs?|hours?)/], ['day', /^(?:天|日|days?)/], ['week', /^(?:周|个?星期|weeks?)/],
  ['month', /^(?:个?月|months?)/], ['year', /^(?:年|years?|yrs?)/], ['km', /^(?:公里|千米|km|kilomet(?:re|er)s?)/], ['kg', /^(?:公斤|千克|kg|kilograms?)/], ['percent', /^%/],
];
const unitOf = (text: string): string | null | undefined => {
  const t = text.replace(/^(?:\/|每|per |a )\s*(?:周|星期|week|月|month|天|day)/, '').trim();
  if (!t) return null;
  const hit = UNITS.find(([, re]) => re.test(t));
  // Words after the figure that are no unit: it is not a bare measure.
  return hit && !t.replace(hit[1], '').replace(/^\s*(?:\/|每|per |a )\s*(?:周|星期|week|月|month|天|day)/, '').trim() ? hit[0] : undefined;
};

interface Span {
  from: number;
  to: number;
  unit: string | null;
}

/** "4", "4天", "3-4天", "5天及以上", "10 hours or more": the figures it covers. Null when it is anything else. */
export function spanOf(text: string): Span | null {
  const t = plain(text).replace(/个(?=小时|月|星期)/g, '');
  const more = /(?:及|或)?以上$|\+$| or more$|(?:或|及)更多$/.exec(t);
  const m = /^(\d+(?:\.\d+)?)\s*(?:([^\d\s~～–—至到-]*)\s*(?:-|~|～|–|—|至|到| to )\s*(\d+(?:\.\d+)?))?\s*(.*)$/.exec(more ? t.slice(0, more.index).trim() : t);
  if (!m) return null;
  const unit = unitOf(m[4]!.replace(/\+$/, '').trim());
  if (unit === undefined) return null;
  const from = Number(m[1]);
  if (m[3] !== undefined) return more || Number(m[3]) < from ? null : { from, to: Number(m[3]), unit };
  return { from, to: more ? Infinity : from, unit };
}

const single = <T>(list: readonly T[]): T | null => (list.length === 1 ? list[0]! : null);

function onList(answer: string, options: readonly string[]): string | null {
  const same = options.filter((o) => plain(o) === plain(answer));
  if (same.length > 0) return single(same);
  const said = yesOrNo(answer);
  // 是 and 否 are both there: a list with one side alone means something else by it.
  if (said) return options.some((o) => yesOrNo(o) === (said === 'yes' ? 'no' : 'yes')) ? single(options.filter((o) => yesOrNo(o) === said)) : null;
  const span = spanOf(answer);
  if (!span) return null;
  return single(
    options.filter((o) => {
      const s = spanOf(o);
      return !!s && (s.unit === span.unit || s.unit === null || span.unit === null) && s.from <= span.from && s.to >= span.to;
    }),
  );
}

const HAN = /\p{Script=Han}/u;

/** What this box would take for that answer; `asked` is its question, for the language it is in. */
export function fitAnswer(answer: string, box: AskedBox, asked: string): string | null {
  const text = answer.trim();
  if (!text) return null;
  if (box.takes === 'list') return onList(text, box.options);
  if (box.takes === 'day') return /^\d{4}-\d\d-\d\d$/.test(text) ? text : null;
  if (box.takes === 'month') return /^\d{4}-\d\d(?:-\d\d)?$/.test(text) ? text.slice(0, 7) : null;
  if (box.takes === 'line' && text.includes('\n')) return null;
  if (HAN.test(asked) === HAN.test(text) || !/\p{L}/u.test(text)) return text;
  // A question in the other language: a yes is a yes there too, and anything longer is not put into it.
  const said = yesOrNo(text);
  if (said) return HAN.test(asked) ? (said === 'yes' ? '是' : '否') : said === 'yes' ? 'Yes' : 'No';
  return null;
}
