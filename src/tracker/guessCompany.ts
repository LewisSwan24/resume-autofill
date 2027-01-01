// Shared title cleaning and company guessing from page title / address. Pure.
import { companyFromAddress, systemOf } from '../sites/systems';

const MAX_TITLE = 80;

export function cleanTitle(title: string): string {
  let t = title.replace(/\s+/g, ' ').trim();
  if (t.length > MAX_TITLE) {
    t = t.slice(0, MAX_TITLE);
    const last = t.charCodeAt(t.length - 1);
    if (last >= 0xd800 && last <= 0xdbff) t = t.slice(0, -1);
    t = t.trimEnd();
  }
  return t;
}

const SEPARATORS = / - | – | — |\||_|·|：|:/;

const SUFFIXES = [
  /\d{4}(届|年)?$/,
  /校园招聘$/,
  /校招$/,
  /社会招聘$/,
  /社招$/,
  /实习生招聘$/,
  /招聘官网$/,
  /招聘$/,
  /官网$/,
  /网申$/,
  /正式启动$/,
  /加入我们$/,
  /careers$/i,
  /career$/i,
  /jobs$/i,
  /recruitment$/i,
  /join us$/i,
];

const ORG_WORDS = /公司|集团|银行|科技|证券|保险|研究院|大学|医院|inc|corp|ltd|group|bank/i;
const POSITION_WORDS = /产品经理|工程师|设计师|管培生|实习生|intern|engineer|manager/i;

/** What a page is for, not whose it is: "Apply - Alpha", 个人中心 - 北辰. */
const PAGE_WORDS =
  /^(?:(?:job |online |your |my )?(?:application(?: form)?|apply(?: now| online| for (?:this|the) job)?|profile|account|information|personal (?:information|details)|resume|cv|review|dashboard)|(?:candidate|applicant) (?:home|portal|profile|login)|home(?: ?page)?|welcome|(?:sign|log) ?(?:in|up)|login|register|create (?:an )?account|(?:step|page) \d+(?: (?:of|\/) \d+)?|thank you|search(?: results)?|job (?:search|details?|description)|open (?:jobs|positions|roles)|(?:填写|编辑|创建|完善|我的|在线|个人)?(?:简历|网申|申请|投递|应聘)(?:简历|信息|表|表单|记录|职位|岗位|中心|成功|系统)?|(?:用户|会员|统一)?(?:登录|登陆|注册|登录注册)|个人(?:中心|信息|资料)|基本信息|首页|职位(?:详情|列表|描述|搜索|申请)|岗位(?:详情|列表|描述|申请)|欢迎(?:使用)?|提交成功)$/i;

const HOST_PREFIXES = /^(www|jobs|careers|campus|hr|job|zhaopin)\./;
const PUBLIC_SUFFIXES = [
  '.com.cn', '.net.cn', '.org.cn', '.edu.cn', '.gov.cn', '.co.uk', '.com.hk',
  '.com', '.cn', '.net', '.org', '.io', '.co', '.hk', '.tw', '.jp', '.uk',
  '.de', '.ai', '.app', '.dev', '.top', '.xyz',
];

function stripSuffixes(segment: string): string {
  let s = segment;
  for (;;) {
    const before = s;
    for (const suffix of SUFFIXES) s = s.replace(suffix, '').trim();
    if (s === before) return s;
  }
}

/** A post is 数据分析师招聘; only a company has a 招聘官网. */
const COMPANY_PAGE = /(?:官网|校园招聘|校招|社会招聘|社招)$/;
const HAN = /\p{Script=Han}/u;
const letters = (text: string): string => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** `named`: the company as the address has it. The title has it in better shape, when it has it at all. */
function fromTitle(title: string, named: string): string {
  const segments = cleanTitle(title).split(SEPARATORS).map((s) => s.trim()).filter((s) => s !== '');
  const stripped = segments.map((s) => ({ before: s, after: stripSuffixes(s) })).filter((s) => s.after !== '' && !PAGE_WORDS.test(s.before));
  const key = letters(named);
  if (key.length >= 2) {
    const same = stripped.map((s) => s.after.replace(/^.*\b(?:at|@)\s+/i, '')).find((s) => letters(s).startsWith(key) || (letters(s).length >= 4 && key.startsWith(letters(s))));
    if (same) return same;
  }
  const org = stripped.find((s) => ORG_WORDS.test(s.after));
  if (org) return org.after;
  const changed = stripped.find((s) => s.after !== s.before);
  // 字节跳动招聘官网 on jobs.bytedance.com: the name as the page writes it.
  if (named && changed && COMPANY_PAGE.test(changed.before) && HAN.test(changed.after) && !HAN.test(named)) return changed.after;
  if (named) return named;
  if (changed) return changed.after;
  const plain = stripped
    .map((s) => s.after)
    .filter((s) => [...s].length >= 2 && [...s].length <= 30 && !POSITION_WORDS.test(s))
    .sort((a, b) => [...a].length - [...b].length);
  return plain[0] ?? '';
}

function fromHost(rawHost: string): string {
  let host = rawHost
    .toLowerCase()
    .replace(/^\[([^\]]*)\](?::\d+)?$/, '$1')
    .replace(/^([^:]*):\d+$/, '$1')
    .replace(/\.$/, '');
  if (!host || host.includes(':') || /^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return '';
  // The address of a recruitment system names the system, not the company.
  if (systemOf(host)) return '';
  while (HOST_PREFIXES.test(host) && host.split('.').length > 2) host = host.replace(HOST_PREFIXES, '');
  const suffix = PUBLIC_SUFFIXES.find((s) => host.endsWith(s) && host.length > s.length);
  if (suffix) host = host.slice(0, -suffix.length);
  const labels = host.split('.').filter(Boolean);
  return labels.at(-1) ?? '';
}

/** `address` may be the page's full address or just its host; only the full one can name the company in its path. */
export function guessCompany(title: string | undefined, address: string): string {
  const named = companyFromAddress(address);
  const host = /^https?:/i.test(address) ? hostOf(address) : address;
  const known = title === undefined ? named : fromTitle(title, named) || named;
  return cleanTitle(known || fromHost(host));
}

function hostOf(address: string): string {
  try {
    return new URL(address).host;
  } catch {
    return '';
  }
}
