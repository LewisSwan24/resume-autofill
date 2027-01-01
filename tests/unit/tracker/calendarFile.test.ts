import { expect, it } from 'vitest';
import { calendarToText } from '../../../src/tracker/calendarFile';
import { buildCalendar } from '../../../src/tracker/calendar';
import { readRecord } from '../../../src/tracker/schema';

const file = (lines: string) => `BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\n${lines}\r\nSUMMARY:Interview\r\nBEGIN:VALARM\r\nDURATION:PT5M\r\nEND:VALARM\r\nEND:VEVENT\r\nEND:VCALENDAR`;

it('says until when, from an end or from a length', () => {
  expect(calendarToText(file('DTSTART:20270108T140000\r\nDTEND:20270108T144500'))).toContain('2027-01-08 14:00 - 14:45');
  expect(calendarToText(file('DTSTART:20270108T140000\r\nDURATION:PT1H30M'))).toContain('2027-01-08 14:00 - 15:30');
  expect(calendarToText(file('DTSTART:20270108T140000'))).toMatch(/2027-01-08 14:00$/);
});

it('a second export has the same ids, so an import twice makes no doubles', () => {
  const rec = readRecord({
    id: 'a', url: 'https://one.example/1', host: 'one.example', company: 'Alpha', status: 'interview', statusAt: 1, createdAt: 1, openedAt: 1, updatedAt: 1,
    deadline: { date: '2027-01-20' }, events: [{ id: 'e1', kind: 'interview', date: '2027-01-08', time: '14:30' }],
  })!;
  const ids = (now: number) => [...buildCalendar([rec], { language: 'en', now }).matchAll(/^UID:(.+)$/gm)].map((m) => m[1]);
  expect(ids(1_800_000_000_000)).toEqual(ids(1_800_000_900_000));
  expect(new Set(ids(1_800_000_000_000)).size).toBeGreaterThan(0);
});
