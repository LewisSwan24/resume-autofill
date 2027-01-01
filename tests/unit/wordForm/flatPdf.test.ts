// A PDF made to be printed: which boxes its ruled lines make, and where on the page each answer is drawn.
import { describe, expect, it } from 'vitest';
import { answersFor } from '../../../src/wordForm';
import { stampsFor } from '../../../src/wordForm/flatDraw';
import { drawnFor, readFlatPdf, wide, type FlatDoc, type FlatForm } from '../../../src/wordForm/flatPdf';
import { createSampleProfile } from '../../../src/schema/samples';

const { resumes } = createSampleProfile();
const now = new Date('2026-12-29T00:00:00');

/** One page as pdf.js tells it: words, and lines drawn one by one. */
class Page {
  items: { str: string; transform: number[]; width: number; height: number }[] = [];
  fn: number[] = [];
  args: unknown[] = [];
  view = [0, 0, 595, 842];
  constructor(readonly rotate = 0) {}
  word(str: string, x: number, y: number, size = 10, how: [number, unknown[]] = [59, ['#000000']]): this {
    this.fn.push(10, 31, 37, how[0], 42, 44, 11);
    this.args.push(null, null, ['f', size], how[1], [[1, 0, 0, 1, x, y]], [[...str].map((ch) => ({ width: wide(ch) * 1000 }))], null);
    this.items.push({ str, transform: [size, 0, 0, size, x, y], width: wide(str) * size, height: size });
    return this;
  }
  /** A rectangle painted in one colour. */
  bar(x1: number, y1: number, x2: number, y2: number, color: string): this {
    this.fn.push(10, 59, 91, 11);
    this.args.push(null, [color], [22, [new Float32Array([0, x1, y1, 1, x2, y1, 1, x2, y2, 1, x1, y2, 4])], []], null);
    return this;
  }
  line(x1: number, y1: number, x2: number, y2: number, color = '#000000'): this {
    this.fn.push(58, 91);
    this.args.push([color], [20, [new Float32Array([0, x1, y1, 1, x2, y2])], [0, 0, 0, 0]]);
    return this;
  }
  /** Rows of cells over the whole width, from `top` down. A cell of null belongs to the one before it, '^' to the one over it. */
  table(top: number, rows: (string | null)[][], tall = 24): this {
    const cols = rows[0]!.length;
    const at = (c: number): number => 50 + (490 * c) / cols;
    rows.forEach((row, r) => {
      const y = top - r * tall;
      row.forEach((text, c) => {
        if (text !== '^') this.line(at(c), y, at(c + 1), y);
        if (text !== null) this.line(at(c), y, at(c), y - tall);
        if (text && text !== '^') text.split('\n').forEach((t, i) => this.word(t, at(c) + 5, y - 15 - i * 12));
      });
      this.line(at(cols), y, at(cols), y - tall);
    });
    return this.line(50, top - rows.length * tall, 540, top - rows.length * tall);
  }
  getViewport = () => ({ width: 595 });
  getTextContent = async () => ({ items: this.items });
  getOperatorList = async () => ({ fnArray: this.fn, argsArray: this.args });
}
const docOf = (...pages: Page[]): FlatDoc => ({ numPages: pages.length, getPage: async (n) => pages[n - 1]! as unknown as Awaited<ReturnType<FlatDoc['getPage']>> });
const read = async (...pages: Page[]): Promise<FlatForm> => (await readFlatPdf(docOf(...pages)))!;
const answers = (f: FlatForm, locale: 'zh' | 'en' = 'zh') => answersFor(f.form, resumes.find((r) => r.id === `sample-${locale}`)!, { now });
const filled = (f: FlatForm, locale: 'zh' | 'en' = 'zh') => Object.fromEntries(answers(f, locale).filter((a) => a.value).map((a) => [a.label, a.value]));

