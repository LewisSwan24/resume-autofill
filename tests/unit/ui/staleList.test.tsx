// The resume's dates in one place, and the way from a company to its people.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { setLanguage } from '../../../src/i18n';
import { ResumeSchema } from '../../../src/schema';
import { ApplicationRecordSchema } from '../../../src/tracker/schema';
import { PeopleBook } from '../../../src/ui/PeopleBook';
import { StaleList } from '../../../src/ui/StaleList';

afterEach(cleanup);
const TODAY = '2026-12-25';
const resume = (over: Record<string, unknown>) => ResumeSchema.parse({ id: 'r', title: 'r', locale: 'en-AU', ...over });

describe('the resume’s dates', () => {
  it('shows one that is over once, a later one below, and both days in one calendar file', () => {
    setLanguage('en');
    const jump = vi.fn();
    const save = vi.fn();
    const r = resume({
      workRights: { visaType: 'Student visa', visaExpiry: '2027-01-20' },
      certificates: [{ id: 'c', name: 'First aid', expiryDate: '2028-06-01' }],
    });
    render(<StaleList resume={r} today={TODAY} classes={{ button: 'b' }} onJump={jump} onSave={save} />);
    fireEvent.click(screen.getByRole('button', { name: 'The visa runs out on 2027-01-20' }));
    expect(jump).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Visa runs out/)).toBeNull();
    expect(screen.getByText(/First aid runs out: 2028-06-01/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save as a calendar file' }));
    const [name, text] = save.mock.calls[0] as [string, string];
    expect(name).toBe('papers-2026-12-25.ics');
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(2);
  });

  it('is not there with no date to look at', () => {
    const { container } = render(<StaleList resume={resume({})} today={TODAY} classes={{ button: 'b' }} onJump={() => undefined} />);
    expect(container.innerHTML).toBe('');
  });
});

describe('the people of one company', () => {
  it('opens the list at them', () => {
    setLanguage('en');
    const rec = (id: string, company: string, name: string) =>
      ApplicationRecordSchema.parse({
        id, url: `https://jobs.example.com/${id}`, host: 'jobs.example.com', company, position: 'Analyst', status: 'submitted',
        statusAt: 1, createdAt: 1, openedAt: 1, updatedAt: 1, people: { contacts: [{ id: `p${id}`, name, role: '', email: `${id}@example.com`, phone: '', }], login: '', updatedAt: 1 },
      });
    const shown = vi.fn();
    render(<PeopleBook records={[rec('a', 'Acme', 'Ana Reyes'), rec('b', 'Bolt', 'Ben Cole')]} today={TODAY} classes={{ input: 'i', button: 'b' }} onOpen={() => undefined} company="Acme" onShown={shown} />);
    expect(shown).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Ana Reyes').closest('details')!.open).toBe(true);
    expect(screen.queryByText('Ben Cole')).toBeNull();
  });
});
