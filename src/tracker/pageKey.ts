// When two addresses are the same application. The part after # is only a place on the page, except on sites that keep
// their whole address there (Moka's …/acme/123#/job/9f2c…): then the job named in it tells one from another, and the
// steps after it (/apply) do not. Pure.

const ROUTE = /^#!?\//;
const JOB_SEGMENT = /^(?:jobs?|jobdetails?|job-?(?:detail|view|info|post(?:ing)?)s?|positions?|position-?details?|posts?|postings?|recruit(?:ment)?s?|vacanc(?:y|ies)|openings?|requisitions?|detail)$/i;
const JOB_PARAM = /^(?:job_?id|jid|position_?id|post_?id|recruit_?id|job_?ad_?id|req(?:uisition)?_?id|vacancy_?id|id)$/i;
const ID = /^(?=.*\d)[\w-]{3,80}$/;

/** The job a route after # names, as `#/job/<id>`; empty for any other. */
export function jobInRoute(hash: string): string {
  if (!ROUTE.test(hash)) return '';
  const [path = '', query = ''] = hash.replace(/^#!?/, '').split('?', 2);
  const parts = path.split('/').filter(Boolean);
  const at = parts.findIndex((p, i) => JOB_SEGMENT.test(p) && ID.test(parts[i + 1] ?? ''));
  if (at >= 0) return parts[at + 1]!;
  if (!parts.some((p) => JOB_SEGMENT.test(p) || /job|position/i.test(p))) return '';
  for (const [key, value] of new URLSearchParams(query)) if (JOB_PARAM.test(key) && ID.test(value)) return value;
  return '';
}

export function pageKey(url: string): string {
  const at = url.indexOf('#');
  if (at === -1) return url;
  const job = jobInRoute(url.slice(at));
  return job ? `${url.slice(0, at)}#job=${job}` : url.slice(0, at);
}
