// Recruitment systems by their address: which one a page belongs to, how far this app has been tried on it, and the
// company's name where the address holds it. Pure. Addresses are the ones job links to these systems publicly have.

/**
 * recorded: filled and scored on recorded real pages. adapted: has rules of its own, never tried on a real page.
 * general: known by its address only, filled by the general engine, never tried on a real page.
 */
export type SystemStatus = 'recorded' | 'adapted' | 'general';
/** ats: companies' own application forms on a system they rent. board: a site that collects many companies' jobs. */
export type SystemKind = 'ats' | 'board';
export type SystemRegion = 'cn' | 'world';

export interface RecruitmentSystem {
  id: string;
  name: string;
  /** In a Chinese interface, where the system has a Chinese name. */
  nameZh?: string;
  kind: SystemKind;
  region: SystemRegion;
  status: SystemStatus;
  /** The address ends in one of these. */
  hosts: string[];
  /** Where the company's own name for itself sits in the address. */
  company?: (host: string, path: string[], query: URLSearchParams) => string | undefined;
}

/** Labels before the system's own domain that say nothing about the company. */
const NOT_A_COMPANY = /^(?:www\d?|jobs?|careers?|apply|app|recruiting\d?|boards?|job-boards|ats|m|eu|us\d*|ca|uk|au|sg|de|en|zh|hire|talent|join|portal|web|secure|wd\d+|campus|xiaoyuan|hr|api|static|cdn|test|demo|embed)$/i;

/** acme.system.com → acme. */
const fromHost = (hosts: readonly string[]) => (host: string): string | undefined => {
  const own = hosts.find((h) => host.endsWith(`.${h}`));
  const label = own ? host.slice(0, -own.length - 1).split('.').filter((l) => l && !NOT_A_COMPANY.test(l)).pop() : undefined;
  return label;
};
/** system.com/acme/... → acme, counted from `at`. */
const fromPath = (at = 0) => (_host: string, path: string[]): string | undefined => path[at];
const after = (word: string) => (_host: string, path: string[]): string | undefined => {
  const i = path.findIndex((p) => p.toLowerCase() === word);
  return i < 0 ? undefined : path[i + 1];
};
const fromQuery = (key: string) => (_host: string, _path: string[], query: URLSearchParams): string | undefined => query.get(key) ?? undefined;
const LOCALE = /^[a-z]{2}(?:[-_][a-z]{2})?$/i;
const pathWithoutLocale = (_host: string, path: string[]): string | undefined => path.find((p) => !LOCALE.test(p));

const byHost = (s: Omit<RecruitmentSystem, 'company'>): RecruitmentSystem => ({ ...s, company: fromHost(s.hosts) });

