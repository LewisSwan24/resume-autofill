// Several jobs passed on in one message, as job groups share them: a line or a few lines for each, with its link. Made into
// the rows of a table, so that they are looked over and added the way a spreadsheet is. Pure.
import { readJobPost } from './jobPost';

export interface ListedJobs {
  rows: string[][];
  links: (string | undefined)[][];
}

const LINK = /https?:\/\/[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]+/g;
const HAN = /\p{Script=Han}/u;
/** Lines that go on about the job above them. */
const GOES_ON = /^(?:截止|截至|ddl|deadline|clos(?:es|ing)|内推码|推荐码|邀请码|内推链接|岗位|职位|地点|城市|工作地|base|要求|面向|对象|备注|薪资|待遇|投递|网申|申请|链接|流程|笔试|福利|届别|时间|code|referral|location|salary|apply|role|position|notes?)/i;
/** What a message says around its list, and no employer. */
const NOT_A_JOB = /更多(?:岗位|信息|机会|内推)|汇总|群(?:号|聊|二维码)|公众号|小程序|关注|点击(?:查看|这里)|more (?:jobs|roles)|join (?:our|the) (?:group|channel)|follow us|unsubscribe/i;
const MARK = /^(?:[\s\p{Extended_Pictographic}\uFE0F\u200D*•·▪◆●■★☆✅➤►>\-–—]+|[(（]?\d{1,3}\s*[.、．)）]\s*(?!\d)|[①-⑳]\s*|[一二三四五六七八九十]{1,3}\s*、\s*)+/u;
const AROUND_A_NAME = /(?:20)?\d{2}\s*届|20\d{2}\s*年?|校园招聘|社会招聘|校招|社招|秋招|春招|补录|提前批|正式批|实习生?招聘|暑期实习|日常实习|招聘|内推|网申|官网|投递|链接|入口|地址|正式启动|启动|开启|开放|已开|热招|急招|\b(?:careers?|jobs?|hiring|graduate program(?:me)?|internships?|apply(?: here| now)?|link)\b/gi;
const CODE = /(?:内推码|推荐码|邀请码|referral code)\s*(?:是|为)?\s*[:：]?\s*([A-Za-z0-9]{3,20})(?![A-Za-z0-9])/i;

