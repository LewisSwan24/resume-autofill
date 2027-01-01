// Referees at the foot of a resume: who, their post, where, and how to reach them. Everything here is one to check, and
// where the lines do not say whose is whose, nobody is read: a wrong number on a reference costs the applicant the job.
import type { TextLine } from '../extract/types';
import { toSimplified } from '../../dictionary/normalize';
import { BULLET, isCompany, isTitle as isJobTitle, SCHOOL_WORDS } from './entries';
import type { DraftField } from './types';

type Key = 'name' | 'title' | 'company' | 'phone' | 'email' | 'relationship';
type Person = Partial<Record<Key, { value: string; line: number }>>;
interface Piece {
  text: string;
  line: number;
}

const MAX_REFEREES = 6;
const MAX_VALUE = 120;

/** The headings that have referees under them, and not whoever is called when something happens. */
export const REFEREE_HEADING = /推荐人|证明人|refer(?:ee|ence)s?/i;

/** Posts that give references more often than they stand in a resume's own jobs. */
const isTitle = (t: string): boolean => isJobTitle(t) || (/(?:教授|讲师|院长|主任|校长|店长|组长|总裁|总经理|老板|书记)$|\b(?:owner|founder|ceo|cto|coo|principal|professor|head|chair|boss|captain|foreman|partner|president|executive)\b/i.test(t) && !isCompany(t));

const PART_OF_ONE = /^(?:school|department|dept\.?|faculty|college|division|centre) of\b|(?:学院|系|部门?)$/i;

const NOBODY = /\b(?:available|provided|supplied|furnished|request)\b|要求|可提供|备索|面议/i;
const EMAIL = /[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]{1,63}(?:\.[A-Za-z0-9-]{1,63}){1,6}/;
const PHONE = /(?:\+\d{1,3}[\s-]?)?(?:\(\d{1,4}\)[\s-]?)?\d[\d\s-]{4,16}\d/g;
const TWO_YEARS = /^(?:19|20)\d{2}\s?-\s?(?:19|20)\d{2}$/;