export const RECRUITMENT_SYSTEMS: readonly RecruitmentSystem[] = [
  // ---- mainland China: systems companies rent ----
  {
    id: 'moka', name: 'Moka', kind: 'ats', region: 'cn', status: 'recorded', hosts: ['mokahr.com'],
    // app.mokahr.com/campus-recruitment/acme/12345, with an m/ in front on a phone.
    company: (_h, path) => path[path.findIndex((p) => /^(?:campus|social|intern)?[-_]?(?:recruitment|apply)$/i.test(p)) + 1 || -1],
  },
  byHost({ id: 'feishu', name: 'Feishu Hire', nameZh: '飞书招聘', kind: 'ats', region: 'cn', status: 'recorded', hosts: ['jobs.feishu.cn', 'jobs.larksuite.com'] }),
  byHost({ id: 'beisen', name: 'Beisen', nameZh: '北森', kind: 'ats', region: 'cn', status: 'adapted', hosts: ['zhiye.com', 'italent.cn'] }),
  byHost({ id: 'hotjob', name: 'Dayee', nameZh: '大易', kind: 'ats', region: 'cn', status: 'general', hosts: ['hotjob.cn', 'dayee.com'] }),
  byHost({ id: 'gllue', name: 'Gllue', nameZh: '谷露', kind: 'ats', region: 'cn', status: 'general', hosts: ['gllue.com', 'gllue.net'] }),
  { id: 'moseeker', name: 'MoSeeker', nameZh: '仟寻', kind: 'ats', region: 'cn', status: 'general', hosts: ['moseeker.com'] },
  // ---- mainland China: companies' own sites and job boards ----
  { id: 'bytedance', name: 'ByteDance', nameZh: '字节跳动', kind: 'ats', region: 'cn', status: 'adapted', hosts: ['jobs.bytedance.com', 'campus.bytedance.com'], company: () => 'ByteDance' },
  { id: 'tencent', name: 'Tencent', nameZh: '腾讯', kind: 'ats', region: 'cn', status: 'adapted', hosts: ['join.qq.com', 'careers.tencent.com'], company: () => 'Tencent' },
  { id: 'nowcoder', name: 'Nowcoder', nameZh: '牛客', kind: 'board', region: 'cn', status: 'adapted', hosts: ['nowcoder.com'] },
  { id: 'zhaopin', name: 'Zhaopin', nameZh: '智联招聘', kind: 'board', region: 'cn', status: 'general', hosts: ['zhaopin.com'] },
  { id: '51job', name: '51job', nameZh: '前程无忧', kind: 'board', region: 'cn', status: 'general', hosts: ['51job.com'] },
  { id: 'yingjiesheng', name: 'YingJieSheng', nameZh: '应届生求职网', kind: 'board', region: 'cn', status: 'general', hosts: ['yingjiesheng.com'] },
  { id: 'liepin', name: 'Liepin', nameZh: '猎聘', kind: 'board', region: 'cn', status: 'general', hosts: ['liepin.com'] },
  { id: 'zhipin', name: 'BOSS Zhipin', nameZh: 'BOSS 直聘', kind: 'board', region: 'cn', status: 'general', hosts: ['zhipin.com'] },
  { id: 'lagou', name: 'Lagou', nameZh: '拉勾招聘', kind: 'board', region: 'cn', status: 'general', hosts: ['lagou.com'] },
  { id: 'shixiseng', name: 'Shixiseng', nameZh: '实习僧', kind: 'board', region: 'cn', status: 'general', hosts: ['shixiseng.com'] },
  { id: 'iguopin', name: 'Guopin', nameZh: '国聘', kind: 'board', region: 'cn', status: 'general', hosts: ['iguopin.com'] },
  { id: 'ncss', name: 'NCSS', nameZh: '国家大学生就业服务平台', kind: 'board', region: 'cn', status: 'general', hosts: ['ncss.cn', 'ncss.org.cn'] },
  // ---- everywhere else, tried on recorded pages ----
  {
    id: 'workday', name: 'Workday', kind: 'ats', region: 'world', status: 'recorded', hosts: ['myworkdayjobs.com', 'myworkdaysite.com', 'myworkdayjobs-impl.com'],
    company: (host, path) => (host.endsWith('myworkdaysite.com') ? after('recruiting')(host, path) : fromHost(['myworkdayjobs.com', 'myworkdayjobs-impl.com'])(host)),
  },
  {
    id: 'greenhouse', name: 'Greenhouse', kind: 'ats', region: 'world', status: 'recorded', hosts: ['greenhouse.io'],
    company: (_h, path, query) => query.get('for') ?? (path[0] === 'embed' ? undefined : path[0]),
  },
  { id: 'lever', name: 'Lever', kind: 'ats', region: 'world', status: 'recorded', hosts: ['lever.co'], company: fromPath() },
  {
    id: 'workable', name: 'Workable', kind: 'ats', region: 'world', status: 'recorded', hosts: ['workable.com'],
    company: (host, path) => (host === 'apply.workable.com' ? path[0] : fromHost(['workable.com'])(host)),
  },
  { id: 'ashby', name: 'Ashby', kind: 'ats', region: 'world', status: 'recorded', hosts: ['ashbyhq.com'], company: fromPath() },
  { id: 'rippling', name: 'Rippling', kind: 'ats', region: 'world', status: 'recorded', hosts: ['ats.rippling.com'], company: pathWithoutLocale },
  byHost({ id: 'personio', name: 'Personio', kind: 'ats', region: 'world', status: 'recorded', hosts: ['jobs.personio.de', 'jobs.personio.com'] }),
  byHost({ id: 'bamboohr', name: 'BambooHR', kind: 'ats', region: 'world', status: 'recorded', hosts: ['bamboohr.com'] }),
  byHost({ id: 'jazzhr', name: 'JazzHR', kind: 'ats', region: 'world', status: 'recorded', hosts: ['applytojob.com'] }),
  { id: 'jobvite', name: 'Jobvite', kind: 'ats', region: 'world', status: 'recorded', hosts: ['jobvite.com'], company: (h, path) => after('careers')(h, path) ?? path[0] },
  { id: 'oracle', name: 'Oracle Recruiting', kind: 'ats', region: 'world', status: 'recorded', hosts: ['oraclecloud.com'] },
  byHost({ id: 'zoho', name: 'Zoho Recruit', kind: 'ats', region: 'world', status: 'recorded', hosts: ['zohorecruit.com', 'zohorecruit.eu', 'zohorecruit.in', 'zohorecruit.com.au', 'zohorecruit.com.cn'] }),
  byHost({ id: 'breezy', name: 'Breezy', kind: 'ats', region: 'world', status: 'recorded', hosts: ['breezy.hr'] }),
  { id: 'gem', name: 'Gem', kind: 'ats', region: 'world', status: 'recorded', hosts: ['jobs.gem.com'], company: fromPath() },
  { id: 'manatal', name: 'Manatal', kind: 'ats', region: 'world', status: 'recorded', hosts: ['careers-page.com'], company: fromPath() },
  byHost({ id: 'pinpoint', name: 'Pinpoint', kind: 'ats', region: 'world', status: 'recorded', hosts: ['pinpointhq.com'] }),
  byHost({ id: 'recruitee', name: 'Recruitee', kind: 'ats', region: 'world', status: 'recorded', hosts: ['recruitee.com'] }),
  byHost({ id: 'teamtailor', name: 'Teamtailor', kind: 'ats', region: 'world', status: 'recorded', hosts: ['teamtailor.com'] }),
  // ---- rules of its own, never tried on a real page ----
  { id: 'successfactors', name: 'SuccessFactors', kind: 'ats', region: 'world', status: 'adapted', hosts: ['successfactors.com', 'successfactors.eu', 'successfactors.cn', 'sapsf.com', 'sapsf.eu', 'sapsf.cn'], company: fromQuery('company') },
  { id: 'smartrecruiters', name: 'SmartRecruiters', kind: 'ats', region: 'world', status: 'adapted', hosts: ['smartrecruiters.com'], company: fromPath() },
  { id: 'pageup', name: 'PageUp', kind: 'ats', region: 'world', status: 'adapted', hosts: ['pageuppeople.com'] },
  // ---- known by address only ----
  {
    id: 'icims', name: 'iCIMS', kind: 'ats', region: 'world', status: 'general', hosts: ['icims.com'],
    // careers-acme.icims.com, uk-careers-acme.icims.com
    company: (host) => fromHost(['icims.com'])(host)?.replace(/^(?:[a-z]{2,6}-)?(?:careers?|jobs?|external|internal|campus|university|early-careers)-/i, ''),
  },
  { id: 'taleo', name: 'Taleo', kind: 'ats', region: 'world', status: 'general', hosts: ['taleo.net'], company: (host, _p, query) => (host.includes('.tbe.') ? (query.get('org') ?? undefined) : fromHost(['taleo.net'])(host)) },
  byHost({ id: 'avature', name: 'Avature', kind: 'ats', region: 'world', status: 'general', hosts: ['avature.net', 'avature.cn'] }),
  { id: 'dayforce', name: 'Dayforce', kind: 'ats', region: 'world', status: 'general', hosts: ['dayforcehcm.com'], company: (_h, path) => path.find((p) => !LOCALE.test(p) && !/^candidateportal$/i.test(p)) },
  { id: 'ukg', name: 'UKG (UltiPro)', kind: 'ats', region: 'world', status: 'general', hosts: ['ultipro.com', 'ultipro.ca', 'ukg.net'] },
  byHost({ id: 'eightfold', name: 'Eightfold', kind: 'ats', region: 'world', status: 'general', hosts: ['eightfold.ai'] }),
  { id: 'phenom', name: 'Phenom', kind: 'ats', region: 'world', status: 'general', hosts: ['phenompeople.com', 'phenom.com'] },
  { id: 'brassring', name: 'BrassRing', kind: 'ats', region: 'world', status: 'general', hosts: ['brassring.com'] },
  byHost({ id: 'cornerstone', name: 'Cornerstone', kind: 'ats', region: 'world', status: 'general', hosts: ['csod.com'] }),
  { id: 'adp', name: 'ADP', kind: 'ats', region: 'world', status: 'general', hosts: ['adp.com'], company: (host, path) => (host === 'myjobs.adp.com' ? path[0] : undefined) },
  { id: 'paylocity', name: 'Paylocity', kind: 'ats', region: 'world', status: 'general', hosts: ['paylocity.com'] },
  { id: 'paycom', name: 'Paycom', kind: 'ats', region: 'world', status: 'general', hosts: ['paycomonline.net'] },
  { id: 'paycor', name: 'Paycor', kind: 'ats', region: 'world', status: 'general', hosts: ['recruitingbypaycor.com'] },
  byHost({ id: 'elmo', name: 'ELMO', kind: 'ats', region: 'world', status: 'general', hosts: ['elmotalent.com.au', 'elmotalent.co.nz'] }),
  byHost({ id: 'expr3ss', name: 'Expr3ss!', kind: 'ats', region: 'world', status: 'general', hosts: ['expr3ss.com'] }),
  { id: 'livehire', name: 'LiveHire', kind: 'ats', region: 'world', status: 'general', hosts: ['livehire.com'] },
  { id: 'jobadder', name: 'JobAdder', kind: 'ats', region: 'world', status: 'general', hosts: ['jobadder.com'] },
  { id: 'comeet', name: 'Comeet', kind: 'ats', region: 'world', status: 'general', hosts: ['comeet.com', 'comeet.co'], company: after('jobs') },
  byHost({ id: 'softgarden', name: 'softgarden', kind: 'ats', region: 'world', status: 'general', hosts: ['softgarden.io'] }),
  { id: 'join', name: 'JOIN', kind: 'ats', region: 'world', status: 'general', hosts: ['join.com'], company: after('companies') },
  byHost({ id: 'hibob', name: 'HiBob', kind: 'ats', region: 'world', status: 'general', hosts: ['careers.hibob.com'] }),
  byHost({ id: 'clearcompany', name: 'ClearCompany', kind: 'ats', region: 'world', status: 'general', hosts: ['clearcompany.com'] }),
  byHost({ id: 'freshteam', name: 'Freshteam', kind: 'ats', region: 'world', status: 'general', hosts: ['freshteam.com'] }),
  byHost({ id: 'homerun', name: 'Homerun', kind: 'ats', region: 'world', status: 'general', hosts: ['homerun.co'] }),
  byHost({ id: 'factorial', name: 'Factorial', kind: 'ats', region: 'world', status: 'general', hosts: ['factorialhr.com'] }),
  { id: 'seek', name: 'SEEK', kind: 'board', region: 'world', status: 'general', hosts: ['seek.com.au', 'seek.co.nz', 'seek.com'] },
  { id: 'linkedin', name: 'LinkedIn', nameZh: '领英', kind: 'board', region: 'world', status: 'general', hosts: ['linkedin.com', 'linkedin.cn'] },
  { id: 'indeed', name: 'Indeed', kind: 'board', region: 'world', status: 'general', hosts: ['indeed.com', 'indeed.co.uk'] },
  { id: 'gradconnection', name: 'GradConnection', kind: 'board', region: 'world', status: 'general', hosts: ['gradconnection.com'] },
  { id: 'prosple', name: 'Prosple', kind: 'board', region: 'world', status: 'general', hosts: ['prosple.com'] },
];

