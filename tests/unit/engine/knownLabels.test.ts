// Labels 0.5.0 filled, which a new field with the same words must not take away or leave undecided. And the ones that are
// about someone else, or about nobody in particular, which stay with the user.
import { describe, expect, it } from 'vitest';
import { planFill } from '../../../src/engine/plan';
import { scanDocument } from '../../../src/engine/scan';
import { createSampleProfile } from '../../../src/schema/samples';

function read(label: string, heading = ''): string | null {
  document.body.innerHTML = `${heading ? `<h3>${heading}</h3>` : ''}<div><label for="q">${label}</label><input id="q"></div>`;
  const c = scanDocument(document).classifications.at(-1);
  return c?.fieldKey && c.confidence >= 0.75 ? c.fieldKey : null;
}

describe('a label with no heading above it', () => {
  it.each([
    ['Mobile number', 'contact.phone'],
    ['Country', 'contact.addressCountry'],
    ['Country/Region', 'contact.addressCountry'],
    ['国家/地区', 'contact.addressCountry'],
    ['Contact address', 'contact.addressFull'],
    ['出生日期 (年龄)', 'basics.birthDate'],
    ['工作性质', 'jobIntention.employmentType'],
    ['专业方向', 'education.major'],
    ['Specialisation', 'education.major'],
    ['任职部门', 'work.department'],
    ['持有签证类型', 'workRights.visaType'],
    ['家人姓名', 'family.name'],
    ['应急联系电话', 'emergencyContact.phone'],
  ])('%s', (label, key) => expect(read(label)).toBe(key));

  it.each(['姓名', '联系电话', '邮箱', 'Phone', 'Email', 'Full name'])('%s could be anyone’s', (label) => expect(read(label)).toBeNull());
});

describe('under its own heading', () => {
  it.each([
    ['教育经历', '国家', 'education.country'],
    ['工作经历', '工作性质', 'work.kind'],
    ['推荐人', 'Mobile number', 'referees.phone'],
    ['紧急联系人', '联系电话', 'emergencyContact.phone'],
    ['社会关系（范围仅限配偶、父母、子女）', '职业', 'family.position'],
    ['Voluntary self-identification', 'Please Indicate Your Gender', 'basics.gender'],
    ['基本信息', '外语水平', 'languages.proficiency'],
  ])('%s: %s', (heading, label, key) => expect(read(label, heading)).toBe(key));
});

it('是否为紧急联系人 is a yes or no, not a name', () => expect(read('是否为紧急联系人', '社会关系')).not.toBe('emergencyContact.name'));

describe('a long question is read to its end', () => {
  const answer = (question: string): string | null => {
    document.body.innerHTML = `<fieldset><p>${question}</p><label><input type="radio" name="s" value="1">Yes</label><label><input type="radio" name="s" value="2">No</label></fieldset>`;
    const { contexts, classifications } = scanDocument(document);
    const resume = createSampleProfile().resumes.find((r) => r.id === 'sample-en')!;
    const intent = planFill(contexts, classifications, resume, {}).steps[0]?.intent;
    return intent?.kind === 'choice' ? intent.display : null;
  };
  it('the country named last is not the resume’s own: left to the applicant', () => {
    expect(answer('Will you now or in the future require sponsorship for employment visa status in the United States?')).toBeNull();
  });
  it('the resume’s own country is answered', () => {
    expect(answer('Will you now or in the future require sponsorship for employment visa status in Australia?')).toBe('No');
  });
});
