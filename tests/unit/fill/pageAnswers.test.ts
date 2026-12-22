// What a page already says stays: a place someone answered, a record under one of a school's two names, and a
// graduation date the resume knows only to the month. All made up, on forms in Beisen's own shape where it matters.
import { afterEach, describe, expect, it } from 'vitest';
import { fillOneField, runFill } from '../../../src/fill/runFill';
import { clearHighlights } from '../../../src/fill/highlight';
import { createSampleFiles, createSampleProfile, type Resume } from '../../../src/schema';
import { beisenSelect } from '../../shared/beisenForm';

const zh = createSampleProfile().resumes.find((r) => r.id === 'sample-zh')! as Resume;
const files = createSampleFiles();
/** Lives in a city no list below offers. */
const abroad: Resume = structuredClone(zh);
abroad.basics.currentLocation = { country: '示例国', province: '', city: '云山市', district: '' };
abroad.contact.address = { ...abroad.contact.address, country: '示例国', province: '', city: '云山市', district: '' };

afterEach(() => {
  clearHighlights();
  document.body.innerHTML = '';
});

const box = (id: string) => document.getElementById(id) as HTMLInputElement;
const select = (id: string, options: string[], picked = 0) =>
  `<select id="${id}">${options.map((o, i) => `<option${i === picked ? ' selected' : ''}>${o}</option>`).join('')}</select>`;
const basics = (rows: string) => {
  document.body.innerHTML = `<form><h2>基本信息</h2><div><label for="nm">姓名</label><input id="nm"></div>${rows}</form>`;
};
const row = (label: string, control: string, id: string) => `<div><label for="${id}">${label}</label>${control}</div>`;
const fill = async (resume: Resume) => (await runFill(document, { resume, files })).report.fields;

describe('a place the page already holds', () => {
  const PLACES = ['请选择', '北京市', '上海市', '其他'];
  const BEISEN_PLACE = `<div class="form-item form-item--phoenix"><div class="form-item__title"><label class="form-item__text">现居住地</label></div>
    <div class="form-item__control">${beisenSelect()}</div></div>`;

  it('stays in Beisen’s picker, and the applicant is asked', async () => {
    basics(BEISEN_PLACE);
    const input = document.querySelector<HTMLInputElement>('.phoenix-select__input')!;
    input.value = '海山省/海山市';
    const fields = await fill(abroad);
    expect(input.value).toBe('海山省/海山市');
    expect(fields.find((f) => f.fieldKey === 'basics.currentLocation')).toMatchObject({
      outcome: 'needs_review', note: 'answer_held', observed: '海山省/海山市',
    });
  });

  it('stays in a text box', async () => {
    basics(row('现居住地', '<input id="at">', 'at'));
    box('at').value = '海山市';
    expect((await fill(abroad)).find((f) => f.label === '现居住地')).toMatchObject({ outcome: 'needs_review', note: 'answer_held', observed: '海山市' });
    expect(box('at').value).toBe('海山市');
  });

  it('stays on a plain list moved off its first option, which is no answer', async () => {
    basics(row('现居住地', select('at', PLACES, 2), 'at'));
    expect((await fill(abroad)).find((f) => f.label === '现居住地')).toMatchObject({ outcome: 'needs_review', note: 'answer_held', observed: '上海市' });
    expect(box('at').value).toBe('上海市');
    basics(row('现居住地', select('at', PLACES), 'at'));
    await fill(abroad);
    expect(box('at').value).toBe('其他');
  });

  it('is written over when the applicant asks for it', async () => {
    basics(row('现居住地', '<input id="at">', 'at'));
    box('at').value = '海山市';
    const id = (await runFill(document, { resume: abroad, files }, { idFor: (el) => el.id })).report.fields.find((f) => f.label === '现居住地')!.fieldId;
    await fillOneField(document, { resume: abroad, files }, id, 'basics.currentLocation', { idFor: (el) => el.id });
    expect(box('at').value).toContain('云山市');
  });

  it('that is the resume’s own is not picked again', async () => {
    basics(BEISEN_PLACE);
    const input = document.querySelector<HTMLInputElement>('.phoenix-select__input')!;
    input.value = '广东省/深圳市/南山区';
    let clicks = 0;
    document.querySelector('.phoenix-select')!.addEventListener('click', () => (clicks += 1));
    expect((await fill(zh)).find((f) => f.fieldKey === 'basics.currentLocation')).toMatchObject({ outcome: 'filled', observed: '广东省/深圳市/南山区' });
    expect(clicks).toBe(0);
  });

  it('gives way to the resume’s when all it says is 其他 and the list has the place', async () => {
    basics(row('现居住地', select('at', ['请选择', '北京市', '深圳市', '其他'], 3), 'at'));
    const inShenzhen = structuredClone(zh);
    inShenzhen.basics.currentLocation = { country: '', province: '广东省', city: '深圳市', district: '' };
    await fill(inShenzhen);
    expect(box('at').value).toBe('深圳市');
  });
});

