import { describe, expect, it } from 'vitest';
import { scanDocument } from '../../../src/engine/scan';

const text = (label: string, id: string) => `<div><label for="${id}">${label}</label><input id="${id}" type="text"></div>`;

describe('a training course', () => {
  it('names its institution, not an employer', () => {
    document.body.innerHTML = `<h3>培训经历</h3>${text('开始时间', 'a')}${text('培训机构', 'b')}${text('培训内容', 'c')}
      <h3>工作经历</h3>${text('公司名称', 'd')}`;
    const { contexts, classifications } = scanDocument(document);
    const of = (id: string) => classifications[contexts.findIndex((c) => c.control.el.id === id)]!;
    expect(of('b').candidates.map((c) => c.fieldKey)).not.toContain('work.company');
    expect(of('d').fieldKey).toBe('work.company');
  });
});
