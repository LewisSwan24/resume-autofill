import { describe, expect, it } from 'vitest';
import { planFill } from '../../../src/engine/plan';
import { scanDocument } from '../../../src/engine/scan';
import { typedRows } from '../../../src/editor/typed';
import { ASKED_SHORT_DAYS, dropAsked, noteAsked, readAskedShort, shortQuestionsLeft, stillAsked } from '../../../src/library/askedShort';
import { canBeCommon, editCommon, keepCommon, keepCommonAuto, mergeCommon, withFormAnswers, type CommonAnswer } from '../../../src/library/commonAnswers';
import { createSampleProfile, ProfileSchema } from '../../../src/schema';

const keep = (list: CommonAnswer[], question: string, answer: string, at = 1) => keepCommon(list, { question, answer }, at, `id${list.length}${at}`);

describe('the book of short questions', () => {
  it('has one entry for one thing, however it was asked', () => {
    let list = keep([], '* 能否接受倒班：', '可以');
    list = keep(list, '是否愿意轮班', '是', 2);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ question: '能否接受倒班', also: ['是否愿意轮班'], answer: '可以', at: 2 });
  });
  it('keeps two entries when another wording has another answer, and leaves the first one alone', () => {
    let list = keep(keep([], '能否接受倒班', '可以'), '是否愿意轮班', '不愿意', 2);
    expect(list.map((a) => a.answer)).toEqual(['不愿意', '可以']);
    list = keep(keep([], '能否接受倒班', '可以'), '是否愿意轮班', '可以');
    list = keep(list, '是否愿意轮班', '不愿意', 3);
    expect(list.map((a) => [a.question, a.answer, a.also])).toEqual([['是否愿意轮班', '不愿意', []], ['能否接受倒班', '可以', []]]);
  });
  it.each(['身份证号', '登录密码', '意向门店', '为什么选择我司', 'Why this role?', '内推码', '报名序号', 'Registration number', 'Candidate ID'])('never takes %s', (q) => {
    expect(canBeCommon(q)).toBe(false);
    expect(keep([], q, 'x')).toEqual([]);
  });
  it('an edit cannot take the words of another entry', () => {
    const list = keep(keep([], '能否接受倒班', '可以'), '通勤时间多久', '40', 2);
    expect(editCommon(list, list[0]!.id, { question: '能否接受倒班？' }, 3)).toBeNull();
    expect(editCommon(list, list[0]!.id, { answer: '50' }, 3)![0]).toMatchObject({ question: '通勤时间多久', answer: '50' });
  });
  it('two devices: the later answer stands, and nothing said on either is lost', () => {
    const mine = keep(keep([], '能否接受倒班', '可以', 5), '通勤时间多久', '40', 1);
    const theirs = keep(keep([], '能否接受倒班？', '不可以', 9), '是否吸烟', '否', 2);
    const out = mergeCommon(mine, theirs);
    expect(out.map((a) => a.answer).sort()).toEqual(['40', '不可以', '否'].sort());
    expect(new Set(out.map((a) => a.id)).size).toBe(3);
    expect(mergeCommon(out, theirs)).toEqual(out);
  });
  it('is read back with the profile, and a profile without it still opens', () => {
    const p = createSampleProfile();
    expect(ProfileSchema.parse(p).commonAnswers).toBeUndefined();
    const commonAnswers = keepCommonAuto([], { question: '能否接受倒班', answer: '可以' }, 1, 'a');
    expect(ProfileSchema.parse(JSON.parse(JSON.stringify({ ...p, commonAnswers }))).commonAnswers).toEqual(commonAnswers);
  });
});

