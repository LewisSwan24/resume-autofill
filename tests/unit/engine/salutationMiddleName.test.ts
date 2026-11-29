// Two name fields forms ask for and the resume did not have: a salutation (Mr, Ms, Dr; 先生, 女士) and a middle name.
import { afterEach, describe, expect, it } from 'vitest';
import type { FillIntent } from '../../../src/drivers/types';
import type { Control, OptionInfo } from '../../../src/engine/types';
import { resolveValue, toIntent, type RawValue } from '../../../src/engine/values';
import { FIELD_DEPS } from '../../../src/engine/fieldDeps';
import { scanDocument } from '../../../src/engine/scan';
import { MODULES } from '../../../src/editor/modules';
import { enumOptions } from '../../../src/editor/enumLabels';
import { resumeTerms } from '../../../src/capture/sanitize';
import { ResumeSchema, type Resume } from '../../../src/schema';
import { getFieldKeyDef } from '../../../src/schema/fieldKeys';

afterEach(() => {
  document.body.innerHTML = '';
});

const en = (basics: Record<string, unknown>): Resume => ResumeSchema.parse({ id: 'e', title: 'E', locale: 'en-AU', basics });
const control = (kind: Control['kind'], extra: Partial<Control> = {}): Control => ({
  id: 'c1',
  el: document.createElement('input'),
  kind,
  lib: 'native',
  ...extra,
});
const opts = (...labels: string[]): OptionInfo[] => labels.map((label) => ({ label }));
function picked(i: FillIntent | null, options: OptionInfo[]): string {
  if (!i || i.kind !== 'choice') throw new Error(`not a choice: ${JSON.stringify(i)}`);
  const m = i.match(options);
  return m.status === 'matched' ? options[m.index]!.label : m.status;
}
const intent = (key: string, raw: RawValue, c: Control, locale: Resume['locale'] = 'en-AU') => toIntent(getFieldKeyDef(key)!, raw, c, locale, {});
const keys = (html: string) => {
  document.body.innerHTML = html;
  return scanDocument(document).classifications.map((c) => c.fieldKey);
};
const row = (label: string, control: string, id: string) => `<div><label for="${id}">${label}</label>${control}</div>`;

describe('the resume keeps a salutation and a middle name', () => {
  it('both start empty, and a salutation is one of a fixed set', () => {
    const r = en({});
    expect(r.basics.salutation).toBeNull();
    expect(r.basics.middleName).toBe('');
    expect(en({ salutation: 'dr', middleName: 'Qiming' }).basics).toMatchObject({ salutation: 'dr', middleName: 'Qiming' });
    expect(() => en({ salutation: 'sir' })).toThrow();
  });

  it('the editor shows them beside the other name fields, the salutation as a pick list in both languages', () => {
    const basics = MODULES.find((m) => m.module === 'basics')!.fields.map((f) => f.key);
    expect(basics.slice(0, 4)).toEqual(['salutation', 'familyName', 'givenName', 'middleName']);
    expect(enumOptions('salutation', 'zh').map((o) => o.label)).toEqual(['先生', '女士', '太太', '小姐', '中性称谓', '博士', '不透露']);
    expect(enumOptions('salutation', 'en').map((o) => o.label)).toEqual(['Mr', 'Ms', 'Mrs', 'Miss', 'Mx', 'Dr', 'Prefer not to say']);
  });
});

describe('filling them', () => {
  it('puts a middle name between the given and family names of a Latin-script full name', () => {
    expect(resolveValue('basics.fullName', en({ givenName: 'Zhiyuan', middleName: 'Qiming', familyName: 'Lin' }), 0, 'basics')?.raw).toBe('Zhiyuan Qiming Lin');
    expect(resolveValue('basics.fullName', en({ givenName: 'Zhiyuan', familyName: 'Lin' }), 0, 'basics')?.raw).toBe('Zhiyuan Lin');
    expect(resolveValue('basics.middleName', en({ middleName: 'Qiming' }), 0, 'basics')?.raw).toBe('Qiming');
  });

  it('a full name asked for also hands the page the middle name, and nothing else of the resume', () => {
    expect(FIELD_DEPS['basics.fullName']).toEqual(expect.arrayContaining(['basics.middleName']));
  });

  it('picks the salutation the resume holds, in either language, and never one from the gender', () => {
    const list = opts('Mr.', 'Ms.', 'Mrs.', 'Miss', 'Dr.', 'Prof.');
    expect(picked(intent('basics.salutation', 'mr', control('select')), list)).toBe('Mr.');
    expect(picked(intent('basics.salutation', 'dr', control('select')), list)).toBe('Dr.');
    expect(picked(intent('basics.salutation', 'ms', control('select'), 'zh-CN'), opts('先生', '女士'))).toBe('女士');
    expect(picked(intent('basics.salutation', 'mx', control('select')), list)).not.toBe('Mr.');
    expect(resolveValue('basics.salutation', en({ gender: 'male' }), 0, 'basics')).toBeNull();
  });
});

describe('finding them on a page', () => {
  it('reads Title, Salutation, 称谓 and Middle name in the personal details', () => {
    const salutations = '<option>Mr.</option><option>Ms.</option><option>Dr.</option>';
    expect(
      keys(`<fieldset><legend>Personal information</legend>
        ${row('Title', `<select id="a">${salutations}</select>`, 'a')}
        ${row('First name', '<input id="b">', 'b')}${row('Middle name', '<input id="c">', 'c')}${row('Last name', '<input id="d">', 'd')}
        </fieldset>`),
    ).toEqual(['basics.salutation', 'basics.givenName', 'basics.middleName', 'basics.familyName']);
    expect(keys(`<h3>Your details</h3>${row('Salutation', `<select id="e">${salutations}</select>`, 'e')}`)).toEqual(['basics.salutation']);
    expect(keys(`<h3>基本信息</h3>${row('称谓', '<select id="a"><option>先生</option><option>女士</option></select>', 'a')}`)).toEqual(['basics.salutation']);
  });

  it('still reads a job title as the position, not a salutation', () => {
    expect(keys(`<fieldset><legend>Work experience</legend>${row('Company', '<input id="a">', 'a')}${row('Title', '<input id="b">', 'b')}</fieldset>`))
      .toEqual(['work.company', 'work.position']);
  });
});

describe('recordings', () => {
  it('scrub a middle name and the full name it is part of', () => {
    const terms = resumeTerms({ basics: { familyName: 'Min', givenName: 'Fakeyuan', middleName: 'Quillon Ray' } });
    expect(terms).toContain('Quillon Ray');
    expect(terms).toContain('Fakeyuan Quillon Ray Min');
  });
});