const LABELS: readonly (readonly [Key | 'none', RegExp])[] = [
  ['name', /^(?:(?:referee|reference)(?:'s)? )?name$|^(?:推荐人|证明人)?姓名$|^(?:referee|reference|推荐人|证明人)\s?\d?$/i],
  ['title', /^(?:job title|position|title|role|occupation|职务|职位|岗位|职称)$/i],
  ['company', /^(?:company|organi[sz]ation|employer|workplace|institution|单位|工作单位|公司|所在单位)$/i],
  ['relationship', /^(?:relationship(?: to (?:you|me|applicant))?|关系|与本人关系)$/i],
  ['none', /^(?:phone|mobile|mob|tel|telephone|contact(?: number)?|ph|cell|e-?mail|m|t|p|e|电话|手机|联系电话|联系方式|邮箱|address|地址|known (?:for|since)|years known)$/i],
];
const LABELLED = /^([\p{L}' ]{1,28}\d?)\s*[:：]\s*(.*)$/u;
const labelOf = (word: string): Key | 'none' | null => LABELS.find(([, re]) => re.test(toSimplified(word.trim())))?.[0] ?? null;

const HOW_THEY_KNOW = /^(?:my )?(?:(?:former|previous|ex-?|current|direct|line)\s?){1,2}(?:manager|supervisor|boss|colleague|teacher|lecturer|employer|mentor|coach)$|^(?:前)?(?:同事|上级|直属上级|直接上级)$/i;

const HONORIFIC = /^(?:mr|mrs|ms|miss|mx|dr|(?:a\/|assoc(?:iate|\.)? )?prof(?:essor|\.)?)\.?\s+(?=\p{Lu})/iu;
const LATIN_NAME = /^\p{Lu}[\p{L}'’-]*\.?(?:\s\p{Lu}[\p{L}'’-]*\.?){0,3}$/u;
const HAN_CALLED = /^(?!副|助理|客座|名誉|特聘|高级|大学|中学|小学)\p{Script=Han}{1,3}(?:老师|教授|先生|女士)$/u;

function isName(text: string): boolean {
  const t = toSimplified(text);
  if (HAN_CALLED.test(t)) return true;
  if (/^\p{Script=Han}{2,4}$/u.test(t)) return !isTitle(t) && !isCompany(t) && !SCHOOL_WORDS.test(t);
  const bare = t.replace(HONORIFIC, '');
  return LATIN_NAME.test(bare) && (bare !== t || bare.includes(' ')) && !isTitle(bare) && !isCompany(bare) && !SCHOOL_WORDS.test(bare);
}

/** One line in its pieces, with how to reach the person taken out first. */
function taken(text: string): { pieces: string[]; phone: string; email: string } {
  const email = EMAIL.exec(text)?.[0] ?? '';
  let rest = email ? text.replace(email, ' | ') : text;
  const phone = (rest.match(PHONE) ?? []).map((p) => p.trim()).find((p) => !TWO_YEARS.test(p) && p.replace(/\D/g, '').length >= 8) ?? '';
  if (phone) rest = rest.replace(phone, ' | ');
  rest = rest.replace(/,\s*(?=(?:pty|ltd|inc|llc)\b)/gi, ' ').replace(/[(（]([^()（）]*)[)）]/g, ' | $1 | ');
  const parts = rest.split(/\s*[|｜•·;；,，、]\s*|\s+[-–—]\s+|\s{3,}|(?<=\p{Script=Han})\s+(?=\p{Script=Han})/u);
  const pieces = parts
    // "Store Manager at Example Burgers".
    .flatMap((p) => {
      const at = /^(.{3,60}?)\s+(?:at|@)\s+(\p{Lu}.*)$/u.exec(p.trim());
      return at && (isTitle(at[1]!) || HOW_THEY_KNOW.test(at[1]!)) ? [at[1]!, at[2]!] : [p];
    })
    .map((p) => p.trim().replace(/^[-–—:：\s]+|[-–—:：\s]+$/g, (m) => (/[:：]/.test(m) ? ':' : '')))
    .filter((p) => /\p{L}/u.test(p));
  return { pieces, phone, email };
}

/** Nobody, where one line could be the last one's employer or the next one's name. */
function peopleIn(rows: Piece[]): Person[] {
  const people: Person[] = [];
  const parsed = rows
    .map((r) => ({ line: r.line, text: r.text.replace(BULLET, '').replace(/^\s*\d{1,2}[.)、]\s*(?!\d)/, '').trim() }))
    .filter((r) => r.text && !NOBODY.test(r.text))
    .map((r) => ({ line: r.line, ...taken(r.text) }));
  const onlyName = (at: number): boolean => {
    const r = parsed[at];
    return !!r && !r.phone && !r.email && r.pieces.length === 1 && isName(r.pieces[0]!);
  };
  for (const [at, row] of parsed.entries()) {
    let person = people.at(-1);
    const put = (key: Key, value: string): void => {
      const v = value.trim().slice(0, MAX_VALUE);
      if (person && v && !person[key]) person[key] = { value: v, line: row.line };
    };
    const begin = (name: string): void => {
      person = {};
      people.push(person);
      put('name', name);
    };
    row.pieces.forEach((piece, i) => {
      const labelled = LABELLED.exec(piece);
      const label = labelled ? labelOf(labelled[1]!) : null;
      if (labelled && label) {
        const said = labelled[2]!.trim();
        if (label === 'name' && said) begin(said);
        else if (label !== 'none') put(label, said);
        return;
      }
      if (i === 0 && isName(piece)) {
        const reached = !!(person?.phone ?? person?.email);
        const postNext = row.pieces.slice(1, 3).some((p) => isTitle(p));
        if (!person || reached || postNext) {
          if (person && !person.company && !postNext && onlyName(at) && onlyName(at + 1)) {
            people.length = 0;
            parsed.length = 0;
            return;
          }
          begin(piece);
          return;
        }
      }
      if (!person || labelOf(piece) || piece.length > MAX_VALUE) return;
      if (HOW_THEY_KNOW.test(piece)) put('relationship', piece);
      // "my manager from 2021 to 2023" is no post.
      else if (/\d/.test(piece) || !/^[\p{Lu}\p{Script=Han}]/u.test(piece)) return;
      else if (isTitle(piece) && !person.title) put('title', piece);
      else {
        // "School of Computing, Example University": the university is where they are.
        if (person.company && PART_OF_ONE.test(person.company.value) && SCHOOL_WORDS.test(piece)) delete person.company;
        put('company', piece);
      }
    });
    if (row.phone) put('phone', row.phone);
    if (row.email) put('email', row.email);
  }
  return people;
}

/** `groups`: the lines under each heading for referees. */
export function readReferees(groups: number[][], lines: readonly TextLine[]): DraftField[] {
  const people = groups.flatMap((group) => {
    const cells = group.map((i) => ({ line: i, cells: lines[i]!.cells.map((c) => c.trim()).filter(Boolean) }));
    const wide = cells[0]?.cells.length ?? 0;
    // Two people beside each other: a name over each column.
    if (wide >= 2 && cells.length >= 2 && cells[0]!.cells.every((c) => isName(c))) {
      if (cells.some((r) => r.cells.length !== wide)) return [];
      return Array.from({ length: wide }, (_, c) => peopleIn(cells.map((r) => ({ text: r.cells[c]!, line: r.line })))).flat();
    }
    return peopleIn(cells.map((r) => ({ text: r.cells.join(' | '), line: r.line })));
  });
  return people
    .filter((p) => p.name && (p.title || p.company || p.phone || p.email))
    .slice(0, MAX_REFEREES)
    .flatMap((p, n) => (Object.entries(p) as [Key, { value: string; line: number }][]).map(([key, v]): DraftField => ({ path: `referees.${n}.${key}`, value: v.value, certainty: 'check', line: v.line })));
}
