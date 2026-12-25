// The day of a graduation, which a resume may hold and need not: typed in either editor, kept by a newer file that
// says only the month, given to a form that asks for it, and left off a printed resume.
import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FieldInput } from '../../../entrypoints/options/fields';
import { FieldEditor } from '../../../mobile/app/src/fields';
import { MODULES, withDay, withMonth } from '../../../src/editor';
import { setLanguage } from '../../../src/i18n';
import { updateFromFile } from '../../../src/import/updateFromFile';
import { ResumeSchema, type Resume } from '../../../src/schema';
import { formatPeriod } from '../../../src/templates/renderHtml';

const education = MODULES.find((m) => m.module === 'education')!;
const endDate = education.fields.find((f) => f.key === 'endDate')!;
const resumeWith = (end: string | null, current = false): Resume =>
  ResumeSchema.parse({ id: 'r1', title: 'R', locale: 'en-AU', education: [{ school: 'Example University', startDate: '2024-02', endDate: end, current }] });

beforeEach(() => setLanguage('en'));
afterEach(cleanup);

describe('a month with a day that may be left out', () => {
  it('keeps the day when the month changes, unless that month has no such day', () => {
    expect(withMonth('2026-12-09', '2026-11')).toBe('2026-11-09');
    expect(withMonth('2026-12-31', '2026-11')).toBe('2026-11');
    expect(withMonth('2024-01-29', '2024-02')).toBe('2024-02-29');
    expect(withMonth('2026-12', '2026-11')).toBe('2026-11');
    expect(withMonth('2026-12-09', '')).toBe('');
  });

  it('takes a day and gives it up again', () => {
    expect(withDay('2026-12', '09')).toBe('2026-12-09');
    expect(withDay('2026-12-09', '')).toBe('2026-12');
    expect(withDay('', '09')).toBe('');
  });
});

describe('the extension’s editor', () => {
  let shown = '';
  function Host({ start, meta = endDate }: { start: string; meta?: typeof endDate }) {
    const [value, setValue] = useState(start);
    shown = value;
    return <FieldInput meta={meta} value={value} onChange={(v) => setValue(String(v))} ariaLabel="End date" />;
  }
  const day = () => screen.getByLabelText('Day (optional)') as HTMLSelectElement;

  it('offers a day beside the month, and works without one', () => {
    render(<Host start="2026-11" />);
    expect(day().value).toBe('');
    expect(Array.from(day().options).at(-1)!.value).toBe('30');
    fireEvent.change(day(), { target: { value: '09' } });
    expect(shown).toBe('2026-11-09');
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2026-12' } });
    expect(shown).toBe('2026-12-09');
    fireEvent.change(day(), { target: { value: '' } });
    expect(shown).toBe('2026-12');
  });

  it('asks for the month first', () => {
    render(<Host start="" />);
    expect(day().disabled).toBe(true);
  });

  it('asks for no day where a job ended', () => {
    render(<Host start="2026-11" meta={MODULES.find((m) => m.module === 'work')!.fields.find((f) => f.key === 'endDate')!} />);
    expect(screen.queryByLabelText('Day (optional)')).toBeNull();
  });
});

describe('the phone app’s editor', () => {
  let now: Resume;
  function Host({ start }: { start: Resume }) {
    const [resume, setResume] = useState(start);
    now = resume;
    return <FieldEditor meta={education} field={endDate} base="education.0" resume={resume} issues={new Map()} edit={(change: (r: Resume) => Resume) => setResume(change)} />;
  }
  const day = () => screen.getByLabelText('Day (optional)') as HTMLSelectElement;

  it('takes the day, and drops it with the date when the schooling is still going', () => {
    render(<Host start={resumeWith('2026-12')} />);
    fireEvent.change(day(), { target: { value: '09' } });
    expect(now.education[0]).toMatchObject({ endDate: '2026-12-09', current: false });
    fireEvent.click(screen.getByLabelText('Present'));
    expect(now.education[0]).toMatchObject({ endDate: null, current: true });
    expect(day().disabled).toBe(true);
  });
});

describe('a day the resume holds, elsewhere', () => {
  const from = (end: string) =>
    updateFromFile(resumeWith('2026-12-09'), {
      locale: 'en-AU',
      fields: Object.entries({ school: 'Example University', startDate: '2024-02', endDate: end }).map(([k, value]) => ({ path: `education.0.${k}`, value, certainty: 'check' as const, line: 0 })),
    }).education[0]!.endDate;

  it('stays when a newer file names the same month, and goes when it names another', () => {
    expect(from('2026-12')).toBe('2026-12-09');
    expect(from('2026-11')).toBe('2026-11');
  });

  it('is left off a printed span that starts with a month', () => {
    expect(formatPeriod('2024-02', '2026-12-09', false, 'Present')).toBe('2024-02 – 2026-12');
    expect(formatPeriod('2024-02-19', '2026-12-09', false, 'Present')).toBe('2024-02-19 – 2026-12-09');
    expect(formatPeriod('', '2026-12-09', false, 'Present')).toBe('2026-12-09');
  });
});
