// A long application page: a scan reads each block's fields once, not once per field after it. Counted, not timed:
// before this, 60 questions in one box cost about 1 800 reads of that box (and 300 ran jsdom out of memory), and a phone took longer than the app
// waits for the page's answer.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { scanDocument } from '../../../src/engine/scan';

function longForm(questions: number): string {
  const rows = Array.from({ length: questions }, (_, i) => `<label for="q${i}">补充问题 ${i + 1}：请说明你对第 ${i + 1} 个业务场景的看法</label><input id="q${i}" type="text">`);
  return `<form>
    <h2>基本信息</h2>
    <label for="name">姓名</label><input id="name" type="text">
    <label for="email">邮箱</label><input id="email" type="email">
    <h2>补充问题</h2>
    <div id="questions">${rows.join('')}</div>
  </form>`;
}

describe('a long form', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('reads the box of 60 questions a few times per scan, not once per question before each', () => {
    document.body.innerHTML = longForm(60);
    const box = document.getElementById('questions')!;
    const original = Element.prototype.querySelectorAll;
    let reads = 0;
    vi.spyOn(Element.prototype, 'querySelectorAll').mockImplementation(function (this: Element, selector: string) {
      if (this === box) reads++;
      return original.call(this, selector);
    } as typeof original);
    const result = scanDocument(document);
    expect(result.contexts).toHaveLength(62);
    expect(result.contexts.find((c) => c.control.el.id === 'q59')?.sectionTitle).toBe('补充问题');
    expect(reads).toBeLessThan(50);
  });

  it('finds the same sections and labels as a scan of each field alone', () => {
    document.body.innerHTML = longForm(20);
    const result = scanDocument(document);
    expect(result.contexts.map((c) => [c.control.el.id, c.sectionTitle])).toEqual([
      ['name', '基本信息'],
      ['email', '基本信息'],
      ...Array.from({ length: 20 }, (_, i) => [`q${i}`, '补充问题']),
    ]);
    expect(result.classifications.map((c) => c.fieldKey).slice(0, 2)).toEqual(['basics.fullName', 'contact.email']);
  });
});
