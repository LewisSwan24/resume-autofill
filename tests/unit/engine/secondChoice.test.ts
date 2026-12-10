import { describe, expect, it } from 'vitest';
import { FILL_THRESHOLD } from '../../../src/engine/classify';
import { scanDocument } from '../../../src/engine/scan';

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
    const c = scan(`<h3>求职意向</h3>${text('期望薪资', 's')}${text(label, 'b')}`)('b');
    expect(c.fieldKey === 'jobIntention.positions' && c.confidence >= FILL_THRESHOLD).toBe(false);
  });
});
