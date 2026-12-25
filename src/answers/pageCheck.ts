// What a look over the form finds before it is sent: a required box still empty, a value the page itself refuses, a
// blank left in an answer, another company's name, a phone number or address that is not the resume's. Pure; reading the
// page is content/pageCheck.ts.
import { checkWriting, type WritingFinding } from '../library/check';
import type { FieldKey } from '../engine/types';
import type { Resume } from '../schema';

/** One box as the page's script reads it. A password, an identity number and a file's name are never in it. */
export interface CheckedBox {
  id: string;
  label: string;
  state: 'empty' | 'refused' | 'ok';
  /** The page's own words about a refused value. */
  said?: string;
  /** Only of the boxes worth comparing: the ways to reach the applicant, and long answers. */
  fieldKey?: FieldKey;
  value?: string;
  long?: boolean;
}

export type PageProblem =
  | { kind: 'empty' }
  | { kind: 'refused'; said: string }
  | { kind: 'blank'; text: string }
  | { kind: 'differs'; own: string }
  | { kind: 'writing'; finding: WritingFinding };

export interface FoundProblem {
  frameId: number;
  id: string;
  label: string;
  problem: PageProblem;
}

/** 【时间一】, [your name], XXX公司: a place in a draft that was meant to be filled in. */
const BLANK = /【[^】\n]{1,24}】|\[(?:your|name|company|position|role|reason|date|time|something|insert|xx)[^\]\n]{0,30}\]|(?<![A-Za-z])[Xx]{2,}(?:公司|学校|岗位|职位|大学|部门)|某某(?:公司|学校|岗位|大学)?|\bTODO\b|lorem ipsum|\{\{[^}\n]{1,40}\}\}/i;

const digits = (text: string): string => text.replace(/\D/g, '');

/** What the resume says for a way to reach the applicant, when the box holds another one. */
function differs(box: CheckedBox, resume: Resume): string | null {
  const value = box.value?.trim() ?? '';
  if (!value) return null;
  const { email, phone } = resume.contact;
  if (box.fieldKey === 'contact.email') return email.trim() && email.trim().toLowerCase() !== value.toLowerCase() ? email.trim() : null;
  if (box.fieldKey === 'contact.phone' || box.fieldKey === 'contact.phoneFull') {
    const [mine, theirs] = [digits(phone).replace(/^0+/, ''), digits(value).replace(/^0+/, '')];
    if (mine.length < 6 || theirs.length < 6) return null;
    // With or without the country's code.
    return mine.endsWith(theirs) || theirs.endsWith(mine) ? null : phone.trim();
  }
  return null;
}

export interface PageCheckInput {
  boxes: readonly (CheckedBox & { frameId: number })[];
  resume: Resume | null;
  company: string;
  companies: readonly string[];
}

export function problemsOf({ boxes, resume, company, companies }: PageCheckInput): FoundProblem[] {
  const out: FoundProblem[] = [];
  for (const box of boxes) {
    const add = (problem: PageProblem) => out.push({ frameId: box.frameId, id: box.id, label: box.label, problem });
    if (box.state === 'empty') add({ kind: 'empty' });
    if (box.state === 'refused') add({ kind: 'refused', said: box.said ?? '' });
    if (box.value && box.long) {
      const blank = BLANK.exec(box.value.normalize('NFKC').replace(/［/g, '[').replace(/］/g, ']')) ?? BLANK.exec(box.value);
      if (blank) add({ kind: 'blank', text: blank[0] });
      const findings = checkWriting({ text: box.value, question: box.label, company, companies, ...(resume ? { resumes: [resume] } : {}) });
      // Of style, the editor speaks; here only what would be wrong to send.
      for (const finding of findings) if (finding.kind === 'otherCompany' || finding.kind === 'tooLong') add({ kind: 'writing', finding });
    }
    const own = resume && box.fieldKey ? differs(box, resume) : null;
    if (own) add({ kind: 'differs', own });
  }
  const order: Readonly<Record<PageProblem['kind'], number>> = { refused: 0, empty: 1, blank: 2, writing: 3, differs: 4 };
  return out.sort((a, b) => order[a.problem.kind] - order[b.problem.kind]);
}
