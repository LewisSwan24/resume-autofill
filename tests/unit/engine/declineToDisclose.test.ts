import { describe, expect, it } from 'vitest';
import type { FillIntent } from '../../../src/drivers/types';
import type { Control, OptionInfo } from '../../../src/engine/types';
import { toIntent } from '../../../src/engine/values';
import { getFieldKeyDef } from '../../../src/schema/fieldKeys';

// Option lists as a Greenhouse board's diversity questions give them: every one ends in "Decline to disclose".
const QUESTIONS: Record<string, string[]> = {
  'diversity.genderIdentity': ['Man', 'Woman', 'Non-Binary, Non-Conforming', 'Self-Describe', 'Decline to disclose'],
  'diversity.disability': [
    'I have a disability that affects me mentally', 'I have a disability that affects me physically',
    'I do not identify as someone with a disability', 'Self-describe', 'Decline to disclose',
  ],
  'diversity.veteran': ['I am not a Veteran', 'I identify as a Veteran', 'Self-describe', 'Decline to disclose'],
};

const control = (multiple: boolean): Control => ({
  id: 'c1', el: document.createElement('input'), kind: 'select', lib: 'native', multiple,
});

function picked(i: FillIntent | null, options: OptionInfo[]): string {
  const m = i?.kind === 'choice' ? i.match(options) : i?.kind === 'multi' ? i.items[0]?.match(options) : undefined;
  if (!m) throw new Error(`no choice: ${JSON.stringify(i)}`);
  return m.status === 'matched' ? options[m.index]!.label : m.status;
}

describe('a diversity question answered by declining', () => {
  for (const [key, labels] of Object.entries(QUESTIONS)) {
    for (const multiple of [false, true]) {
      it(`${key} (${multiple ? 'several may be picked' : 'one pick'}) takes "Decline to disclose"`, () => {
        const options = labels.map((label) => ({ label }));
        const i = toIntent(getFieldKeyDef(key)!, 'prefer_not_to_say', control(multiple), 'en-AU', {});
        expect(picked(i, options)).toBe('Decline to disclose');
      });
    }
  }
});

describe('a gender the applicant keeps back', () => {
  const answer = (...labels: string[]) =>
    picked(toIntent(getFieldKeyDef('basics.gender')!, 'male', control(false), 'zh-CN', { genderAnswer: 'prefer_not_to_say' }), labels.map((label) => ({ label })));

  it.each(['不愿透露', '不愿透露性别', '不便透露性别', 'Prefer not to disclose my gender', 'Prefer not to say (gender)', '其他（不愿透露请选此项）'])(
    'is declined where the list says %s',
    (decline) => expect(answer('男', '女', decline)).toBe(decline),
  );

  // Another way of declining than the ones known here must not end in the answer being given away.
  it.each(['暂不方便告知', '我不想公开性别', "I'd rather keep this private", 'I would rather not disclose this here', '拒绝提供该信息', '不願公開性別', '不回答', '不作答', "I don't want to answer this one", 'I don’t want to answer', 'No answer', '其他（如有不便可選此項）'])(
    'is left to the applicant, not given, where the list says %s',
    (decline) => expect(answer('男', '女', decline)).toBe('ambiguous'),
  );

  it('is given only where the list has no way to decline', () => {
    expect(answer('男', '女')).toBe('男');
    expect(answer('男', '女', '其他')).toBe('男');
  });
});

it('a way of declining that gives the answer away first is not taken', () => {
  const answer = (...labels: string[]) =>
    picked(toIntent(getFieldKeyDef('diversity.disability')!, 'prefer_not_to_say', control(false), 'zh-CN', {}), labels.map((label) => ({ label })));
  for (const label of ['是，但不愿透露', '有，不便透露', 'Yes, prefer not to say more', 'Yes, but I prefer not to say']) expect(answer(label), label).toBe('none');
  expect(answer('是，但不愿透露', '不愿透露')).toBe('不愿透露');
});
