// What an employer says about applying more than once: how many positions one person may apply for, and how long to wait
// after a rejection. Read from the job texts of that company, set beside the applications sent there. It counts and
// says so; what to do about it is the applicant's. Pure.
import { applicationsTo } from './related';
import type { ApplicationRecord } from './schema';

export interface CompanyRule {
  /** Positions one person may apply for. */
  most?: { n: number; said: string };
  /** Months before another try. */
  wait?: { months: number; said: string };
}

const NUMBER_ZH: Readonly<Record<string, number>> = { 一: 1, 两: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6 };
const NUMBER_EN: Readonly<Record<string, number>> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, twelve: 12 };
const toNumber = (raw: string): number => NUMBER_ZH[raw] ?? NUMBER_EN[raw.toLowerCase()] ?? Number(raw);

const ZH_N = '([1-6一二两三四五六])';
const EN_N = '(one|two|three|four|five|six|[1-6])';
const MOST: readonly RegExp[] = [
  // 每人最多可投递2个岗位, 限投一个职位, 只能申请两个志愿, 最多投3个
  new RegExp(`(?:最多|至多|仅限?|只能|只可|限)[^，。；,;\\n]{0,8}?(?:投递?|申请|报名?|填报|选择)[^，。；,;\\n]{0,6}?${ZH_N}\\s*(?:个|项|类|次)?\\s*(?:不同的?)?\\s*(?:岗位|职位|志愿|职务|方向|项目)`),
  new RegExp(`(?:投递?|申请|报名?|填报)[^，。；,;\\n]{0,8}?(?:最多|至多|不超过|不得超过|上限为?)\\s*${ZH_N}\\s*(?:个|项|类|次)?\\s*(?:岗位|职位|志愿|职务|方向|项目)`),
  new RegExp(`(?:apply|appl(?:y|ied|ications?)|submit)[^.\\n]{0,30}?(?:up to|a maximum of|maximum of|no more than|at most|only)\\s+${EN_N}\\s+(?:\\w+\\s+){0,3}?(?:roles?|positions?|jobs?|applications?|programs?|programmes?|streams?|opportunit(?:y|ies))`, 'i'),
  new RegExp(`(?:up to|a maximum of|maximum of|no more than|at most|limit(?:ed)? (?:of|to))\\s+${EN_N}\\s+(?:\\w+\\s+){0,2}?applications?\\b`, 'i'),
  /\bonly (?:submit|make|lodge) (one) application\b/i,
  /\b(?:only (?:one) application|(one) application (?:only|per (?:person|candidate|applicant)))\b/i,
];
const HALF_YEAR = /(半年|[1-9]\d?|[一二两三四五六]|十二|one|two|three|six|twelve)\s*(个?月|年|months?|years?)?/i;
const AGAIN_ZH = /(?:半年|(?:\d{1,2}|[一二两三六]|十二)\s*(?:个月|年))\s*(?:(?:之?内|以内)[^。；\n]{0,24}?(?:不(?:可|能|得|允许|支持|予|再)|无法|仅可|只能)|后[^。；\n]{0,8}?(?:方可|才可|才能|再可|可))[^。；\n]{0,10}?(?:重复|再次|重新|二次|再)?[^。；\n]{0,4}?(?:投递|申请|应聘|报名)/;
const AGAIN_EN = /(?:re-?apply|apply again|another application)[^.\n]{0,40}?(?:after|within|for|until|wait(?:ing)?)\s+(?:at least\s+)?(?:\d{1,2}|one|two|three|six|twelve)\s+(?:months?|years?)|(?:wait|after|within)\s+(?:at least\s+)?(?:\d{1,2}|one|two|three|six|twelve)\s+(?:months?|years?)[^.\n]{0,40}?(?:re-?apply|apply again|applying again)/i;

function monthsIn(said: string): number | null {
  const m = HALF_YEAR.exec(said.replace(/^.*?(?=半年|\d|[一二两三六]|十二|\b(?:one|two|three|six|twelve)\b)/i, ''));
  if (!m) return null;
  if (m[1] === '半年') return 6;
  const n = m[1] === '十二' ? 12 : toNumber(m[1]!);
  const months = /年|year/i.test(m[2] ?? '') ? n * 12 : n;
  return months >= 1 && months <= 24 ? months : null;
}

const around = (text: string, at: number, length: number): string => {
  const from = Math.max(0, ...['。', '\n', '；', ';'].map((x) => text.lastIndexOf(x, at - 1) + 1));
  const ends = ['。', '\n', '；', ';'].map((x) => text.indexOf(x, at + length)).filter((i) => i >= 0);
  return text.slice(from, Math.min(from + 200, ends.length > 0 ? Math.min(...ends) : text.length)).trim();
};

export function companyRule(text: string): CompanyRule {
  const plain = text.normalize('NFKC');
  const rule: CompanyRule = {};
  for (const re of MOST) {
    const m = re.exec(plain);
    if (!m) continue;
    const n = m[1] ? toNumber(m[1]) : 1;
    if (n >= 1 && n <= 6) {
      rule.most = { n, said: around(plain, m.index, m[0].length) };
      break;
    }
  }
  const again = AGAIN_ZH.exec(plain) ?? AGAIN_EN.exec(plain);
  const months = again ? monthsIn(again[0]) : null;
  if (again && months) rule.wait = { months, said: around(plain, again.index, again[0].length) };
  return rule;
}

export interface CompanyStanding extends CompanyRule {
  /** Sent there within the last ten months, which is about one hiring season, without this one. */
  sent: ApplicationRecord[];
  /** The first local day another try is open, when that is still ahead. */
  openFrom?: string;
}

const SEASON_DAYS = 300;
const pad = (n: number) => String(n).padStart(2, '0');
const isSent = (r: ApplicationRecord): boolean => r.status === 'submitted' || r.status === 'interview' || (r.status === 'closed' && r.outcome !== 'withdrawn');

/** Null when the company has said nothing about it in any text kept here. */
export function companyStanding(records: readonly ApplicationRecord[], company: string, text: string, now: number, except?: string): CompanyStanding | null {
  const others = applicationsTo(records, company, except);
  let rule: CompanyRule = companyRule(text);
  for (const r of others) {
    if (rule.most && rule.wait) break;
    if (r.job?.text) rule = { ...companyRule(r.job.text), ...rule };
  }
  if (!rule.most && !rule.wait) return null;
  const sent = others.filter((r) => isSent(r) && now - r.statusAt < SEASON_DAYS * 86_400_000);
  const out: CompanyStanding = { ...rule, sent };
  const refused = others.filter((r) => r.outcome === 'rejected').sort((a, b) => b.statusAt - a.statusAt)[0];
  if (rule.wait && refused) {
    const d = new Date(refused.statusAt);
    const day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + rule.wait.months);
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    if (d.getTime() > now) out.openFrom = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  return out;
}
