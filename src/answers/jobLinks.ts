// The jobs a list page links to: search results, a company's openings, a fair's stands. Addresses and titles only, read
// when the panel asks; nothing is followed, and nothing on the page is changed.

import { jobInRoute, pageKey } from '../tracker/pageKey';

export interface JobLink {
  url: string;
  title: string;
}

export const JOB_LINKS_MAX = 60;
const URL_MAX = 600;
const TITLE_MAX = 80;
/** Fewer than this is a page about one job, with a link or two beside it. */
const LIST_FROM = 3;

const JOB_WORD = /(?:^|[/_.-])(?:jobs?|jobdetails?|job[-_]?(?:detail|view|info|ad|posting)s?|viewjob|positions?|positiondetail|careers?|vacanc(?:y|ies)|openings?|postings?|requisitions?|roles?|recruit\w*|internships?|zhaopin|zhiwei|gangwei|xiaozhao|shixi|intern|post)(?=[/_.?=-]|\d|$)/i;
const JOB_ID_KEY = /^(?:gh_jid|jobid|job_id|jid|jk|postid|positionid|position_id|currentjobid|recruitid|jobadid|jobadvertid|reqid|requisitionid|vacancyid|pid|id)$/i;
const ID_LIKE = /\d{4,}|^[0-9a-f]{8}-[0-9a-f-]{20,}$|^[0-9a-f]{16,}$|^(?:[A-Za-z0-9]+-){3,}[A-Za-z0-9]+$|^(?:R|JR|REQ)-?\d{3,}/i;
/** Steps and lists around jobs, not a job. */
const NOT_A_JOB = /\/(?:apply|application|login|log-?in|sign-?in|sign-?up|register|share|search|saved?|alerts?|talent-?(?:community|network)|privacy|terms|faq|help|blog|news|collections?|categor(?:y|ies)|companies)(?:[/.?]|$)/i;
/** Says who sent the reader, never which job. */
const TRACKING = /^(?:utm_\w+|trk\w*|trackingid|refid|ref|ebp|src|source|from|position|pagenum|spm|sessionid|lipi|origin|originaltrackingid|recommendedflavor|type|tracestr)$/i;
/** What a button says; the job's name is then in the row around it. */
const BUTTON_WORDS = /^(?:(?:立即|马上|我要)?(?:投递|申请|应聘)(?:简历|职位|该职位)?|(?:查看|了解)(?:详情|更多|职位)?|详情|更多|收藏|分享|apply(?: now)?|quick apply|easy apply|view(?: (?:job|details|role|more))?|details|learn more|read more|see more|more(?: info)?|save(?: job)?)[\s>›»→]*$/i;

const oneLine = (text: string): string => text.replace(/\s+/g, ' ').trim();
const cut = (text: string): string => (text.length <= TITLE_MAX ? text : text.slice(0, TITLE_MAX).replace(/[\ud800-\udbff]$/, '').trimEnd());

function jobUrl(href: string, base: string): URL | null {
  let url: URL;
  try {
    url = new URL(href, base);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(url.protocol) || NOT_A_JOB.test(url.pathname)) return null;
  const inRoute = jobInRoute(url.hash);
  // Another view of a site that keeps its address after #: its list, its log-in.
  if (/^#!?\//.test(url.hash) && (!inRoute || NOT_A_JOB.test(url.hash))) return null;
  const path = decodeSafe(url.pathname);
  const hasId = path.split('/').some((p) => ID_LIKE.test(p.replace(/\.\w{2,5}$/, ''))) || [...url.searchParams].some(([k, v]) => JOB_ID_KEY.test(k) && v.length >= 3);
  if (!inRoute && (!hasId || !(JOB_WORD.test(path) || JOB_WORD.test(url.hostname) || [...url.searchParams.keys()].some((k) => /job|position|jk/i.test(k))))) return null;
  for (const key of [...url.searchParams.keys()]) if (TRACKING.test(key)) url.searchParams.delete(key);
  if (!inRoute) url.hash = '';
  return url.href.length <= URL_MAX ? url : null;
}

function decodeSafe(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** The job's name: a heading inside the link, else its first line, else the heading of the row it stands in. */
function titleOf(a: HTMLAnchorElement): string {
  const named = (root: Element): string => {
    const el = root.querySelector('h1, h2, h3, h4, h5, [class*="title" i], [class*="name" i]');
    return oneLine(el?.textContent ?? '');
  };
  const good = (s: string) => s.length >= 2 && s.length <= 160 && !BUTTON_WORDS.test(s) && /\p{L}/u.test(s);
  const inner = named(a);
  if (good(inner)) return inner;
  const lines = (a.innerText ?? a.textContent ?? '').split('\n').map(oneLine).filter(Boolean);
  const first = lines.find(good);
  if (first) return first;
  const said = oneLine(a.getAttribute('aria-label') ?? a.title ?? '');
  if (good(said)) return said;
  const row = a.closest('li, tr, article, [class*="item" i], [class*="card" i]');
  const around = row ? named(row) : '';
  return good(around) ? around : '';
}

export function readJobLinks(doc: Document): JobLink[] {
  const base = doc.baseURI;
  const here = pageKey(doc.location?.href ?? base);
  const found = new Map<string, JobLink>();
  for (const a of Array.from(doc.querySelectorAll<HTMLAnchorElement>('a[href]')).slice(0, 3000)) {
    if (a.closest('nav, footer, header')) continue;
    const url = jobUrl(a.getAttribute('href') ?? '', base);
    if (!url) continue;
    const key = pageKey(url.href);
    if (key === here || found.get(key)?.title) continue;
    const title = titleOf(a);
    // A row's picture may link to the job before its name does.
    found.set(key, { url: url.href, title: cut(title) });
    if (found.size > JOB_LINKS_MAX * 2) break;
  }
  const list = [...found.values()].filter((l) => l.title).slice(0, JOB_LINKS_MAX);
  return list.length >= LIST_FROM ? list : [];
}
