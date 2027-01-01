// Boxes that go on about the person just named, and the sheet for a first day: never the applicant's own number or old job.
import { expect, it } from 'vitest';
import { planFill } from '../../../src/engine/plan';
import { scanDocument } from '../../../src/engine/scan';
import { createSampleProfile } from '../../../src/schema/samples';

const { resumes } = createSampleProfile();
function filled(lang: 'zh' | 'en', parts: Record<string, string[]>): string[] {
  document.body.innerHTML = `<form>${Object.entries(parts).map(([t, l]) => `<section><h2>${t}</h2>${l.map((x) => `<div><label>${x}<input type="text"></label></div>`).join('')}</section>`).join('')}</form>`;
  const { contexts, classifications } = scanDocument(document);
  const { steps } = planFill(contexts, classifications, resumes.find((r) => r.id === `sample-${lang}`)!, {}, { now: new Date('2026-12-29') });
  return contexts.map((c) => {
    const intent = steps.find((s) => s.fieldId === c.control.id)?.intent;
    return intent?.kind === 'text' ? intent.text : '';
  });
}

it('gives the contact’s number after the contact, and the applicant’s where that is asked', () => {
  expect(filled('zh', { 基本信息: ['姓名', '性别', '联系电话', '邮箱', '紧急联系人', '与本人关系', '联系电话'] }).slice(2)).toEqual(['13800138000', 'zhiyuan.lin@example.com', '王丽', '母亲', '13700137000']);
  expect(filled('zh', { 基本信息: ['姓名', '性别', '邮箱', '紧急联系人', '与本人关系', '联系电话'] })[5]).toBe('13700137000');
});

it('leaves a number empty when nothing says whose it is', () => {
  expect(filled('zh', { 基本信息: ['姓名', '性别', '邮箱', '紧急联系人', '联系电话'] })[4]).toBe('');
});

it('never gives the applicant’s own to a next of kin the resume does not name', () => {
  expect(filled('en', { 'Application form': ['Full name', 'Email', 'Phone', 'Next of kin', 'Relationship', 'Phone', 'Address'] }).slice(2)).toEqual(['0412345678', '', '', '', '']);
  // A box in between that is the applicant's ends it.
  expect(filled('en', { 'Personal details': ['Full name', 'Emergency contact', 'Phone', 'Date of birth', 'Email', 'Address'] }).slice(4)).toEqual(['zhiyuan.lin@example.com', '1 Example St, Canberra, ACT 2600, Australia']);
});

it('takes 部门 and 入职日期 on the sheet for a first day for the new job, and those beside the last employer for the old one', () => {
  expect(filled('zh', { 员工入职登记表: ['部门', '岗位', '入职日期', '姓名', '性别', '手机', '上一家单位名称', '离职日期'] })).toEqual(['', '', '', '林知远', '男', '13800138000', '腾讯', '2023-09']);
  const job = filled('zh', { 基本信息: ['姓名', '手机'], 工作经历: ['公司名称', '部门', '职位', '入职日期'] });
  expect(job[2]).toBe('字节跳动');
  expect(job[3]).not.toBe('');
  expect(job[5]).not.toBe('');
});

it('leaves the phone of a company’s contact, a contractor’s firm and an internship still to come empty', () => {
  expect(filled('zh', { 实习生申请表: ['姓名', '性别', '手机', '实习起止时间', '实习单位名称', '实习单位联系人', '单位地址', '联系人电话'] }).slice(2)).toEqual(['13800138000', '', '', '', '', '']);
  expect(filled('en', { 'Contractor form': ['Company name', 'ABN', 'Contact person', 'Contact phone'] })).toEqual(['', '', '', '']);
  // The last employer and the applicant's own number stay.
  const own = filled('en', { 'Personal details': ['Full name', 'Email', 'Contact phone'], 'Employment history': ['Company name', 'Job title'] });
  expect(own.slice(2)).toEqual(['0412345678', 'ByteDance', 'Data Analyst Intern']);
});

it('leaves the phone of the other side’s 联系人 empty, once the form knows the applicant', () => {
  expect(filled('zh', { 就业协议书: ['毕业生姓名', '性别', '专业', '用人单位名称', '联系人', '联系电话'] }).at(-1)).toBe('');
  expect(filled('zh', { 基本信息: ['姓名', '性别', '邮箱', '联系电话'] }).at(-1)).toBe('13800138000');
});
