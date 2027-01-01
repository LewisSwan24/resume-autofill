// Parts of an application's page: why it ended, several questions pasted at once, a spoken introduction.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { setLanguage } from '../../../src/i18n';
import { createSampleProfile } from '../../../src/schema';
import { ApplicationRecordSchema, type ApplicationRecord, type Asked } from '../../../src/tracker/schema';
import { AskedPaste } from '../../../src/ui/AskedPaste';
import { EndingFields } from '../../../src/ui/EndingFields';
import { SpokenIntro } from '../../../src/ui/SpokenIntro';

afterEach(cleanup);
const classes = { button: '', input: '' };
const record = ApplicationRecordSchema.parse({
  id: 'r', url: 'https://jobs.example/1', host: 'jobs.example', title: '', company: '示例', companyGuessed: false, position: '', status: 'closed', outcome: 'rejected',
  remind: false, notes: '', createdAt: 1, statusAt: 1, openedAt: 1, updatedAt: 1, history: [], ending: { stage: 'interview', reasons: ['skills'], lesson: '', updatedAt: 1 },
});

describe('why an application ended', () => {
  it('keeps the reasons ticked before, takes a new one and what to do differently', () => {
    setLanguage('zh');
    let kept: ApplicationRecord['ending'];
    const Page = () => {
      const [rec, setRec] = useState(record);
      return <EndingFields record={rec} classes={{}} onChange={(ending) => { kept = ending; setRec({ ...rec, ending }); }} />;
    };
    render(<Page />);
    fireEvent.click(screen.getByLabelText('面试没答好'));
    fireEvent.change(screen.getByLabelText('下次怎么做'), { target: { value: '多练 SQL' } });
    fireEvent.blur(screen.getByLabelText('下次怎么做'));
    expect(kept).toMatchObject({ stage: 'interview', reasons: ['skills', 'interview'], lesson: '多练 SQL' });
    fireEvent.click(screen.getByLabelText('技能不匹配'));
    expect(kept?.reasons).toEqual(['interview']);
  });
});

it('adds the questions pasted that are not on the list yet', () => {
  setLanguage('zh');
  let kept: Asked[] = [];
  const value: Asked[] = [{ question: 'HTTP状态码', note: '答了' }];
  render(<AskedPaste value={value} onChange={(next) => (kept = next)} classes={classes} />);
  fireEvent.change(screen.getByLabelText('粘贴或随手记，一行一个'), { target: { value: '1.TCP和UDP的区别 2.HTTP状态码 3.进程和线程' } });
  fireEvent.click(screen.getByText('加进去（2）'));
  expect(kept.map((a) => a.question)).toEqual(['HTTP状态码', 'TCP和UDP的区别', '进程和线程']);
});

it('puts the ticked sentences of a spoken introduction in the answer, and no others', () => {
  setLanguage('en');
  let said = '';
  const resume = createSampleProfile().resumes.find((r) => r.locale === 'en-AU')!;
  render(<SpokenIntro resume={resume} jobText="" today="2026-12-28" text="" classes={classes} onText={(text) => (said = text)} />);
  const boxes = screen.getAllByRole('checkbox') as HTMLInputElement[];
  const last = boxes[boxes.length - 1]!.closest('label')!.textContent!;
  fireEvent.click(boxes[boxes.length - 1]!);
  fireEvent.click(screen.getByText('Put it in the answer'));
  expect(said).toMatch(/^Hi, I'm Leo\./);
  expect(said).not.toContain(last);
});
