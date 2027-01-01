import { describe, expect, it } from 'vitest';
import { isExcluded } from '../../../src/dictionary';
import { levelAsked } from '../../../src/engine/whichOne';

describe('which schooling a polite question asks for', () => {
  it.each([
    ['您本科就读的学校', 'bachelor'],
    ['您的研究生专业', 'master'],
    ['您研究生阶段的专业', 'master'],
    ['您的最高学历毕业院校', 'highest'],
    ['您就读的学校', null],
  ])('%s', (label, level) => expect(levelAsked(label)).toBe(level));
});

it('leaves an address asked for only when it is another one', () => {
  expect(['Postal address (if different)', 'Mailing address, if different from above', '通讯地址（如与现住址不同）'].map((l) => isExcluded('contact.addressFull', l))).toEqual([true, true, true]);
  expect(isExcluded('contact.addressFull', 'Postal address')).toBe(false);
  expect([isExcluded('contact.addressCountry', 'County'), isExcluded('basics.birthPlace', 'County'), isExcluded('contact.addressCountry', 'Country')]).toEqual([true, true, false]);
});
