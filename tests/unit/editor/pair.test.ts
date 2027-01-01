import { describe, expect, it } from 'vitest';
import { carryOver, checkPair, compareResumes, takeOver, type CompareWords } from '../../../src/editor';
import { createSampleProfile, type Resume } from '../../../src/schema';

const words: CompareWords = { language: 'zh', yes: '是', no: '否', present: '至今' };
const pair = (): [Resume, Resume] => {
  const [zh, en] = createSampleProfile().resumes as [Resume, Resume];
  return [
    { ...zh, contact: { ...zh.contact, phoneCountryCode: '+86', phone: '13912345678' } },
    { ...en, contact: { ...en.contact, phoneCountryCode: '+61', phone: '0491570156' } },
  ];
};

it('names a changed week among the differences, since going back takes it away', () => {
  const [zh] = pair();
  const now: Resume = { ...zh, jobIntention: { ...zh.jobIntention, week: ['mon 09:00-17:30'] } };
  const changes = compareResumes(now, zh, words);
  expect(changes).toHaveLength(1);
  expect(takeOver(now, now, zh, changes[0]!).jobIntention.week).toEqual([]);
});

describe('two phone numbers', () => {
  it('are shown with their codes, and never a code alone', () => {
    const [zh, en] = pair();
    const contact = checkPair(zh, en, words).filter((i) => i.kind === 'field' && i.module === 'contact');
    expect(contact.map((i) => i.kind === 'field' && i.field.key)).not.toContain('phoneCountryCode');
    expect(contact.find((i) => i.kind === 'field' && i.field.key === 'phone')).toMatchObject({ mine: '+86 13912345678', theirs: '+61 0491570156' });
  });

  it('take it along from an earlier version or another resume too', () => {
    const [zh, en] = pair();
    for (const key of ['phone', 'phoneCountryCode']) {
      const change = compareResumes(zh, en, words).find((c) => c.kind === 'field' && c.path === `contact.${key}`)!;
      expect(takeOver(zh, zh, en, change).contact, key).toMatchObject({ phoneCountryCode: '+61', phone: '0491570156' });
    }
  });

  it('take their code along', () => {
    const [zh, en] = pair();
    const issue = checkPair(zh, en, words).find((i) => i.kind === 'field' && i.field.key === 'phone')!;
    expect(carryOver(zh, zh, en, issue, 'mine').contact).toMatchObject({ phoneCountryCode: '+61', phone: '0491570156' });
    expect(carryOver(en, en, zh, issue, 'theirs').contact).toMatchObject({ phoneCountryCode: '+86', phone: '13912345678' });
  });
});
