import { describe, expect, it } from 'vitest';
import { FILL_THRESHOLD } from '../../../src/engine/classify';
import { scanDocument } from '../../../src/engine/scan';

const row = (label: string, control: string, id: string) => `<div><label for="${id}">${label}</label>${control}</div>`;
const text = (label: string, id: string) => row(label, `<input id="${id}" type="text">`, id);
const number = (label: string, id: string) => row(label, `<input id="${id}" type="number">`, id);

function scan(html: string) {
  document.body.innerHTML = html;
  const { contexts, classifications } = scanDocument(document);
  return (id: string) => classifications[contexts.findIndex((c) => c.control.el.id === id)]!;
}

describe('a contact box inside an entry about a job or a school', () => {
  it('is not the applicant\'s own phone: on a Moka internship card it sits by the referee', () => {
    const of = scan(`<h3>基本信息</h3>${text('姓名', 'n')}${text('手机号码', 'p')}
      <h3>实习经历</h3>${text('公司名称', 'c')}${text('职位名称', 't')}${text('证明人', 'r')}${number('联系方式', 'x')}`);
    expect(of('p').fieldKey).toBe('contact.phone');
    const x = of('x');
    expect(x.fieldKey === 'contact.phone' && x.confidence >= FILL_THRESHOLD).toBe(false);
  });

  it('the applicant\'s phone and email under their own heading still fill', () => {
    const of = scan(`<h3>联系方式</h3>${text('手机号码', 'p')}${text('邮箱', 'e')}`);
    expect(of('p').fieldKey).toBe('contact.phone');
    expect(of('p').confidence).toBeGreaterThanOrEqual(FILL_THRESHOLD);
    expect(of('e').fieldKey).toBe('contact.email');
  });
});
