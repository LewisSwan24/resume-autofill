// A job that takes applications by e-mail: where to send it, and the subject and file name it asks for
// ("邮件标题：姓名+学校+应聘岗位"), written with the resume's own words. Sending it is the applicant's. Pure.
import { langOf } from '../answers/draft';
import { uploadName } from '../fill/uploadName';
import type { Resume } from '../schema';
import { resumeFullName } from '../templates/presets';

export interface EmailAsked {
  to: string;
  /** The order asked for, as `{{name}}+{{school}}`; empty when the job does not say. */
  subject: string;
  file: string;
  /** Its words, to check against. */
  said: string;
}

const EMAIL = /[A-Za-z0-9][A-Za-z0-9._%+-]*@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
const ASKS = /投递|发送|发至|发到|投至|邮箱|简历|应聘|send|apply|application|resume|\bcv\b|submit|e-?mail/i;
/** Written for something else: questions, help with a disability, complaints. */
const NOT_FOR_THIS = /咨询|投诉|举报|客服|accommodat|accessib|adjustment|privacy|support@|noreply|no-reply|unsubscribe/i;
const AROUND = 60;

const SUBJECT = /(?:邮件(?:的)?(?:标题|主题|名称)|主题(?:栏)?|标题|subject(?:\s+line)?)(?:请)?(?:格式|命名|注明|写明|统一|为|is|with|as|to)*\s*[:：为是]?\s*[“"'【「『]?([^\n。；;“”"'】」』]{3,80})/i;
const FILE = /(?:(?:简历|附件|文件)(?:文件)?(?:请)?(?:的)?(?:以|按)?(?:命名|名称|文件名)(?:方式|格式|规则)?(?:为|是)?|(?:file|resume|cv)\s+name[d]?(?:\s+as)?)\s*[:：为是]?\s*[“"'【「『]?([^\n。；;“”"'】」』]{3,80})/i;

const PARTS: readonly [RegExp, string][] = [
  [/(?:应聘|申请|求职|意向|投递|目标)?(?:的)?(?:岗位|职位|职务)(?:名称|意向)?|(?:job|position|role)\s*(?:title|name)?|应聘方向/gi, '{{role}}'],
  [/(?:本人|您的|你的|候选人)?(?:中文)?姓名|名字|(?:your\s+)?(?:full\s+)?name/gi, '{{name}}'],
  [/(?:毕业|所在|最高学历|本科)?(?:院校|学校|高校)(?:名称)?|(?:university|school)/gi, '{{school}}'],
  [/(?:所学|就读)?专业|\bmajor\b/gi, '{{major}}'],
  [/(?:最高)?学历|学位|\bdegree\b/gi, '{{degree}}'],
  [/(?:联系|手机|移动)?(?:电话|号码|手机)(?:号码?)?|\bphone(?:\s+number)?\b/gi, '{{phone}}'],
];

/** "姓名+学校+岗位" as a pattern. Null unless it names one thing at least that a resume knows. */
export function patternOf(words: string): string | null {
  let out = words.trim().replace(/[，,、]?\s*(?:例如|例|如|e\.g\.).*$/i, '').replace(/(?:的)?(?:格式|形式|方式)?(?:命名|发送|投递)?$/, '');
  for (const [re, token] of PARTS) out = out.replace(re, (m, ...rest) => (insideToken(String(rest[rest.length - 1] ?? ''), Number(rest[rest.length - 2] ?? 0)) ? m : token));
  return /\{\{/.test(out) ? out.replace(/\s+/g, ' ').trim() : null;
}
/** The match is part of a token put in just before: "name" in `{{name}}`. */
const insideToken = (text: string, at: number): boolean => /\{\{[a-z]*$/.test(text.slice(0, at));

export function emailAsked(text: string): EmailAsked | null {
  const plain = text.normalize('NFKC');
  let best: { to: string; at: number; score: number } | null = null;
  for (const m of plain.matchAll(EMAIL)) {
    const near = plain.slice(Math.max(0, m.index - AROUND), m.index + m[0].length + AROUND / 2);
    if (NOT_FOR_THIS.test(near.slice(0, AROUND)) || NOT_FOR_THIS.test(m[0]) || !ASKS.test(near.replace(m[0], ' '))) continue;
    const score = (/简历|投递|resume|\bcv\b|apply/i.test(near) ? 2 : 0) + (/^(?:hr|job|jobs|career|careers|recruit|talent|zhaopin|hire|campus)/i.test(m[0]) ? 1 : 0);
    if (!best || score > best.score) best = { to: m[0].replace(/\.$/, ''), at: m.index, score };
  }
  if (!best) return null;
  // The subject is said close to the address.
  const around = plain.slice(Math.max(0, best.at - 400), best.at + 600);
  const subject = SUBJECT.exec(around)?.[1] ?? '';
  const file = FILE.exec(around)?.[1] ?? '';
  return { to: best.to, subject: patternOf(subject) ?? '', file: patternOf(file) ?? '', said: (subject || file).trim() };
}

export interface EmailDraft {
  to: string;
  subject: string;
  body: string;
  /** What the attached resume should be called, without its extension. */
  file: string;
}

export function draftEmail(asked: EmailAsked, resume: Resume, job: { company: string; position: string }, letter: string): EmailDraft {
  const zh = langOf(resume) === 'zh';
  // The job's own title before what the resume is made for.
  const own: Resume = job.position ? { ...resume, jobIntention: { ...resume.jobIntention, positions: [job.position] }, variantMeta: undefined } : resume;
  const name = resumeFullName(resume);
  const usual = zh ? '应聘{{role}}-{{name}}-{{school}}' : 'Application for {{role}} - {{name}}';
  const file = uploadName(asked.file || asked.subject || (zh ? '{{name}}-{{school}}-{{role}}' : '{{name}} - {{role}}'), own);
  // A subject may hold a slash or a colon, which a file name may not.
  const subject = uploadName(asked.subject || usual, own);
  const role = job.position || (zh ? '贵公司的岗位' : 'the role');
  const { phone, email } = resume.contact;
  const short = zh
    ? ['您好！', `我应聘${job.company ? `${job.company}的` : ''}${role}${job.position ? '岗位' : ''}，简历见附件。期待您的回复。`, [name, phone, email].filter(Boolean).join('\n')]
    : ['Dear Hiring Manager,', `I would like to apply for ${role}${job.company ? ` at ${job.company}` : ''}. My resume is attached. I look forward to hearing from you.`, ['Kind regards,', name, phone, email].filter(Boolean).join('\n')];
  return { to: asked.to, subject, body: letter.trim() || short.filter(Boolean).join('\n\n'), file };
}
