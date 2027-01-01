// The boxes after "name of a relative who works here" are about that relative.
import { afterEach, expect, it } from 'vitest';
import { scanDocument } from '../../../src/engine/scan';

afterEach(() => document.body.replaceChildren());

const keys = (labels: string[], title = ''): (string | null)[] => {
  document.body.innerHTML = `<form><section>${title ? `<h3>${title}</h3>` : ''}${labels.map((l, i) => `<div><label for="b${i}">${l}</label><input id="b${i}"></div>`).join('')}</section></form>`;
  const { contexts, classifications } = scanDocument(document);
  return labels.map((_, i) => classifications[contexts.findIndex((c) => c.control.el.id === `b${i}`)]?.fieldKey ?? null);
};

it.each([
  [['在本公司工作的亲友姓名', '工作部门及职位', '联系方式'], '社会关系'],
  [['我司任职亲属姓名', '部门', '职位', '与本人关系'], ''],
  [['Name of any relative working for us', 'Department', 'Relationship', 'Phone number'], ''],
])('%j are the relative’s', (labels, title) => {
  expect(keys(labels, title).slice(1)).toEqual(labels.slice(1).map(() => null));
});

it.each([
  [['父亲姓名', '工作单位', '联系电话'], '家庭成员', 'family.'],
  [['姓名', '联系电话', '邮箱'], '基本信息', 'contact.phone'],
  [['紧急联系人姓名', '联系电话'], '紧急联系人', 'emergencyContact.phone'],
  [['推荐人姓名', '联系电话'], '推荐人', 'referees.phone'],
])('%j keep what they had', (labels, title, second) => {
  expect(keys(labels, title).slice(1).some((k) => k?.startsWith(second))).toBe(true);
});

it('stops at the first box that says whose it is, and does not reach far down the form', () => {
  expect(keys(['在本公司工作的亲友姓名', '职位', '本人手机号码', '电子邮箱']).slice(2)).toEqual(['contact.phone', 'contact.email']);
});
