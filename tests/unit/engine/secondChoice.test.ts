import { describe, expect, it } from 'vitest';
import { FILL_THRESHOLD } from '../../../src/engine/classify';
import { planFill } from '../../../src/engine/plan';
import { scanDocument } from '../../../src/engine/scan';
import { createSampleProfile } from '../../../src/schema';

const text = (label: string, id: string) => `<div><label for="${id}">${label}</label><input id="${id}" type="text"></div>`;

function scan(html: string) {
  document.body.innerHTML = html;
  const { contexts, classifications } = scanDocument(document);
  return (id: string) => classifications[contexts.findIndex((c) => c.control.el.id === id)]!;
}

describe('a second or third choice of position', () => {
  it('the first choice fills', () => {
    const of = scan(`<h3>求职意向</h3>${text('期望薪资', 's')}${text('意向岗位', 'a')}`);
    expect(of('a').fieldKey).toBe('jobIntention.positions');
    expect(of('a').confidence).toBeGreaterThanOrEqual(FILL_THRESHOLD);
  });

  // On a Moka form the first choice is the job being applied for, and only the second is asked.
  it.each(['第二意向岗位', '第二志愿', '第三志愿岗位', 'Second choice position'])('"%s" alone is not the first choice again', (label) => {
    document.body.innerHTML = `<h3>求职意向</h3>${text('期望薪资', 's')}${text(label, 'b')}`;
    const { contexts, classifications } = scanDocument(document);
    const at = contexts.findIndex((c) => c.control.el.id === 'b');
    const sample = createSampleProfile().resumes.find((r) => r.id === 'sample-zh')!;
    const written = (positions: string[]) => {
      const intent = planFill(contexts, classifications, { ...sample, jobIntention: { ...sample.jobIntention, positions } }, {}).steps.find((s) => s.fieldId === contexts[at]!.control.id)?.intent;
      return intent?.kind === 'text' ? intent.text : null;
    };
    expect(written(['数据分析师'])).toBeNull();
    // The third is asked nowhere here but in 第三志愿岗位.
    const third = label.startsWith('第三');
    expect([third ? '运营专员' : '产品经理', null]).toContain(written(['数据分析师', '产品经理', '运营专员']));
  });
});
