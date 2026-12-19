// Coursework in a resume: a list of courses belongs to a degree, and a project done for a course is a project, not a
// second degree. The schools, companies and projects here are made up.
import { describe, expect, it } from 'vitest';
import type { TextLine } from '../../../src/import/extract/types';
import { draftToResume } from '../../../src/import/draft';
import { parseResume } from '../../../src/import/parse';

const line = (text: string): TextLine => ({ text, cells: [text], page: 1, fontSize: 9 });
const read = (texts: string[]): Record<string, string> =>
  Object.fromEntries(parseResume(texts.map(line)).fields.map((f) => [f.path, f.value]));

describe('projects done for a course', () => {
  it('reads 课程项目 under the education as projects, not as another degree', () => {
    const r = read([
      '教育经历',
      '2022.09 – 2026.06 河谷大学 视觉传达 本科',
      '课程项目',
      '2024.03 – 2024.06 纸船：记录河流的小程序',
      '负责全部交互设计与可用性测试',
      '工作经历',
      '2025.07 – 2025.09 晨光设计 实习设计师',
    ]);
    expect(r['education.0.school']).toBe('河谷大学');
    expect(r['education.1.startDate']).toBeUndefined();
    expect(r['education.1.major']).toBeUndefined();
    expect(r['projects.0.startDate']).toBe('2024-03');
    expect(r['projects.0.name']).toContain('纸船');
    expect(r['work.0.company']).toBe('晨光设计');
  });

  it('reads a "Course Projects" heading as projects', () => {
    const r = read([
      'Education',
      '2022 – 2026 Valley University, Bachelor of Design',
      'Course Projects',
      '2024.03 – 2024.06 River Map',
      'A walking map for visitors, built in a team of four',
    ]);
    expect(r['education.1.startDate']).toBeUndefined();
    expect(r['projects.0.name']).toBe('River Map');
    expect(r['projects.0.startDate']).toBe('2024-03');
  });

  it('numbers the projects of a course before the ones in the projects section', () => {
    const r = read([
      'Education',
      '2022 – 2026 Valley University, Bachelor of Design',
      'Academic Projects',
      '2024.03 – 2024.06 River Map',
      'Projects',
      '2025.08 – 2025.11 Night Bus',
    ]);
    expect(r['projects.0.name']).toBe('River Map');
    expect(r['projects.1.name']).toBe('Night Bus');
  });

  it('reads a dated entry under a coursework heading as a project, when it names no school', () => {
    const r = read([
      'Education',
      '2022 – 2026 Valley University, Bachelor of Design',
      'Coursework',
      '2024.03 – 2024.06 River Map',
      'A walking map for visitors, built in a team of four',
    ]);
    expect(r['education.1.startDate']).toBeUndefined();
    expect(r['projects.0.name']).toBe('River Map');
  });
});

describe('a list of courses', () => {
  it('goes to the degree it is listed under, and is not taken for its major', () => {
    const r = read([
      '教育背景',
      '2023.02 – 2025.11 虚构大学 硕士',
      '课程',
      '设计工作室',
      '2019.09 – 2022.07 样本大学 本科',
    ]);
    expect(r['education.0.courses']).toBe('设计工作室');
    expect(r['education.0.major']).toBeUndefined();
    expect(r['education.1.startDate']).toBe('2019-09');
    expect(r['education.1.school']).toBe('样本大学');
    expect(r['education.1.courses']).toBeUndefined();
  });

  it('goes to the second degree when it is listed under that one', () => {
    const r = read([
      '教育背景',
      '2023.02 – 2025.11 虚构大学 设计学 硕士',
      '2019.09 – 2022.07 样本大学 工业设计 本科',
      '主修课程',
      '人机交互、设计心理学',
    ]);
    expect(r['education.0.courses']).toBeUndefined();
    expect(r['education.1.courses']).toBe('人机交互、设计心理学');
  });

  it('is kept when its heading stands after the work, and goes to the first degree', () => {
    const r = read([
      'Education',
      '2022 – 2026 Valley University, Bachelor of Design',
      'Work Experience',
      '2025.07 – 2025.09 Morning Studio, Design Intern',
      'Relevant Coursework',
      'Interaction Design, Usability Testing, Data Visualisation',
    ]);
    expect(r['education.0.courses']).toBe('Interaction Design, Usability Testing, Data Visualisation');
    expect(r['work.0.company']).toBe('Morning Studio');
    expect(r['work.0.description']).toBeUndefined();
  });

  it('keeps each line of a longer list, without its bullets', () => {
    const r = read([
      'Education',
      '2022 – 2026 Valley University, Bachelor of Design',
      'Relevant Coursework',
      '• Interaction Design',
      '• Usability Testing',
    ]);
    expect(r['education.0.courses']).toBe('Interaction Design\nUsability Testing');
  });

  it('is read from a labelled line inside the degree, which is not its major', () => {
    const r = read(['教育经历', '2022.09 – 2026.06 河谷大学 本科', '主修课程：人机交互、设计心理学']);
    expect(r['education.0.courses']).toBe('人机交互、设计心理学');
    expect(r['education.0.major']).toBeUndefined();
    const en = read(['Education', '2022 – 2026 Valley University, Bachelor of Design', 'Relevant coursework: Interaction Design, Usability Testing']);
    expect(en['education.0.courses']).toBe('Interaction Design, Usability Testing');
    expect(en['education.0.major']).toBe('Design');
  });

  it('has no degree to go to in a resume with no education, and is left out', () => {
    const r = read(['Work Experience', '2025.07 – 2025.09 Morning Studio, Design Intern', 'Relevant Coursework', 'Interaction Design']);
    expect(Object.keys(r).some((k) => k.endsWith('.courses'))).toBe(false);
    expect(r['work.0.company']).toBe('Morning Studio');
  });
});

describe('saved from the draft', () => {
  it('keeps the courses on the degree and the course project among the projects', () => {
    const draft = parseResume(
      ['教育经历', '2022.09 – 2026.06 河谷大学 视觉传达 本科', '主修课程', '人机交互、设计心理学', '课程项目', '2024.03 – 2024.06 纸船：记录河流的小程序'].map(line),
    );
    const resume = draftToResume(draft, { id: 'r1', title: '我的简历', now: 0 });
    expect(resume.education).toHaveLength(1);
    expect(resume.education[0]!.courses).toBe('人机交互、设计心理学');
    expect(resume.projects).toHaveLength(1);
    expect(resume.projects[0]!.startDate).toBe('2024-03');
  });
});
