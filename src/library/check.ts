// Reads a written answer or a letter back before it is used: another company's name left in it, a number the resume does
// not have, the length a question asks for, and praise with nothing to show for it. It points; it never rewrites. Pure.
import { limitInLabel, lengthOf } from '../answers/limit';
import type { Resume } from '../schema';
import { companyKey, sameCompany } from '../tracker/related';

export type WritingFinding =
  | { kind: 'otherCompany'; name: string }
  | { kind: 'tooLong'; n: number; max: number; unit: 'chars' | 'words' }
  | { kind: 'number'; list: string[] }
  | { kind: 'empty'; list: string[] }
  | { kind: 'longSentence'; start: string };

export interface WritingInput {
  text: string;
  question?: string;
  /** Who it is for. */
  company?: string;
  /** Every company the applicant has applied to. */
  companies?: readonly string[];
  resumes?: readonly Resume[];
}

/** Said of oneself by everyone; it needs an example beside it. */
const PRAISE =
  /吃苦耐劳|认真负责|积极向上|性格开朗|乐观开朗|学习能力强|适应能力强|抗压能力强|责任心强|善于沟通|沟通能力强|团队(?:合作|协作)?精神|踏实肯干|勤奋好学|\b(?:hard[- ]?working|team player|fast learner|quick learner|self[- ]?motivated|detail[- ]oriented|results[- ]driven|passionate about|excellent communication skills|think outside the box|go-getter)\b/gi;
/** A sentence with a figure or something done in it stands on its own. */
const EXAMPLE = /\d|比如|例如|曾|当时|期间|负责|完成|带领|for example|for instance|when i\b|while i\b|\bi (?:led|built|ran|made|wrote|designed|organi[sz]ed|taught|fixed|won)\b/i;
/** With what it counts: 30%, 12 人, 3 months. A year or a lone small number is not a claim. */
const CLAIM = /\d+(?:[.,]\d+)?\s*(?:[%％倍万亿千]|人|名|次|家|份|个月|天|小时|元|x\b|k\b|(?:percent|people|users|customers|students|hours|days|weeks|months)\b)/gi;

const sentences = (text: string): string[] => text.match(/[^。！？!?\n]+[。！？!?]*/g)?.map((s) => s.trim()).filter(Boolean) ?? [];
const digits = (text: string): string => text.normalize('NFKC').replace(/,/g, '');
const HAN = /\p{Script=Han}/gu;
const LONG_ZH = 90;
const LONG_EN = 40;

function resumeWords(resumes: readonly Resume[]): string {
  return digits(JSON.stringify(resumes.map(({ basics: _b, contact: _c, attachments: _a, ...rest }) => rest)));
}

export function checkWriting({ text, question = '', company = '', companies = [], resumes = [] }: WritingInput): WritingFinding[] {
  const out: WritingFinding[] = [];
  if (!text.trim()) return out;
  const plain = companyKey(text);
  const known = resumeWords(resumes);
  // A former employer belongs in an answer; a company applied to elsewhere does not.
  const left = [...new Set(companies.map((c) => c.trim()))].find((name) => {
    const key = companyKey(name);
    if (key.length < (/\p{Script=Han}/u.test(key) ? 2 : 4) || (company && sameCompany(name, company))) return false;
    return plain.includes(key) && !companyKey(known).includes(key);
  });
  if (left) out.push({ kind: 'otherCompany', name: left });

  const limit = question ? limitInLabel(question) : null;
  if (limit) {
    const n = lengthOf(text, limit.unit);
    if (n > limit.max) out.push({ kind: 'tooLong', n, max: limit.max, unit: limit.unit });
  }

  if (resumes.length > 0) {
    const claims = [...new Set((digits(text).match(CLAIM) ?? []).map((c) => c.trim()))];
    const strange = claims.filter((c) => !new RegExp(`(?<![\\d.])${/^[\d.]+/.exec(c)![0].replace('.', '\\.')}(?![\\d.])`).test(known));
    if (strange.length > 0) out.push({ kind: 'number', list: strange.slice(0, 4) });
  }

  const all = sentences(text);
  const praise = [...new Set(all.filter((s) => !EXAMPLE.test(s)).flatMap((s) => s.match(PRAISE) ?? []))];
  if (praise.length > 0) out.push({ kind: 'empty', list: praise.slice(0, 4) });

  const long = all.find((s) => ((s.match(HAN)?.length ?? 0) > 10 ? [...s].length > LONG_ZH : s.split(/\s+/).length > LONG_EN));
  if (long) out.push({ kind: 'longSentence', start: [...long].slice(0, 16).join('') });
  return out;
}
