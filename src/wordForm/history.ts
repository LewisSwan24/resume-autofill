// A list that wants schools and jobs together, in the order they came: 学习工作经历 with 在何单位学习或工作 for a column. A
// page has these as two lists; on paper they are one, so the lines are put together here. Only what the resume holds.
import { orderAsked } from '../engine/entryOrder';
import type { Resume } from '../schema';
import { word } from '../templates/document';

type Column = 'span' | 'from' | 'to' | 'place' | 'role' | 'degree' | null;

const BOTH = /(?:学习|求学|学校|院校|教育).{0,6}(?:工作|单位|公司|任职)|(?:工作|单位|公司|任职).{0,6}(?:学习|求学|学校|院校|教育)|(?:school|education|study|universit|college|institution).{0,12}(?:employ|work|compan|organi[sz]ation)|(?:employ|work|compan|organi[sz]ation).{0,12}(?:school|education|study|universit|college|institution)/i;
/** 主要简历 is both by its name; 工作简历 is not. */
const WHOLE = /^(?:主要|个人|本人)?简历|^(?:主要|个人|本人)经历/;
const PLACE = /单位|学校|院校|公司|何地|机构|school|employer|company|organi[sz]ation|institution/i;

function columnOf(head: string): Column {
  if (BOTH.test(head) && !/起止|时间|年月/.test(head)) return 'place';
  if (/起止|起讫|至.*(?:年|月)|^(?:时间|年月|日期|时间段)$|^(?:period|dates?)\b/i.test(head)) return 'span';
  if (/^(?:开始|起始|自|from|start)/i.test(head)) return 'from';
  if (/^(?:结束|终止|截止|至|to$|until|end|finish)/i.test(head)) return 'to';
  if (/证明|备注|电话|联系|原因|remark|refer|reason|phone/i.test(head)) return null;
  if (/职务|职位|岗位|专业|任何职|身份|position|title|role|course|major/i.test(head)) return 'role';
  if (/^(?:学历|学位|学历\/学位)$|^(?:degree|qualification)s?$/i.test(head)) return 'degree';
  return PLACE.test(head) ? 'place' : null;
}

/** What goes in each cell of the list, line by line. Null when it is not such a list, or the order would be a guess. */
export function historyRows(heads: readonly string[], part: string | null, count: number, resume: Resume): { lines: string[][]; more: number } | null {
  const columns = heads.map(columnOf);
  const place = columns.indexOf('place');
  if (place < 0 || columns.indexOf('place', place + 1) >= 0 || (!columns.includes('span') && !columns.includes('from'))) return null;
  const about = part ?? '';
  const generic = /^(?:所在|就读|工作)?(?:单位|机构)(?:名称)?$|何地|何单位|^(?:organi[sz]ation|institution)$/i.test(heads[place]!);
  if (!BOTH.test(heads[place]!) && !(generic && (BOTH.test(about) || WHOLE.test(about)))) return null;
  const all = `${about} ${heads.join(' ')}`;
  // Where it is to begin at a school the resume does not have, the first lines are not known.
  if (/小学|初中/.test(all)) return null;
  const gap = /高中|中学/.test(all) && !resume.education.some((e) => e.degree === 'high_school') ? 1 : 0;

  const zh = resume.locale === 'zh-CN';
  const month = (day: string | null): string => (day ? day.slice(0, 7).replace('-', '.') : '');
  const onlyPost = !/专业|course|major/i.test(heads[columns.indexOf('role')] ?? '');
  const entries = [
    ...resume.education.map((e) => ({
      from: e.startDate, to: e.endDate, current: e.current, place: (zh ? e.school : e.schoolEn || e.school) || e.schoolEn,
      role: onlyPost ? (zh ? '学生' : 'Student') : e.major, degree: e.degree ? word('degree', e.degree, zh) : '',
    })),
    ...resume.work.map((w) => ({ from: w.startDate, to: w.endDate, current: w.current, place: w.company, role: w.position, degree: '' })),
  ].filter((e) => e.place.trim());
  if (entries.length === 0 || resume.work.length === 0 || resume.education.length === 0 || entries.some((e) => !e.from)) return null;
  entries.sort((a, b) => a.from.localeCompare(b.from) || (a.to ?? '9').localeCompare(b.to ?? '9'));
  // A Chinese form is read from the first school on, an English one from now back, unless it says otherwise.
  const back = (orderAsked(all) ?? (/[\u4e00-\u9fff]/.test(all) ? 'oldest' : 'recent')) === 'recent';
  // With fewer lines than entries the latest ones matter most.
  const room = Math.max(0, count - gap);
  const kept = entries.slice(-room || entries.length);
  if (room === 0) return null;
  if (back) kept.reverse();
  const now = zh ? '至今' : 'present';
  const lines = kept.map((e) => columns.map((c) => {
    const to = e.current ? now : month(e.to);
    return c === 'span' ? (to ? `${month(e.from)}-${to}` : month(e.from)) : c === 'from' ? month(e.from) : c === 'to' ? to : c === null ? '' : e[c];
  }));
  const blank = Array.from({ length: gap }, () => heads.map(() => ''));
  return { lines: back ? [...lines, ...blank] : [...blank, ...lines], more: entries.length - kept.length };
}
