// Labels that say which of several: 第二志愿, Second preference, 本科院校, Master's degree GPA, 第一学历. Two such boxes
// side by side ask for two answers, and each is that one or nothing. Pure.

import { relativeAsked, whoseSection } from './relativeAsked';

/** Which choice a label asks for, counted from 1. 0 when it does not say. */
export function choiceAsked(label: string): number {
  const m = /第([一二三四五1-5])(?:志愿|意向|期望|选择|个)|备选|\b(first|second|third|1st|2nd|3rd)\s+(?:choice|preference|preferred)|\b(?:choice|preference)\s*#?([1-5])\b/i.exec(label);
  if (!m) return 0;
  if (m[1]) return '一二三四五'.indexOf(m[1]) + 1 || Number(m[1]);
  if (m[3]) return Number(m[3]);
  return m[2] ? { first: 1, '1st': 1, second: 2, '2nd': 2, third: 3, '3rd': 3 }[m[2].toLowerCase()]! : 2;
}

export type LevelAsked = 'high_school' | 'associate' | 'bachelor' | 'master' | 'phd' | 'first' | 'second';

const LEVELS: readonly [LevelAsked, RegExp][] = [
  ['phd', /^(?:博士(?:研究生)?|(?:ph\.?d|doctoral|doctorate))/i],
  ['master', /^(?:硕士(?:研究生)?|研究生|(?:master'?s?|masters'|postgraduate))/i],
  ['bachelor', /^(?:本科|学士|大学本科|(?:bachelor'?s?|undergraduate))/i],
  ['associate', /^(?:大专|专科|高职|associate)/i],
  ['high_school', /^(?:高中|中学|(?:high school|secondary school|year 12))/i],
  ['first', /^(?:第一学历|全日制第一学历)/],
  ['second', /^第二学历/],
];
/** What of the schooling is asked, right after its level. 本科/硕士/博士 and 本科及以上 list levels and name none. */
const OF_IT = /^\s*(?:阶段)?(?:的)?\s*(?:$|院校|学校|毕业|就读|所在|所学|专业|学院|入学|开始|结束|起止|成绩|绩点|gpa|平均|排名|学历|学位|名称|期间|导师|论文|主修|课程|(?:degree|level|studies|education)?\s*(?:university|institution|school|college|name|major|field|subject|gpa|wam|grade|result|start|end|graduat|completion|completed|from|to\b|date|year|rank|thesis|course|$))/i;

export function levelAsked(label: string): LevelAsked | null {
  const text = label.normalize('NFKC').replace(/[’]/g, "'").replace(/^\s*\d{1,2}[.、)]\s*/, '').replace(/[*＊:：]\s*$/, '').trim();
  for (const [level, re] of LEVELS) {
    const m = re.exec(text);
    if (m) return OF_IT.test(text.slice(m[0].length)) ? level : null;
  }
  return null;
}

const OF_THE_SECTION = /^(?:阶段|教育|学习|学历|学位|经历|信息|背景|情况|degree|studies|study|education|level|qualification|details|information|[()\s])*$/i;

/** 本科教育 and 硕士教育, "Bachelor's degree" and "Master's degree" as headings: every box under one is about that schooling. */
export function sectionLevel(title: string | null | undefined): LevelAsked | null {
  if (!title) return null;
  const text = title.normalize('NFKC').replace(/[’]/g, "'").replace(/^\s*(?:\d{1,2}|[一二三四五六七八九十]{1,2})[.、)]\s*/, '').replace(/[*:]\s*$/, '').trim();
  for (const [level, re] of LEVELS) {
    const m = re.exec(text);
    if (m) return OF_THE_SECTION.test(text.slice(m[0].length)) ? level : null;
  }
  return null;
}

/** 全日制教育 beside 在职教育, the two halves of an official form: only schooling of that kind. */
export function studyModeAsked(label: string): 'full_time' | 'part_time' | null {
  const m = /^\s*(?:最高)?(全日制|在职|非全日制)(?:教育|学历|学位|毕业|最高)/.exec(label.normalize('NFKC'));
  return m ? (m[1] === '全日制' ? 'full_time' : 'part_time') : null;
}

/** GPA/满分: a box for the grade and its scale together. */
export const GRADE_AND_SCALE = /(?:gpa|绩点|成绩)\s*[/／]\s*(?:满分|总分|scale|maximum)|(?:gpa|绩点)\s*(?:及|和|与)\s*满分/i;

/** What tells two boxes of one field apart, or nothing. */
export function whichAsked(fieldKey: string, label: string, title?: string | null): string {
  if (fieldKey === 'jobIntention.cities' || fieldKey === 'jobIntention.positions') return choiceAsked(label) > 1 ? String(choiceAsked(label)) : '';
  if (fieldKey.startsWith('family.')) return relativeAsked(label, title)?.who ?? whoseSection(title) ?? '';
  if (fieldKey.startsWith('education.')) return levelAsked(label) ?? studyModeAsked(label) ?? '';
  return '';
}
