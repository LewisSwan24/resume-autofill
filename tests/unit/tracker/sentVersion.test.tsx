import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import mammoth from 'mammoth';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { setLanguage } from '../../../src/i18n';
import { createSampleProfile, type Resume } from '../../../src/schema';
import type { ResumeVersion } from '../../../src/storage/versions';
import { ApplicationRecordSchema } from '../../../src/tracker/schema';
import { fillThatWasSent, versionUsed } from '../../../src/tracker/sentVersion';
import { SentVersion } from '../../../src/ui/SentVersion';

const sample = createSampleProfile().resumes[0]!;
const resume = (updatedAt: number, over: Partial<Resume> = {}): Resume => ({ ...sample, id: 'main', title: '后端版', updatedAt, ...over });
const kept = (content: Resume, until: number, deleted = false): ResumeVersion => ({ id: `v${content.id}${until}`, resumeId: content.id, at: deleted ? until : content.updatedAt, kept: until, ...(deleted ? { deleted } : {}), resume: content });
const fill = (at: number, over: object = {}) => ({ at, variantId: 'main', variantTitle: '后端版', filled: 9, attention: 0, skipped: 0, undone: false, ...over });
const record = (history: object[], log: object[] = []) =>
  ApplicationRecordSchema.parse({ id: 'r', url: 'https://jobs.example.com/a', host: 'jobs.example.com', company: '北辰海洋科技', position: '后端', status: 'submitted', statusAt: 1, createdAt: 1, openedAt: 1, updatedAt: 1, history, log });
const skills = (name: string) => [{ ...sample.skills[0]!, name }] as Resume['skills'];

beforeEach(() => setLanguage('zh'));
afterEach(cleanup);

it('the fill that counts is the last before it was sent, never one that was undone', () => {
  const fills = [fill(500), fill(300), fill(400, { undone: true }), fill(100)];
  expect(fillThatWasSent(record(fills, [{ status: 'submitted', at: 450 }]))?.at).toBe(300);
  expect(fillThatWasSent(record(fills))?.at).toBe(500);
  // Marked as sent before anything was filled here: the only fill there is.
  expect(fillThatWasSent(record([fill(500)], [{ status: 'submitted', at: 50 }]))?.at).toBe(500);
  expect(fillThatWasSent(record([fill(5, { variantId: undefined })]))).toBeNull();
});

it('tells the version of that day, and says so where it was not kept', () => {
  const [first, second, now] = [resume(100, { skills: skills('Java') }), resume(200, { skills: skills('Go') }), resume(900, { skills: skills('Rust') })];
  const used = (at: number, versions: ResumeVersion[], all: Resume[] = [now]) => versionUsed(record([fill(at)]), all, versions);
  const versions = [kept(second, 300), kept(first, 200)];
  expect(used(950, versions)?.state).toBe('same');
  expect(used(150, versions)).toMatchObject({ state: 'changed', then: { skills: [{ name: 'Java' }] }, now: { skills: [{ name: 'Rust' }] } });
  expect(used(299, versions)).toMatchObject({ then: { skills: [{ name: 'Go' }] } });
  // Between 300 and 900 it held something nobody kept: the nearest version is not passed off as the one sent.
  expect(used(500, versions)).toEqual({ state: 'unknown', at: 500, title: '后端版' });
  expect(used(50, versions)?.state).toBe('unknown');
  expect(used(250, [kept(resume(200), 300, true)], [])).toMatchObject({ state: 'deleted' });
  expect(used(250, [], [])?.state).toBe('unknown');
});

it('changed and changed back is the same', () => {
  expect(versionUsed(record([fill(150)]), [resume(900)], [kept(resume(100), 200)])?.state).toBe('same');
});

it('a resume made from another one counts what it takes over from it, as that was on the day', () => {
  const variant = resume(100, { id: 'child', title: '子版', variantOf: 'main', skills: [] });
  const [before, after] = [resume(50, { skills: skills('Java') }), resume(300, { skills: skills('Go') })];
  const sent = record([fill(150, { variantId: 'child', variantTitle: '子版' })]);
  expect(versionUsed(sent, [after, variant], [kept(before, 300)])).toMatchObject({ state: 'changed', then: { skills: [{ name: 'Java' }] }, now: { skills: [{ name: 'Go' }] } });
  expect(versionUsed(sent, [after, variant], [])?.state).toBe('unknown');
});

it('the card names it, lists what has changed, leaves out the ID number, and saves the version of that day', async () => {
  const before = resume(100, { skills: skills('Java'), basics: { ...sample.basics, idNumber: 'MADE-UP-NUMBER' } });
  const now = resume(900, { skills: skills('Go'), basics: { ...sample.basics, idNumber: '' } });
  const save = vi.fn((_: Uint8Array, _name: string) => Promise.resolve(true));
  const say = vi.fn();
  const view = (versions: ResumeVersion[]) =>
    render(<SentVersion record={record([fill(150)])} resumes={[now]} load={async () => versions} read={async () => null} save={save} classes={{ box: '', note: '', list: '', button: '', row: '' }} onSay={say} />);
  view([kept(before, 200)]);
  await screen.findByText(/用的是《后端版》/);
  const text = document.body.textContent!;
  expect(text).toContain('Java');
  expect(text).toContain('Go');
  expect(text).not.toContain('MADE-UP-NUMBER');
  fireEvent.click(screen.getByRole('button', { name: '存下当时那一版（Word）' }));
  await waitFor(() => expect(say).toHaveBeenCalledWith('已存下当时那一版'));
  const [bytes, name] = save.mock.calls[0]!;
  expect(name).toMatch(/^北辰海洋科技-后端版-1970-01-01\.docx$/);
  const { value: words } = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
  expect(words).toContain('Java');
  expect(words).not.toMatch(/\bGo\b/);
  cleanup();
  view([]);
  await screen.findByText(/说不准是哪一版/);
  expect(screen.queryByRole('button')).toBeNull();
});
