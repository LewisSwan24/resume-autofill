import { expect, it } from 'vitest';
import { createResume, gapsOf } from '../../../src/editor';

it('asks an empty resume for the name before anything else', () => {
  const zh = createResume({ title: 'x', locale: 'zh-CN' });
  expect(gapsOf(zh, {}).slice(0, 3).map((g) => g.key)).toEqual(['basics.familyName', 'basics.givenName', 'contact.phone']);
  const named = { ...zh, basics: { ...zh.basics, familyName: '林', givenName: '小满' } };
  expect(gapsOf(named, {})[0]!.key).toBe('contact.phone');
  expect(gapsOf(createResume({ title: 'x', locale: 'en-AU' }), {})[0]!.key).toBe('basics.givenName');
});