const parse = (address: string): URL | null => {
  try {
    return new URL(address.includes('://') ? address : `https://${address}`);
  } catch {
    return null;
  }
};

/** The system an address belongs to; a bare host will do. */
export function systemOf(address: string): RecruitmentSystem | null {
  const url = parse(address);
  if (!url) return null;
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  return RECRUITMENT_SYSTEMS.find((s) => s.hosts.some((h) => host === h || host.endsWith(`.${h}`))) ?? null;
}

export const systemName = (system: RecruitmentSystem, language: 'zh' | 'en'): string => (language === 'zh' ? (system.nameZh ?? system.name) : system.name);

const MADE_UP_ID = /^(?:\d+|[0-9a-f]{8}-[0-9a-f-]{20,}|[0-9a-f]{16,}|SU[0-9a-f]{12,})$/i;

/** acme-corp out of jobs.lever.co/acme-corp/…, as "acme corp". '' when the address does not say. */
export function companyFromAddress(address: string): string {
  const url = parse(address);
  const system = url ? systemOf(url.href) : null;
  if (!url || !system?.company) return '';
  const path = url.pathname.split('/').filter(Boolean).map((p) => {
    try {
      return decodeURIComponent(p);
    } catch {
      return p;
    }
  });
  const raw = system.company(url.hostname.toLowerCase(), path, url.searchParams)?.trim() ?? '';
  if (!raw || raw.length > 60 || MADE_UP_ID.test(raw) || NOT_A_COMPANY.test(raw)) return '';
  return raw.replace(/[-_+]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim();
}