describe('what the fill itself writes', () => {
  const run = (html: string, commonAnswers: CommonAnswer[], siteAnswers: { site: string; question: string; answer: string; at: number }[] = []) => {
    document.body.innerHTML = html;
    const { contexts, classifications } = scanDocument(document);
    const resume = withFormAnswers(createSampleProfile().resumes.find((r) => r.id === 'sample-zh')!, { commonAnswers, siteAnswers }, 'https://a.example.com/apply');
    const { steps } = planFill(contexts, classifications, resume, {});
    return steps.map((s) => (s.intent.kind === 'text' ? s.intent.text : s.intent.kind === 'choice' ? s.intent.display : s.intent.kind));
  };
  const box = (label: string) => `<form><label for="q">${label}</label><input id="q"></form>`;
  const auto = keepCommonAuto([], { question: '能否接受轮换安排', answer: '可以接受' }, 1, 'a');

  it('goes in word for word once it was said so', () => expect(run(box('能否接受轮换安排？'), auto)).toEqual(['可以接受']));
  it('stays empty without the tick, in other words, and turned round', () => {
    expect(run(box('能否接受轮换安排'), keep([], '能否接受轮换安排', '可以接受'))).toEqual([]);
    const shifts = keepCommonAuto([], { question: '能否接受倒班', answer: '可以' }, 1, 'a');
    expect(run(box('是否愿意轮班'), shifts)).toEqual([]);
    expect(run(box('是否不接受轮换安排'), auto)).toEqual([]);
  });
  it('what this employer was told comes first', () =>
    expect(run(box('能否接受轮换安排'), auto, [{ site: 'a.example.com', question: '能否接受轮换安排', answer: '不接受', at: 1 }])).toEqual(['不接受']));
});

describe('questions noted for later', () => {
  const f = (label: string, more: object = {}) => ({ fieldId: label, label, fieldKey: null, section: null, outcome: 'unmatched', confidence: 0, ...more }) as never;
  it('takes what one answer could serve, and nothing else', () => {
    const fields = [f('* 能否接受倒班'), f('是否有亲属在我司任职'), f('银行卡号'), f('请描述一次你解决难题的经历'), f('备用名称说明'), f('备用名称说明'), f('是否吸烟', { outcome: 'filled' }), f('一周能来几天？')];
    expect(shortQuestionsLeft(fields)).toEqual(['能否接受倒班', '一周能来几天？']);
  });
  it('counts one question once, drops it when answered, and forgets it after a while', () => {
    let list = noteAsked([], ['能否接受倒班', '是否吸烟'], 1);
    list = noteAsked(list, ['是否愿意轮班'], 2);
    expect(list).toEqual([{ question: '能否接受倒班', times: 2, at: 2 }, { question: '是否吸烟', times: 1, at: 1 }]);
    expect(stillAsked(list, { commonAnswers: keep([], '是否接受轮班', '可以') }).map((q) => q.question)).toEqual(['是否吸烟']);
    expect(dropAsked(list, ['是否吸烟？'])).toHaveLength(1);
    expect(readAskedShort(list, ASKED_SHORT_DAYS * 86_400_000 + 2)).toEqual([list[0]]);
    expect(readAskedShort(undefined, 1)).toBeNull();
  });
});

describe('an answer typed where the address does not say whose form it is', () => {
  const f = (label: string) => ({ fieldId: label, label, fieldKey: null, section: null, outcome: 'unmatched', confidence: 0 }) as never;
  const SHARED = 'https://app.mokahr.com/';
  const kept = (labels: string[], url: string) => {
    const profile = createSampleProfile();
    return typedRows(labels.map(f), labels.map((l) => ({ frameId: 0, fieldId: l, value: '可以' })), profile, 'sample-zh', 'zh', url).map((r) => r.destination.to);
  };
  it('can be kept for every employer, and only if it makes sense for every one', () => {
    expect(kept(['能否接受倒班', '意向门店', '银行卡号', '报名序号'], SHARED)).toEqual(['common']);
    expect(kept(['能否接受倒班'], 'https://a.example.com/')).toEqual(['site']);
    expect(kept(['能否接受倒班', '能否接受倒班'], SHARED)).toEqual([]);
    // A form in a file, not on a page.
    expect(kept(['能否接受倒班'], '')).toEqual([]);
  });
});
