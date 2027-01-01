// Referees at the foot of a resume. All made up.
import { describe, expect, it } from 'vitest';
import { draftToResume } from '../../../src/import/draft';
import { parseResume } from '../../../src/import/parse';
import { updateFromFile } from '../../../src/import/updateFromFile';
import type { TextLine } from '../../../src/import/extract/types';

const draft = (text: string) => parseResume(text.trim().split('\n').map((l): TextLine => ({ text: l.trim().replace(/\s+/g, ' '), cells: l.trim().split(/\s{3,}/), page: 1, fontSize: 0 })));
const read = (text: string) => draftToResume(draft(text), { id: 'x', title: 'x', now: 1 });
const people = (under: string, heading = 'REFEREES') => {
  const r = read(`Noah Example
noah@example.com
0400 999 888
WORK EXPERIENCE
Sales Assistant, Example Outfitters          Mar 2022 - Present
- Served customers
${heading}
${under}`);
  // Whoever is named there, the applicant's own details stay the applicant's.
  expect([r.contact.email, r.contact.phone, r.basics.givenName, r.work.length]).toEqual(['noah@example.com', '0400999888', 'Noah', 1]);
  return r.referees.map((p) => [p.name, p.title, p.company, p.phone, p.email]);
};

describe('referees in a resume', () => {
  it('reads one on each line', () => {
    expect(people(`Alex Kim, Finance Manager, Bluegum Traders, 0400 111 222, alex.kim@example.com
Ms J Lee, Year Adviser, Example High School, (02) 5550 1234`)).toEqual([
      ['Alex Kim', 'Finance Manager', 'Bluegum Traders', '0400 111 222', 'alex.kim@example.com'],
      ['Ms J Lee', 'Year Adviser', 'Example High School', '(02) 5550 1234', ''],
    ]);
    expect(people('Priya Shah - Store Manager, Example Burgers - 0400 333 444')).toEqual([['Priya Shah', 'Store Manager', 'Example Burgers', '0400 333 444', '']]);
    expect(people('Priya Shah | Store Manager at Example Burgers | priya@example.com', 'References')).toEqual([['Priya Shah', 'Store Manager', 'Example Burgers', '', 'priya@example.com']]);
  });

  it('reads one over several lines, labelled or not', () => {
    expect(people(`Dr Emily Example
Senior Lecturer
Example University
Phone: +61 2 5550 0101
Email: emily@example.edu
Alex Kim
Finance Manager, Bluegum Traders
0400 111 222`)).toEqual([
      ['Dr Emily Example', 'Senior Lecturer', 'Example University', '+61 2 5550 0101', 'emily@example.edu'],
      ['Alex Kim', 'Finance Manager', 'Bluegum Traders', '0400 111 222', ''],
    ]);
    expect(people(`Name: Alex Kim
Position: Finance Manager
Company: Bluegum Traders
Relationship: Former manager
Mobile: 0400 111 222`)).toEqual([['Alex Kim', 'Finance Manager', 'Bluegum Traders', '0400 111 222', '']]);
  });

  it('reads two beside each other', () => {
    expect(people(`Alex Kim          Priya Shah
Finance Manager          Store Manager
Bluegum Traders          Example Burgers
0400 111 222          0400 333 444`)).toEqual([
      ['Alex Kim', 'Finance Manager', 'Bluegum Traders', '0400 111 222', ''],
      ['Priya Shah', 'Store Manager', 'Example Burgers', '0400 333 444', ''],
    ]);
  });

  it('reads 证明人 in Chinese', () => {
    const r = read(`林小满
13800138000
工作经历
2020.01-2023.02  示例商贸有限公司  行政专员
证明人
王建国，示例商贸有限公司，人事经理，13900139000
李老师  示例大学  副教授  li@example.com`);
    expect(r.contact.phone).toBe('13800138000');
    expect(r.referees.map((p) => [p.name, p.title, p.company, p.phone, p.email])).toEqual([
      ['王建国', '人事经理', '示例商贸有限公司', '13900139000', ''],
      ['李老师', '副教授', '示例大学', '', 'li@example.com'],
    ]);
  });

  it('makes nobody up', () => {
    for (const t of ['Available upon request', 'References available on request.', 'Referees will be provided at interview', 'Alex Kim', '可应要求提供']) expect(people(t)).toEqual([]);
    // Someone to call when something happens gives no reference.
    expect(people('Alex Kim, Mother, 0400 111 222', 'EMERGENCY CONTACT')).toEqual([]);
    expect(people('Alex Kim, Father, Example Pty Ltd, 0400 111 222', '家庭成员')).toEqual([]);
  });

  it('leaves out what it cannot place', () => {
    expect(people('Jane Roe\nSchool of Computing, Example University\njane.roe@example.edu')).toEqual([['Jane Roe', '', 'Example University', '', 'jane.roe@example.edu']]);
    expect(people('Sarah Nguyen, Example Coffee, Footscray, my manager from 2021 to 2023, 0400 123 123')).toEqual([['Sarah Nguyen', '', 'Example Coffee', '0400 123 123', '']]);
    // Example Coffee could be the next name, and then the number would be somebody else's.
    expect(people('Sarah Nguyen\n0400 123 123\nExample Coffee\nPeter Marsh\n0400 456 456\nSample Foods')).toEqual([]);
  });

  it('says that every one is to be checked, and keeps those typed by hand', () => {
    const d = draft('Noah Example\nREFEREES\nAlex Kim, Finance Manager, Bluegum Traders, 0400 111 222');
    const theirs = d.fields.filter((f) => f.path.startsWith('referees.'));
    expect(theirs.length).toBe(4);
    expect(theirs.every((f) => f.certainty === 'check')).toBe(true);
    const before = read('Noah Example\nREFEREES\nAlex Kim, Finance Manager, 0400 111 222\nPat Doe, Head Chef, 0400 555 666');
    before.referees[0]!.relationship = 'Manager';
    expect(updateFromFile(before, d).referees.map((p) => [p.name, p.company, p.relationship])).toEqual([['Alex Kim', 'Bluegum Traders', 'Manager'], ['Pat Doe', '', '']]);
  });
});
