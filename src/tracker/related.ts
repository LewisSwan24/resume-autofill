// Applications that belong to the page being looked at: its own record, and earlier ones to the same company.
import { pageKey } from './pageKey';
import type { ApplicationRecord } from './schema';

const LEGAL = /(?:股份|有限|责任|公司|集团|控股|科技|网络|信息技术|（[^）]*）|\([^)]*\))|\b(?:pty|ltd|limited|inc|incorporated|corp|corporation|company|co|group|holdings|plc|llc|gmbh)\b\.?/gi;

/** A company's name without what differs between two ways of writing it. */
export const companyKey = (name: string): string => name.normalize('NFKC').toLowerCase().replace(LEGAL, '').replace(/[\s.,·&'’"“”()（）-]+/g, '');

const longEnough = (key: string): boolean => (/\p{Script=Han}/u.test(key) ? key.length >= 2 : key.length >= 3);

export function sameCompany(a: string, b: string): boolean {
  const x = companyKey(a);
  const y = companyKey(b);
  if (!longEnough(x) || !longEnough(y)) return false;
  if (x === y) return true;
  const [short, long] = x.length < y.length ? [x, y] : [y, x];
  // "字节跳动" and "北京字节跳动": one inside the other, unless the short one is only a common word.
  return short.length >= (/\p{Script=Han}/u.test(short) ? 3 : 6) && long.includes(short);
}

export function recordOfPage(records: readonly ApplicationRecord[], url: string): ApplicationRecord | undefined {
  const key = pageKey(url);
  return records.find((r) => pageKey(r.url) === key);
}

/** Earlier applications to this company, the newest first, without the page's own record. */
export function applicationsTo(records: readonly ApplicationRecord[], company: string, except?: string): ApplicationRecord[] {
  if (!company.trim()) return [];
  return records.filter((r) => r.id !== except && r.company !== '' && sameCompany(r.company, company)).sort((a, b) => b.statusAt - a.statusAt);
}
