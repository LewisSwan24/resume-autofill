// Compact resumes: the dates lead a long line, smaller projects are a table of names and descriptions with no dates, and
// the name shares its line with an email. The people and projects here are made up.
import { describe, expect, it } from 'vitest';
import { linesOfPage, type Piece } from '../../../src/import/extract/lines';
import type { TextLine } from '../../../src/import/extract/types';
import { parseResume } from '../../../src/import/parse';

const line = (cells: string | string[], more: Partial<TextLine> = {}): TextLine => {
  const list = Array.isArray(cells) ? cells : [cells];
  return { text: list.join(' '), cells: list, page: 1, fontSize: 9, ...more };
};
const read = (lines: TextLine[]): Record<string, string> =>
  Object.fromEntries(parseResume(lines).fields.map((f) => [f.path, f.value]));

describe('projects in a compact resume', () => {
  it('reads an entry whose line is long, when the dates lead it', () => {
    const r = read([
      line('Projects'),
      line('2025.03 – 2025.06 River Map a walking map that helps visitors find quiet paths along the river'),
      line('Field research and the working prototype'),
      line('2025.08 – Now Night Bus a timetable that shows which night buses still have seats left for tonight'),
    ]);
    expect(r['projects.0.startDate']).toBe('2025-03');
    expect(r['projects.1.startDate']).toBe('2025-08');
    expect(r['projects.1.current']).toBe('true');
  });

  it('still leaves a long sentence with dates in it as part of the story', () => {
    const r = read([
      line('Projects'),
      line('2025.03 – 2025.06 River Map'),
      line('Ran interviews from 2025.03 – 2025.04 with visitors who had never walked along the river before'),
    ]);
    expect(r['projects.1.startDate']).toBeUndefined();
  });

  it('takes the larger words as the name, and starts the description with the rest', () => {
    const r = read([
      line('项目经验'),
      line(['2025.11 – 至今', '纸船 Paper Boat 用一张图记录河流，照片不离开手机'], { lead: '2025.11 – 至今 纸船 Paper Boat' }),
      line('问题定义与测试（个人项目）'),
    ]);
    expect(r['projects.0.name']).toBe('纸船 Paper Boat');
    expect(r['projects.0.role']).toBeUndefined();
    expect(r['projects.0.description']).toBe('用一张图记录河流，照片不离开手机\n问题定义与测试（个人项目）');
  });

  it('reads a table of names and descriptions as projects with no dates', () => {
    const r = read([
      line('项目经验'),
      line('2025.08 – 2025.11 纸船'),
      line('个人负责：全部设计。'),
      line(['晚班车', '个人项目，2025 · 夜间公交余座查询'], { labelled: true }),
      line('两种屏幕都试过'),
      line(['Tide Clock', '个人项目，2025 · 潮汐时钟'], { labelled: true }),
    ]);
    expect(r['projects.0.description']).toBe('个人负责：全部设计。');
    expect(r['projects.1.name']).toBe('晚班车');
    expect(r['projects.1.description']).toContain('夜间公交余座查询');
    expect(r['projects.1.description']).toContain('两种屏幕都试过');
    expect(r['projects.1.startDate']).toBeUndefined();
    expect(r['projects.2.name']).toBe('Tide Clock');
  });

  it('reads dates on the right of a name as its dates, and not as words about it', () => {
    const r = read([line('项目经验'), line(['纸船', '2025.08 - 2025.11'], { labelled: true }), line('用一张图记录河流。')]);
    expect(r['projects.0.name']).toBe('纸船');
    expect(r['projects.0.endDate']).toBe('2025-11');
    expect(r['projects.0.description']).toBe('用一张图记录河流。');
  });

  it('does not take what is said about a project for another project', () => {
    const r = read([
      line('项目经验'),
      line('2025.08 – 2025.11 纸船'),
      line(['技术栈', 'React、Node.js、PostgreSQL'], { labelled: true }),
      line(['Role:', 'Designer on a team of four'], { labelled: true }),
    ]);
    expect(r['projects.1.name']).toBeUndefined();
    expect(r['projects.0.description']).toContain('React');
  });

  it('ends the projects where the coursework starts, and leaves out a page number', () => {
    const r = read([
      line('项目经验'),
      line('2025.08 – 2025.11 纸船'),
      line('个人负责：全部设计。'),
      line(['林知远 · 设计师', '第 2 页 / 共 2 页']),
      line('课程'),
      line('设计工作室'),
    ]);
    expect(r['projects.0.description']).toBe('个人负责：全部设计。');
  });

  it('keeps the school after a list of its courses', () => {
    const r = read([
      line('教育背景'),
      line('2023.02 – 2025.11 虚构大学 硕士'),
      line('课程'),
      line('设计工作室'),
      line('2019.09 – 2022.07 样本大学 本科'),
    ]);
    expect(r['education.1.startDate']).toBe('2019-09');
  });

  it('puts a sentence wrapped over lines back together, and keeps separate points apart', () => {
    const r = read([
      line('项目经验'),
      line('2025.08 – 2025.11 纸船'),
      line('测试：两轮测试我都在现场提问并做记录，第一轮里大家都找不到返回的入口，于是'),
      line('我们回到纸面把导航重画了一遍。'),
      line('个人负责：全部设计。'),
    ]);
    expect(r['projects.0.description']).toBe('测试：两轮测试我都在现场提问并做记录，第一轮里大家都找不到返回的入口，于是我们回到纸面把导航重画了一遍。\n个人负责：全部设计。');
  });
});

