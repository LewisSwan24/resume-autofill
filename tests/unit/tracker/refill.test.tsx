import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { setLanguage } from '../../../src/i18n';
import { createSampleProfile, type Resume } from '../../../src/schema';
import type { ResumeVersion } from '../../../src/storage/versions';
import { toRefill } from '../../../src/tracker/refill';
import { ApplicationRecordSchema } from '../../../src/tracker/schema';
import { RefillCard } from '../../../src/ui/RefillCard';

const DAY = 86_400_000;
const NOW = Date.now();
const FILLED = NOW - 3 * DAY;
const sample = createSampleProfile().resumes[0]!;
const resume = (updatedAt: number, over: Partial<Resume> = {}): Resume => ({ ...sample, id: 'main', title: '后端版', updatedAt, ...over });
const kept = (content: Resume, until: number): ResumeVersion => ({ id: 'v', resumeId: content.id, at: content.updatedAt, kept: until, resume: content }) as ResumeVersion;
const record = (over: object = {}, at = FILLED) =>
  ApplicationRecordSchema.parse({ id: 'r', url: 'https://jobs.example.com/a', host: 'jobs.example.com', company: '北辰海洋科技', position: '后端', status: 'filling', statusAt: 1, createdAt: 1, openedAt: 1, updatedAt: 1, history: [{ at, variantId: 'main', variantTitle: '后端版', filled: 9, attention: 0, skipped: 0, undone: false }], ...over });
const words = { language: 'zh', yes: '是', no: '否', present: '至今' } as const;
const phone = (p: string) => ({ contact: { ...sample.contact, phone: p } });
const before = resume(NOW - 40 * DAY, phone('13822223333'));
const after = resume(NOW - DAY, phone('13911114444'));
const versions = [kept(before, NOW - DAY)];
const of = (r: ReturnType<typeof record>, resumes = [after], v = versions) => toRefill([r], resumes, v, words, NOW).map((x) => x.record.id);

beforeEach(() => setLanguage('zh'));
afterEach(cleanup);

it('a form filled before the change and not sent is named', () => expect(of(record())).toEqual(['r']));
it('nothing about one that was sent, filled again since, long ago, or whose content of that day is not known', () => {
  expect(of(record({ status: 'submitted' }))).toEqual([]);
  expect(of(record({ log: [{ status: 'submitted', at: FILLED + 5 }] }))).toEqual([]);
  expect(of(record({}, NOW - 1000))).toEqual([]);
  expect(of(record({}, NOW - 35 * DAY))).toEqual([]);
  expect(of(record(), [after], [])).toEqual([]);
  // Saved again with nothing in it changed.
  expect(of(record(), [resume(NOW - DAY, phone('13822223333'))])).toEqual([]);
});

it('says what changed and leads to the form', async () => {
  const open = vi.fn();
  render(<RefillCard records={[record()]} resumes={[after]} load={async () => versions} onOpen={open} classes={{ box: '', title: '', note: '', list: '', row: '', button: '' }} />);
  expect(await screen.findByText(/填的，之后改了：.*手机/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /打开这张表/ }));
  expect(open).toHaveBeenCalledWith(expect.objectContaining({ id: 'r' }));
});