describe('what a printed page asks', () => {
  it('is what its empty cells are for', async () => {
    const f = await read(new Page().word('应聘登记表', 250, 800, 16).table(780, [['姓名', '', '性别', ''], ['手机', '', '邮箱', ''], ['紧急联系人', '', '联系电话', '']]));
    expect(filled(f)).toEqual({ 姓名: '林知远', 性别: '男', 手机: '13800138000', 邮箱: 'zhiyuan.lin@example.com', 紧急联系人: '王丽', 联系电话: '13700137000' });
    const phone = f.form.boxes.find((b) => b.label === '手机')!;
    // The second cell of the second row.
    expect(f.marks.get(phone.id)).toMatchObject({ kind: 'text', at: { page: 1, x: 175.5, end: 292, low: 733, top: 755 } });
  });

  it('is asked along a line, whether typed or drawn', async () => {
    const f = await read(new Page().word('Application form', 50, 800, 16).word('Full name: ____________________', 50, 760).word('Email:', 50, 730).line(90, 728, 300, 728).word('Phone:', 320, 730).line(360, 728, 540, 728));
    expect(filled(f, 'en')).toEqual({ 'Full name': 'Zhiyuan Lin', Email: 'zhiyuan.lin@example.com', Phone: '0412345678' });
    const email = f.marks.get(f.form.boxes.find((b) => b.label === 'Email')!.id)!;
    expect(email.kind === 'text' && [Math.round(email.at.x), Math.round(email.at.end), email.at.base]).toEqual([91, 300, 730]);
  });

  it('goes on over a label in two lines and a table over two pages', async () => {
    const f = await read(
      new Page().word('应聘登记表', 250, 800, 16).table(780, [['姓名', '', '紧急联系人及联系电\n话', ''], ['教育经历', '起止时间', '学校', '专业'], ['^', '', '', '']], 30).word('第 1 页', 280, 30),
      new Page().table(800, [['', '', '', ''], ['^', '', '', '']], 30),
    );
    const a = answers(f);
    expect(a.map((x) => x.label)).not.toContain('教育经历');
    expect(a.map((x) => x.label)).toContain('紧急联系人及联系电话');
    expect(a.filter((x) => x.label === '学校').map((x) => x.value)).toEqual(['浙江大学', '澳大利亚国立大学', '']);
    expect(f.marks.get(a.filter((x) => x.label === '学校')[1]!.id)).toMatchObject({ at: { page: 2 } });
  });

  it('is nothing in a scan, on a page lying on its side, or between lines nobody sees', async () => {
    expect(await readFlatPdf(docOf(new Page().line(50, 700, 500, 700)))).toBeNull();
    expect(await readFlatPdf(docOf(new Page(90).word('姓名', 50, 700)))).toBeNull();
    const pale = new Page().word('身份证号', 60, 705).word('请仔细阅读', 60, 760);
    for (const y of [720, 690]) pale.line(50, y, 300, y, '#ffffff');
    for (const x of [50, 150, 300]) pale.line(x, 690, x, 720, '#ffffff');
    expect((await read(pale)).form.boxes).toEqual([]);
  });

  it('leaves alone a cell with words in it, and says where there is no room', async () => {
    const f = await read(new Page().word('应聘登记表', 250, 800, 16).table(780, [['姓名', '', '手机', '（请填写常用手机号码）'], ['应聘岗位', '产品经理', '邮箱', '']]).table(600, [['国籍', '', '微信', '', '现居住地邮编：']]));
    expect(Object.keys(filled(f))).toEqual(['姓名', '邮箱', '国籍', '微信']);
    expect(f.form.boxes.map((b) => b.label)).not.toContain('应聘岗位');
    expect(f.noRoom).toEqual(['现居住地邮编']);
  });
});