describe('a record the page already holds under one of a name’s two languages', () => {
  const card = (n: number) => `<div class="entry"><h4>教育经历 ${n}</h4>
    <div class="row"><label for="s${n}">学校名称</label><input id="s${n}"></div>
    <div class="row"><label for="m${n}">专业</label><input id="m${n}"></div></div>`;
  const run = async (mine: string, shown: string) => {
    document.body.innerHTML = `<form><h2>教育经历</h2><div id="edu">${card(1)}</div><button type="button" id="add">添加教育经历</button></form>`;
    document.getElementById('add')!.addEventListener('click', () => {
      const edu = document.getElementById('edu')!;
      edu.insertAdjacentHTML('beforeend', card(edu.children.length + 1));
    });
    box('s1').value = shown;
    const resume = structuredClone(zh);
    resume.education = [{ ...zh.education[0]!, school: mine, schoolEn: '', major: '示例工程' }];
    await fill(resume);
    return { cards: document.querySelectorAll('.entry').length, school: box('s1').value, major: box('m1').value };
  };
  const BOTH = '星河理工大学 Xinghe Institute of Technology';

  it.each([
    [BOTH, '星河理工大学'],
    [BOTH, 'Xinghe Institute of Technology'],
    ['星河理工大学（Xinghe Institute of Technology）', '星河理工大学'],
    ['Xinghe Institute of Technology 星河理工大学', '星河理工大学'],
    ['星河理工大学', BOTH],
    ['The University of Xinghe 星河大学', 'University of Xinghe'],
    [BOTH, '星河理工'],
    ['星河大学 Xinghe University', '星河大学（XHU）'],
  ])('%s is the school shown as %s', async (mine, shown) => {
    expect(await run(mine, shown)).toEqual({ cards: 1, school: shown, major: '示例工程' });
  });

  it.each([
    ['星河大学 Xinghe University', '星河大学附属学院'],
    ['星河大学附属学院 Xinghe University Affiliated College', '星河大学'],
    ['星河大学 Xinghe University', 'Xinghe University College'],
    ['星河大学 Xinghe University', 'Xinghe University of Technology'],
    ['星河大学 Xinghe University', '南星河大学'],
    ['星河大学 Xinghe University', '星河大学 Xinghe Medical College'],
    ['Xinghe University', 'Xinghe University College'],
    ['星河大学', '南星河大学'],
  ])('%s is not the school shown as %s', async (mine, shown) => {
    expect(await run(mine, shown)).toEqual({ cards: 2, school: shown, major: '' });
  });
});

describe('a graduation date', () => {
  const studied = (endDate: string): Resume => {
    const r = structuredClone(zh);
    r.education = [
      { ...zh.education[0]!, school: '星河大学', degree: 'bachelor', startDate: '2020-09', endDate: '2024-06', current: false },
      { ...zh.education[0]!, school: '云山大学', degree: 'master', startDate: '2024-09', endDate, current: false },
    ];
    return r;
  };
  const graduation = (attrs = 'type="date"') => basics(row('毕业时间', `<input id="gr" ${attrs}>`, 'gr'));

  it('known to the day goes in to the day', async () => {
    graduation();
    expect((await fill(studied('2026-12-09'))).find((f) => f.label === '毕业时间')).toMatchObject({ outcome: 'filled' });
    expect(box('gr').value).toBe('2026-12-09');
  });

  it.each([['a date box', 'type="date"'], ['a text box that shows the day', 'placeholder="YYYY-MM-DD"']])(
    'known to the month is left to the applicant in %s: no first of the month is made up',
    async (_, attrs) => {
      graduation(attrs);
      expect((await fill(studied('2026-11'))).find((f) => f.label === '毕业时间')).toMatchObject({
        outcome: 'needs_review', note: 'day_missing', value: '2026-11',
      });
      expect(box('gr').value).toBe('');
    },
  );

  it('known to the month is not called filled for a day the page has in that month', async () => {
    graduation();
    box('gr').value = '2026-11-01';
    expect((await fill(studied('2026-11'))).find((f) => f.label === '毕业时间')).toMatchObject({ outcome: 'needs_review' });
    expect(box('gr').value).toBe('2026-11-01');
  });

  it('known to the month goes in where the form asks for the month', async () => {
    graduation('type="month"');
    expect((await fill(studied('2026-11'))).find((f) => f.label === '毕业时间')).toMatchObject({ outcome: 'filled' });
    expect(box('gr').value).toBe('2026-11');
  });

  it('asked once, with no part of the form for schools, is the highest degree’s, whichever comes first', async () => {
    document.body.innerHTML = `<form><div><label for="sc">毕业院校</label><input id="sc"></div><div><label for="gr">毕业时间</label><input id="gr" type="month"></div></form>`;
    const fields = await fill(studied('2026-11'));
    expect([box('sc').value, box('gr').value]).toEqual(['云山大学', '2026-11']);
    // It is no card, so the report counts it as none of the resume's entries.
    expect(fields.every((f) => f.entry === undefined)).toBe(true);
  });
});
