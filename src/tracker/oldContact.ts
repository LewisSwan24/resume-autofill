// Applications still open whose form holds a phone number or an e-mail address the applicant no longer uses. Known from the
// answers kept with a record, or from what the resume it was filled with held on that day; without either it says nothing. Pure.
import type { Resume } from '../schema';
import type { ApplicationRecord } from './schema';

export interface OldContact {
  recordId: string;
  company: string;
  position: string;
  /** What the form holds, as it was written there. */
  old: { kind: 'phone' | 'email'; value: string }[];
}

const SOMEONE_ELSE = /紧急|家长|父|母|配偶|家庭|推荐人|证明人|内推|联系人(?!方式)|emergency|next of kin|parent|guardian|spouse|refer(?:ee|ence|ral|rer)|supervisor|manager|company|公司|单位|学校/i;
const EMAIL_ASKED = /邮箱|邮件|e-?mail/i;
const PHONE_ASKED = /手机|电话|联系方式|phone|mobile|cell/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/** The part of a number that stays whatever is put before it. */
const LAST = 8;

const digits = (value: string): string => value.normalize('NFKC').replace(/\D/g, '');

/** `then`: the resume as it was when the application was filled, where that is known. */
export function oldContacts(records: readonly ApplicationRecord[], resumes: readonly Resume[], then: (record: ApplicationRecord) => Resume | null = () => null): OldContact[] {
  const emails = new Set(resumes.map((r) => r.contact.email.trim().toLowerCase()).filter(Boolean));
  const phones = resumes.map((r) => digits(r.contact.phone)).filter((d) => d.length >= 7);
  return records.flatMap((r): OldContact[] => {
    if (r.status === 'closed') return [];
    const old: OldContact['old'] = [];
    const say = (kind: 'phone' | 'email', value: string) => {
      if (!old.some((o) => o.kind === kind)) old.push({ kind, value });
    };
    let [asked, called] = [false, false];
    for (const { label, value } of r.sent?.rows ?? []) {
      if (SOMEONE_ELSE.test(label)) continue;
      const text = value.trim();
      if (EMAIL_ASKED.test(label) && EMAIL.test(text)) {
        asked = true;
        if (emails.size > 0 && !emails.has(text.toLowerCase())) say('email', text);
      } else if (PHONE_ASKED.test(label) && /^[+\d()\s.-]+$/.test(text)) {
        const own = digits(text);
        if (own.length >= LAST) called = true;
        // A number split over boxes, or an extension, is not one to compare.
        if (own.length >= LAST && phones.length > 0 && !phones.some((p) => p.endsWith(own.slice(-LAST)) || own.endsWith(p.slice(-LAST)))) say('phone', text);
      }
    }
    // What the form itself was seen to hold goes before what the resume held.
    const was = asked && called ? null : then(r)?.contact;
    if (was) {
      const [email, phone] = [was.email.trim(), digits(was.phone)];
      if (!asked && EMAIL.test(email) && emails.size > 0 && !emails.has(email.toLowerCase())) say('email', email);
      if (!called && phone.length >= LAST && phones.length > 0 && !phones.some((p) => p.endsWith(phone.slice(-LAST)) || phone.endsWith(p.slice(-LAST)))) say('phone', was.phone.trim());
    }
    return old.length > 0 ? [{ recordId: r.id, company: r.company || r.host, position: r.position, old }] : [];
  });
}