const linksOf = (text: string): string[] => (text.match(LINK) ?? []).map((u) => u.replace(/[).,;:!?'\]]+$/, ''));
const bare = (line: string): string => line.replace(MARK, '').trim();

/** The lines of each job. Blank lines part them where every part has a link of its own; else a new name after a link does. */
function partsOf(text: string): string[][] {
  const paragraphs = text.split(/\n\s*\n/).map((p) => p.split('\n').map((l) => l.trim()).filter(Boolean));
  const linked = paragraphs.filter((p) => linksOf(p.join('\n')).length > 0);
  if (linked.length >= 2 && linked.every((p) => linksOf(p.join('\n')).length === 1)) return linked;
  const out: string[][] = [];
  for (const line of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const open = out[out.length - 1];
    const has = open ? linksOf(open.join('\n')).length > 0 : false;
    const goesOn = GOES_ON.test(bare(line));
    if (open && (!has || (goesOn && linksOf(line).length === 0))) open.push(line);
    else out.push([line]);
  }
  return out.filter((p) => linksOf(p.join('\n')).length > 0);
}

/** 蓝鲸科技2027届校招：https://… gives 蓝鲸科技. */
function nameOf(lines: readonly string[]): string {
  for (const line of lines) {
    const said = bare(line.replace(LINK, ' '));
    if (!said || GOES_ON.test(said)) continue;
    const bracket = /^[【[]([^】\]]{2,30})[】\]]/.exec(said)?.[1];
    const first = (bracket ?? said.split(/\s*[:：|｜]\s*|\s+[-–—]\s+|\s{2,}|[,，。;；(（]/)[0]!).replace(AROUND_A_NAME, ' ').replace(/\s+/g, ' ').replace(/^[\s\-–—&、]+|[\s\-–—&、]+$/g, '');
    if (first.length >= 2 && first.length <= 40) return first;
  }
  return '';
}

const GREETING = /^(?:大家|同学|各位|家人们|hi\b|hey\b|hello\b|dear\b)|汇总|(?:今日|本周|最新)[^:：]{0,12}(?:校招|岗位|招聘|更新)|(?:this|today's|new)\b.{0,30}\b(?:roles|jobs|week)\b.{0,12}$/i;
const CITY = /^(?:(?:北京|上海|广州|深圳|杭州|南京|苏州|无锡|成都|武汉|西安|重庆|天津|长沙|厦门|福州|合肥|青岛|济南|宁波|郑州|大连|沈阳|珠海|东莞|佛山|香港|全国|远程)市?(?:[/、,，\s]|$))+/;
const EN_CITY = /^(.*\S)\s*,\s*(Sydney|Melbourne|Brisbane|Perth|Adelaide|Canberra|Hobart|Darwin|Auckland|Wellington|Singapore|London|Hong Kong)$/;

/** Null for a text with fewer than two jobs in it. `today` is a local day. */
export function readJobList(raw: string, today: string): ListedJobs | null {
  const text = raw.replace(/\r\n?/g, '\n').trim();
  if (new Set(linksOf(text)).size < 2) return null;
  const jobs = partsOf(text).flatMap((lines) => {
    // The greeting over the first job stays out of it.
    const own = lines.filter((l) => linksOf(l).length > 0 || !GREETING.test(bare(l)));
    if (own.length === 1 && NOT_A_JOB.test(bare(own[0]!.replace(LINK, ' ')))) return [];
    const whole = own.join('\n');
    const company = /(?:公司|企业|单位)(?:名称)?\s*[:：]\s*(\S[^\n,，;；|｜]{1,40})/.exec(whole)?.[1]?.trim() ?? nameOf(own);
    // The name and the links are out of it before the rest is read, or a title takes them along.
    const about = own.map((l) => bare(l.replace(LINK, ' ')).replace(company && bare(l).startsWith(company) ? company : '\n', ' ').replace(/(?:graduate program(?:me)?|internships?|careers?)(?=\s*[-–—:]|\s*$)/gi, ' ').replace(/^[\s:：|｜\-–—]+|[\s:：|｜\-–—]+$/g, '')).filter(Boolean);
    const post = readJobPost(`${about.join('\n')}\n------------`, today);
    const told = /(?:岗位|职位)(?:名称)?\s*[:：]\s*([^\n]{2,80})/.exec(about.join('\n'))?.[1]?.trim();
    // 青石网络｜产品经理、后端开发｜上海/杭州.
    const cells = about.flatMap((l) => (/[|｜]/.test(l) ? l.split(/\s*[|｜]\s*/) : [])).filter(Boolean);
    const place = cells.find((c) => CITY.test(c));
    const jobCell = cells.find((c) => c !== place && post?.position && c.includes(post.position));
    const beside = EN_CITY.exec(post?.position ?? '');
    const rest = about.filter((l) => GOES_ON.test(l) && !/^\S{0,4}(?:链接|入口|网申|投递|申请|地址|link|apply(?: here| now)?)$/i.test(l) && !/^(?:截止|截至|ddl|deadline|clos|内推码|推荐码|邀请码|岗位|职位|地点|城市|工作地|base|薪资|position|role|location|salary)/i.test(l));
    return [
      {
        company,
        position: (told ?? jobCell ?? beside?.[1] ?? post?.position ?? '').slice(0, 80),
        city: post?.city || place || beside?.[2] || '',
        salary: post?.salary ?? '',
        deadline: post?.deadline ? `${post.deadline.date}${post.deadline.time ? ` ${post.deadline.time}` : ''}` : '',
        code: CODE.exec(whole)?.[1] ?? '',
        url: linksOf(whole)[0]!,
        rest: rest.join('\n'),
      },
    ];
  });
  if (jobs.length < 2) return null;
  const head = HAN.test(text) ? ['公司', '岗位', '城市', '薪资', '截止日期', '内推码', '链接', '备注'] : ['Company', 'Position', 'City', 'Salary', 'Deadline', 'Referral code', 'Link', 'Notes'];
  const rows = jobs.map((j) => [j.company, j.position, j.city, j.salary, j.deadline, j.code, j.url, j.rest]);
  // A column nobody filled is no column.
  const used = head.map((_, i) => i).filter((i) => i === 0 || i === 6 || rows.some((r) => r[i]));
  return { rows: [head, ...rows].map((r) => used.map((i) => r[i]!)), links: [] };
}
