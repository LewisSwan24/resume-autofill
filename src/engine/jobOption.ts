// The job someone wants, on a list of a company's own names for its jobs: 数据分析师 on a list that says 数据分析 or
// 数据分析岗. Only the word for "a person who does it" may differ; a level, a town or another field in the option names a job
// the resume does not. Pure.
import type { OptionMatch } from '../drivers/types';
import { matchOption, toSimplified } from '../dictionary';
import { termIn } from '../dictionary/terms';
import type { OptionInfo } from './types';

const bareJob = (name: string): string =>
  toSimplified(name.normalize('NFKC'))
    .toLowerCase()
    .replace(/[\s·・/&,，、-]+/g, '')
    .replace(/(?:工程师|分析师|设计师|专员|人员|方向|岗位|岗|类|师)$/, (end) => (end === '分析师' ? '分析' : end === '设计师' ? '设计' : ''))
    .replace(/(?:engineering|engineer|developer|development)$/, 'develop')
    .replace(/(?:designer|design)$/, 'design')
    .replace(/(?:analyst|analytics|analysis)$/, 'analy');

export function matchJob(job: string, options: OptionInfo[]): OptionMatch {
  const plain = matchOption(null, job, options);
  if (plain.status === 'matched') return plain;
  const wanted = new Set([job, termIn('en', job), termIn('zh', job)].filter((x): x is string => !!x).map(bareJob).filter((x) => x.length >= 2));
  const hits = options.flatMap((o, index) => (!o.disabled && wanted.has(bareJob(o.label)) ? [index] : []));
  if (hits.length === 1) return { status: 'matched', index: hits[0]!, confidence: 0.9 };
  return hits.length > 1 ? { status: 'ambiguous', candidates: hits } : plain;
}