describe('a file that is up to something', () => {
  it('gets no box from words nobody can see, or from what stands outside the page', async () => {
    const f = new Page().word('应聘登记表', 250, 800, 16).table(780, [['姓名', '', '手机', '']]);
    f.word('民族：', 60, 700, 10, [59, ['#ffffff']]).word('籍贯：', 60, 670, 10, [38, [3]]);
    // Clear as glass, and cut off by a clip that leaves nothing of it.
    f.word('爱好：', 60, 455, 10, [9, [[['ca', 0]]]]);
    f.fn.push(10, 29, 91);
    f.args.push(null, null, [28, [new Float32Array([0, 400, 400, 1, 410, 400, 1, 410, 410, 1, 400, 410, 4])], []]);
    f.word('特长：', 60, 425);
    f.fn.push(11);
    f.args.push(null);
    // White on a dark bar that was painted white again, grey on the same grey, and words with a bar over them.
    f.bar(50, 540, 300, 560, '#003366').bar(50, 540, 300, 560, '#ffffff').word('职称：', 60, 545, 10, [59, ['#ffffff']]);
    f.bar(50, 510, 300, 530, '#888888').word('学历：', 60, 515, 10, [59, ['#8a8a8a']]).word('专业：', 60, 485).bar(50, 480, 300, 500, '#ffffff');
    f.word('政治面貌：', 60, 640, 3).word('婚姻状况：', 60, -40).word('邮箱：', 700, 610).word('国籍：', 60, 580);
    expect((await read(f)).form.boxes.map((b) => b.label)).toEqual(['姓名', '手机', '国籍']);
  });

  it('reads white words on a dark bar', async () => {
    const f = new Page().bar(50, 690, 300, 720, '#003366').word('姓名：', 60, 700, 10, [59, ['#ffffff']]);
    expect((await read(f)).form.boxes.map((b) => b.label)).toEqual(['姓名']);
  });

  it('is done with in good time', async () => {
    const f = new Page().word('姓名：', 60, 700);
    for (let i = 0; i < 2500; i += 1) f.line(0, i / 3, 1e9, i / 3).line(i / 4, 0, i / 4, 1e9);
    f.line(-1e12, 699, 1e12, 699);
    const from = performance.now();
    await read(f);
    expect(performance.now() - from).toBeLessThan(3000);
  });
});

describe('where an answer is drawn', () => {
  const spot = { page: 1, x: 100, end: 200, low: 500, top: 530, size: 10.5 };
  it('is inside its box, smaller or in more lines when it is long, and nowhere when it is too long', () => {
    for (const text of ['林知远', '浙江省杭州市西湖区文三路一百二十三号', 'zhiyuan.lin.with.a.long.name@example.com']) {
      const [d] = drawnFor({ kind: 'text', at: spot }, text)!;
      expect(d!.lines.map((l) => l.text).join('')).toBe(text);
      for (const l of d!.lines) {
        expect(wide(l.text) * d!.size).toBeLessThanOrEqual(100);
        expect(l.base).toBeGreaterThan(500);
        expect(l.base + d!.size * 0.8).toBeLessThan(530);
      }
    }
    // An address or a span of dates is made smaller before it is broken in two.
    for (const text of ['zhiyuan.lin@example.com', '2023.06-2023.09']) expect(drawnFor({ kind: 'text', at: { ...spot, end: 175 } }, text)![0]!.lines.map((l) => l.text)).toEqual([text]);
    expect(drawnFor({ kind: 'text', at: spot }, '很长的话'.repeat(60))).toBeNull();
  });

  it('puts the numbers of a date before 年 月 日, or nothing', async () => {
    const f = await read(new Page().word('应聘登记表', 250, 800, 16).table(780, [['姓名', '', '出生日期', '']]).word('年', 460, 765).word('月', 490, 765).word('日', 520, 765));
    const box = f.form.boxes.find((b) => b.label === '出生日期')!;
    const mark = f.marks.get(box.id)!;
    expect(mark.kind).toBe('date');
    expect(drawnFor(mark, '2002年03月15日')!.map((d) => [d.lines[0]!.text, d.end])).toEqual([['2002', 460], ['03', 490], ['15', 520]]);
    for (const other of ['2002年03月', '03/15/2002', '至今', '约2002年3月15日']) expect(drawnFor(mark, other), other).toBeNull();
  });

  it('is a tick on the one box that was chosen', async () => {
    const f = await read(new Page().word('应聘登记表', 250, 800, 16).table(780, [['姓名', '', '性别', '□男 □女']]));
    const values = new Map(answers(f).map((a) => [a.id, a.value]));
    const drawn: unknown[] = [];
    const stamps = stampsFor(f, f.form.boxes, values, (d) => drawn.push(d));
    expect(stamps.map(([name, s]) => [name, s.pageIndex, s.annotationType])).toEqual([['pdfjs_internal_editor_0', 0, 13], ['pdfjs_internal_editor_1', 0, 13]]);
    expect(drawn[1]).toMatchObject({ tick: true, x: 422.5 });
  });
});