describe('the rest of a compact resume', () => {
  it('finds the name beside an email, in the larger text', () => {
    const r = read([line(['林知远', 'zhiyuan.lin@example.com'], { fontSize: 26 }), line('Zhiyuan Lin', { fontSize: 14 }), line('教育背景')]);
    expect(r['basics.familyName']).toBe('林');
    expect(r['basics.givenName']).toBe('知远');
  });

  it('reads BSc as a degree, and keeps the country out of the school', () => {
    const r = read([
      line('Education'),
      line('2019.09 – 2022.07 BSc Computer Science (Hons)'),
      line('Example University · United Kingdom · Upper Second Class'),
    ]);
    expect(r['education.0.degree']).toBe('bachelor');
    expect(r['education.0.major']).toBe('Computer Science (Hons)');
    expect(r['education.0.school']).toBe('Example University');
  });

  it('leaves the name of a group of skills out of its first skill', () => {
    const r = read([line('专业技能'), line(['研究', '访谈提纲、现场观察、评估方案'], { labelled: true })]);
    expect(r['skills.0.name']).toBe('访谈提纲');
  });
});

describe('a table of labels in a PDF', () => {
  const row = (text: string, x: number, y: number, width: number, font: string): Piece => ({ text, x, y, width, fontSize: 8.5, font });

  it('reads each label with its own description, a wrapped label too, and not as two columns', () => {
    const pieces = [
      row('Tide Clock', 34, 306, 41, 'bold'), row('Solo, 2025 · a clock for the tide that also', 113, 306, 434, 'plain'),
      row('shows the moon', 113, 293.2, 317, 'plain'),
      row('Night Bus Seat', 34, 279.6, 64, 'bold'), row('Solo, 2025 · seats left on the last bus and', 113, 279.6, 416, 'plain'),
      row('Finder', 34, 266.9, 26, 'bold'), row('the one before it', 113, 266.9, 344, 'plain'),
      row('Paper Boat', 34, 252.6, 62, 'bold'), row('Solo, 2025 · a map drawn by its walkers', 113, 252.6, 440, 'plain'),
      row('Lantern', 34, 238.4, 29, 'bold'), row('Solo, 2025 · a lamp', 113, 238.4, 444, 'plain'),
    ];
    const lines = linesOfPage(pieces, 1, 596);
    expect(lines.map((l) => l.cells[0])).toEqual(['Tide Clock', 'shows the moon', 'Night Bus Seat Finder', 'the one before it', 'Paper Boat', 'Lantern']);
    expect(lines.filter((l) => l.labelled)).toHaveLength(4);
  });

  it('keeps two labels apart when the first had finished what it says', () => {
    const pieces = [
      row('Research', 34, 306, 39, 'bold'), row('interviews · observation · notes from the field and', 113, 306, 440, 'plain'),
      row('a plan', 113, 293.2, 40, 'plain'),
      row('Standards', 34, 279.6, 42, 'bold'), row('design rules · contrast', 113, 279.6, 200, 'plain'),
      row('Prototyping', 34, 266.9, 48, 'bold'), row('paper · code', 113, 266.9, 120, 'plain'),
      row('Languages', 34, 254.1, 42, 'bold'), row('English · Dutch', 113, 254.1, 120, 'plain'),
    ];
    expect(linesOfPage(pieces, 1, 596).map((l) => l.cells[0])).toEqual(['Research', 'a plan', 'Standards', 'Prototyping', 'Languages']);
  });

  it('reads a page with its dates and names down the left a row at a time, headings and all', () => {
    const big = (text: string, x: number, y: number): Piece => ({ text, x, y, width: 60, fontSize: 11, font: 'bold' });
    const pieces = [
      big('Projects', 34, 320),
      row('2025.03 – Now', 34, 300, 60, 'bold'), row('River Map', 113, 300, 60, 'bold'),
      row('Field research and the working prototype, with', 113, 287, 440, 'plain'), row('two rounds of tests', 113, 274, 200, 'plain'),
      big('Other projects', 34, 250),
      row('Tide Clock', 34, 230, 41, 'bold'), row('Solo, 2025 · a clock for the tide', 113, 230, 300, 'plain'), row('and the moon', 113, 217, 100, 'plain'),
      row('Lantern', 34, 200, 29, 'bold'), row('Solo, 2025 · a lamp', 113, 200, 200, 'plain'),
    ];
    const r = read(linesOfPage(pieces, 1, 596));
    expect([r['projects.0.name'], r['projects.1.name'], r['projects.2.name']]).toEqual(['River Map', 'Tide Clock', 'Lantern']);
    expect(r['projects.0.description']).not.toContain('Other');
  });

  it('says which words are set larger than the rest of their line', () => {
    const pieces: Piece[] = [
      { text: '2025.03 – 2025.06', x: 34, y: 300, width: 70, fontSize: 9.7 },
      { text: 'River Map', x: 113, y: 300, width: 50, fontSize: 9.7 },
      { text: 'a walking map', x: 166, y: 300, width: 80, fontSize: 8.5 },
    ];
    expect(linesOfPage(pieces, 1, 596)[0]!.lead).toBe('2025.03 – 2025.06 River Map');
  });
});

