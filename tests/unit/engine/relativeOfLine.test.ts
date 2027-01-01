// 父亲 and 母亲 printed at the start of the lines of a table on a page.
import { expect, it } from 'vitest';
import { planFill } from '../../../src/engine/plan';
import { relativePrinted } from '../../../src/engine/relativeAsked';
import { scanDocument } from '../../../src/engine/scan';
import { createSampleProfile } from '../../../src/schema/samples';

const zh = createSampleProfile().resumes.find((r) => r.id === 'sample-zh')!;
function names(who: string[], resume = zh, cell = (w: string) => `<td>${w}</td>`): string[] {
  document.body.innerHTML = `<form><h3>家庭成员</h3><table><thead><tr>${['关系', '姓名', '工作单位'].map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${who.map((w) => `<tr>${cell(w)}<td><input></td><td><input></td></tr>`).join('')}</tbody></table></form>`;
  const { contexts, classifications } = scanDocument(document);
  const { steps } = planFill(contexts, classifications, resume, {}, { now: new Date('2026-12-29') });
  return contexts.map((c) => {
    const intent = steps.find((s) => s.fieldId === c.control.id)?.intent;
    return intent?.kind === 'text' ? intent.text : '';
  });
}
const [FATHER, MOTHER, NONE] = [['林建国', '浙江某机械有限公司'], ['王丽', '杭州市某小学'], ['', '']];

it('puts each one on their own line, in whatever order', () => {
  expect(names(['父亲', '母亲'])).toEqual([...FATHER, ...MOTHER]);
  expect(names(['母亲', '父 亲'])).toEqual([...MOTHER, ...FATHER]);
});

it('leaves a line empty for somebody the resume does not have or cannot tell', () => {
  expect(names(['哥哥', '姐姐'])).toEqual([...NONE, ...NONE]);
  expect(names(['配偶', '母亲'])).toEqual([...NONE, ...MOTHER]);
  expect(names(['父亲或母亲', '其他'])).toEqual([...NONE, ...NONE]);
  expect(names(['舅舅', '母亲'])).toEqual([...NONE, ...MOTHER]);
  const two = { ...zh, family: [...zh.family, { ...zh.family[0]!, name: '林二' }] };
  expect(names(['父亲', '母亲'], two)).toEqual([...NONE, ...MOTHER]);
});

it('goes by the order of the resume where the lines are only numbered', () => {
  expect(names(['1', '2'])).toEqual([...FATHER, ...MOTHER]);
});

it('knows who is meant, and who is not in the words at all', () => {
  expect(['父亲：', '母 亲', '爱人', 'Mother', '兄弟姐妹'].map(relativePrinted)).toEqual(['father', 'mother', 'spouse', 'mother', 'sibling']);
  expect(['大哥', '祖父', 'Younger sister', '父母'].map(relativePrinted)).toEqual(['unsure', 'unsure', 'unsure', 'unsure']);
  expect(['姓名', '工作单位', '1', '', '父亲所在单位', '家庭成员'].map(relativePrinted)).toEqual([null, null, null, null, null, null]);
});
