// The unit a form prints beside a box and not in its label: 元/月 or K after a salary, % after a rank, 米 after a height.
// Written into the wrong one, a right figure is a wrong answer. DOM reads only.
import type { FieldContext } from './types';

const MONEY = '(?:人民币|澳元|澳币|美元|美金|rmb|cny|aud|usd|a\\$|us\\$)?\\s*(?:元|万元?|w|千元?|k)?';
const PER = '(?:\\s*(?:[/／每]|per)\\s*(?:年|月|天|日|小时|year|annum|month|day|hour|yr|mo|hr)|\\s*p\\.?a\\.?)?';
const UNIT = new RegExp(
  `^(?:${MONEY}${PER}|[%％]|个?月|周|天|日|年|小时|days?|weeks?|months?|years?|hours?|cm|m|厘米|公分|米|kg|公斤|千克|斤|lbs?|pounds?|[/／]\\s*\\d{1,3}(?:\\.\\d{1,2})?|分制|人|名)$`,
  'i',
);
const BESIDE = [
  '.ant-input-suffix', '.ant-input-group-addon', '.ant-input-number-suffix', '.ant-input-number-group-addon', '.el-input__suffix', '.el-input-group__append',
  '.arco-input-suffix', '.arco-input-group-suffix', '.arco-input-group-addafter', '.ivu-input-group-append', '.ivu-input-suffix', '.n-input__suffix', '.t-input__suffix', '.t-input-group',
  '.semi-input-suffix', '.van-field__button', '.van-field__right-icon', '.input-group-text', '.input-group-addon', '.input-group-append', '.MuiInputAdornment-positionEnd',
].join(',');
const GROUP = '.ant-input-group-wrapper, .ant-input-affix-wrapper, .ant-input-number-group-wrapper, .ant-input-number-affix-wrapper, .el-input, .el-input-group, .arco-input-group-wrapper, .arco-input-inner-wrapper, .ivu-input-wrapper, .n-input, .t-input__wrap, .semi-input-wrapper, .van-field, .input-group, .MuiInputBase-root';

const words = (node: Node | null | undefined): string => (node?.textContent ?? '').replace(/\s+/g, ' ').trim().replace(/^[（(]\s*|\s*[)）]$/g, '');
const asUnit = (text: string): string => (text.length > 0 && text.length <= 16 && UNIT.test(text) ? text : '');

function besideBox(el: HTMLElement): string {
  const group = el.closest(GROUP);
  for (const part of group?.querySelectorAll(BESIDE) ?? []) {
    if (part.contains(el)) continue;
    const unit = asUnit(words(part));
    if (unit) return unit;
  }
  // Plain text right after the box, or after the wrapper that holds nothing else.
  let at: HTMLElement | null = el;
  for (let up = 0; at && up < 3; up += 1) {
    for (let next: ChildNode | null = at.nextSibling; next; next = next.nextSibling) {
      const text = words(next);
      if (!text) continue;
      if (next.nodeType === 1 && ((next as Element).matches('input, select, textarea, button') || (next as Element).querySelector('input, select, textarea'))) return '';
      return asUnit(text);
    }
    const parent: HTMLElement | null = at.parentElement;
    if (!parent || parent.querySelectorAll('input:not([type=hidden]), select, textarea').length > 1) return '';
    at = parent;
  }
  return '';
}

/** 请输入月薪（元）, 单位：万元 in the grey text of the box itself. */
function inPlaceholder(el: HTMLElement): string {
  const grey = el.getAttribute('placeholder')?.normalize('NFKC') ?? '';
  const said = /\(([^()]{1,16})\)/.exec(grey)?.[1] ?? /单位\s*[:：]?\s*(\S{1,10})/.exec(grey)?.[1] ?? '';
  return asUnit(said.trim());
}

const TAKES_UNIT: ReadonlySet<string> = new Set([
  'jobIntention.salaryMin', 'jobIntention.salaryMax', 'jobIntention.salaryRange', 'questions.currentSalary', 'jobIntention.noticePeriod', 'questions.internshipMonths',
  'questions.yearsExperience', 'questions.yearsLeading', 'questions.hoursPerWeek', 'basics.height', 'basics.weight', 'education.ranking', 'education.gpa', 'education.averageMark',
]);

/** The box's own label with the unit beside it, as if the form had said it there: 期望薪资（元/月）. */
export function askedWithUnit(label: string, fieldKey: string | null, ctx: FieldContext): string {
  if (!fieldKey || !TAKES_UNIT.has(fieldKey)) return label;
  const { el, kind } = ctx.control;
  if (kind !== 'text' && kind !== 'textarea') return label;
  try {
    const box = el.matches('input, textarea') ? el : (el.querySelector<HTMLElement>('input, textarea') ?? el);
    const unit = besideBox(box) || inPlaceholder(box);
    // W is how job sites write 万.
    return unit && !label.includes(unit) ? `${label}（${unit.replace(/w/i, '万')}）` : label;
  } catch {
    return label;
  }
}