describe('each thing in its own box', () => {
  it('parts the role, the link and the rest of the line under a name', () => {
    const r = read([
      line('项目经验'),
      line('2025.08 – 2025.11 纸船'),
      line('用户研究与前端（五人团队）·在线演示版 · boat.example.com'),
      line('测试：三轮，每轮 5 人，用了 Node.js 和 Socket.io'),
    ]);
    expect(r['projects.0.role']).toBe('用户研究与前端（五人团队）');
    expect(r['projects.0.link']).toBe('https://boat.example.com');
    expect(r['projects.0.description']).toBe('在线演示版\n测试：三轮，每轮 5 人，用了 Node.js 和 Socket.io');
  });

  it('puts languages with the languages, and only says how good when the resume does', () => {
    const r = read([line('专业技能'), line(['研究', '访谈提纲、现场观察'], { labelled: true }), line(['语言', '中文（母语）、英语（硕士以英语授课）'], { labelled: true })]);
    expect(r['languages.0.language']).toBe('中文');
    expect(r['languages.0.proficiency']).toBe('native');
    expect(r['languages.1.language']).toBe('英语');
    expect(r['languages.1.proficiency']).toBeUndefined();
    expect(r['skills.2.name']).toBeUndefined();
  });

  it('reads the opening paragraph, the site, the town and the Chinese number from the top', () => {
    const r = read([
      line(['林知远', 'lin@example.com · zhiyuan.example.com'], { fontSize: 26 }),
      line('+61 412 345 678 · +86 138 0013 8000'),
      line(['设计师', '现居墨尔本 · 2027 届']),
      line('虚构大学硕士毕业，本科读的是计算机。在校期间跟团队做过两个比较大的项目，其中一个在河边展出，另一个用在'),
      line('夜间公交上。'),
      line('教育背景'),
      line('2023.02 – 2025.11 虚构大学 硕士'),
    ]);
    expect(r['selfIntroduction']).toMatch(/^虚构大学硕士毕业，.*另一个用在夜间公交上。$/);
    expect(r['contact.website']).toBe('https://zhiyuan.example.com');
    expect(r['contact.address.city']).toBe('墨尔本');
    expect([r['contact.phoneCountryCode'], r['contact.phone']]).toEqual(['+86', '13800138000']);
  });

  it('leaves the marks of a file that writes them the plain way', () => {
    const r = read([line('项目经验'), line('2025.08 – 2025.11 纸船'), line('测试: 三轮, 每轮 5 人')]);
    expect(r['projects.0.description']).toBe('测试: 三轮, 每轮 5 人');
  });
});

describe('lines that look like something else', () => {
  it('reads a school whose line goes on to say where it is and how it went', () => {
    const r = read([
      line('Education'),
      line('2023.02 – 2025.11 Master of Design'),
      line('The University of Examplia · Riverton, Australia'),
      line('2018.09 – 2022.07 BSc Computer Science (Hons)'),
      line('Sample Bay University · United Kingdom · Second Class Honours, Upper Division (2:1)'),
    ]);
    expect(r['education.0.country']).toBe('Australia');
    expect(r['education.1.school']).toBe('Sample Bay University');
    expect(r['education.1.country']).toBe('United Kingdom');
    expect(r['education.1.honors']).toBe('Second Class Honours, Upper Division (2:1)');
  });

  it('does not make a project of a row of early prototypes, nor give them to the project above', () => {
    const r = read([
      line('其他项目'),
      line(['纸船', '个人项目，2025 · 用一张图记录河流'], { labelled: true }),
      line(['原型阶段', '风车：10 张线框。灯塔：低保真原型 22 屏'], { labelled: true }),
      line(['潮汐钟', '个人项目，2025 · 看潮水的钟'], { labelled: true }),
    ]);
    expect([r['projects.0.name'], r['projects.1.name'], r['projects.2.name']]).toEqual(['纸船', '潮汐钟', undefined]);
    expect(r['projects.0.description']).not.toContain('风车');
  });
});
