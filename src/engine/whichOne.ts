// Labels that say which of several: 第二志愿, Second preference, 本科院校, Master's degree GPA, 第一学历. Two such boxes
// side by side ask for two answers, and each is that one or nothing. Pure.

import { withoutPartNumber } from '../dictionary/sections';
import { relativeAsked, whoseSection } from './relativeAsked';

/** Which choice a label asks for, counted from 1. 0 when it does not say. */
export function choiceAsked(label: string): number {
  const m = /第([一二三四五1-5])(?:志愿|意向|期望|选择|个)|备选|\b(first|second|third|1st|2nd|3rd)\s+(?:choice|preference|preferred)|\b(?:choice|preference)\s*#?([1-5])\b/i.exec(label);
  if (!m) return 0;
  if (m[1]) return '一二三四五'.indexOf(m[1]) + 1 || Number(m[1]);
  if (m[3]) return Number(m[3]);
  return m[2] ? { first: 1, '1st': 1, second: 2, '2nd': 2, third: 3, '3rd': 3 }[m[2].toLowerCase()]! : 2;
}

/** `elsewhere`: a nursing or trade school the resume does not tell apart from the others. */
export type LevelAsked = 'elsewhere' | 'highest' | 'high_school' | 'associate' | 'bachelor' | 'master' | 'phd' | 'first' | 'second';

const LEVELS: readonly [LevelAsked, RegExp][] = [
  ['highest', /^(?:您的?|你的?)?最高(?=学历|学位|教育|文化程度)|^(?:your |what is your )?highest (?:completed )?(?:level (?=of )|(?=(?:academic |educational )?(?:education|qualification|degree|level)))/i],
  ['phd', /^(?:博士(?:研究生)?|(?:ph\.?d|doctoral|doctorate))/i],
  ['master', /^(?:硕士(?:研究生)?|研究生|(?:master'?s?|masters'|postgraduate|graduate(?= school| degree| program)))/i],
  ['bachelor', /^(?:本科|学士|大学本科|(?:bachelor'?s?|undergraduate|entry[- ]level(?= (?:degree|qualification))))/i],
  ['associate', /^(?:大专|专科|高职|associate)/i],
  ['high_school', /^(?:高中|中学|(?:a[- ]?levels?(?: or equivalent)?|gcses?(?: or equivalent)?|high school(?: diploma)?(?:\s*(?:or|\/)\s*(?:ged|equivalent))?|ged(?= )|(?:senior |upper )?secondary (?:school|education|studies|schooling)|sixth form|year 12))/i],
  ['first', /^(?:第一学历|全日制第一学历)/],
  ['second', /^第二学历/],
];
/** What of the schooling is asked, right after its level. 本科/硕士/博士 and 本科及以上 list levels and name none. */
const OF_IT = /^\s*(?:阶段)?(?:的)?\s*(?:$|综合|班级|年级|院校|学校|毕业|就读|所在|所学|专业|学院|入学|开始|结束|起止|成绩|绩点|gpa|平均|排名|学历|学位|名称|期间|导师|论文|主修|课程|(?:degree|level|studies|education|qualification)?\s*(?:board|percentage|marks|cgpa|speciali[sz]ation|university|institution|school|college|name|major|field|subject|gpa|wam|grade|result|start|end|graduat|completion|completed|from|to\b|date|year|rank|thesis|course|$))/i;

export function levelAsked(label: string): LevelAsked | null {
  // UG Degree, PG College, 12th Percentage: how Indian forms name the levels.
  const text = label.normalize('NFKC').replace(/[’]/g, "'").replace(/^\s*UG(?=\s)/, 'Undergraduate').replace(/^\s*PG(?=\s)/, 'Postgraduate').replace(/^\s*(?:10|12|X|XII)(?:th)?(?=\s+(?:standard|class|school|board|percentage|marks|year|cgpa|std))/i, 'High school').replace(/^\s*\d{1,2}[.、)]\s*/, '').replace(/[*＊:：]\s*$/, '').replace(/^(?:请问)?(?:您|你)(?:的|在)?(?=本科|学士|硕士|研究生|博士|大专|专科|高中)/, '').trim();
  for (const [level, re] of LEVELS) {
    const m = re.exec(text);
    if (m) return level === 'highest' || OF_IT.test(text.slice(m[0].length)) ? level : null;
  }
  return null;
}

const OF_THE_SECTION = /^(?:阶段|教育|学习|学历|学位|经历|信息|背景|情况|degree|studies|study|education|level|qualification|details|information|文化程度|of|academic|educational|[()\s])*$/i;

/** 本科教育 and 硕士教育, "Bachelor's degree" and "Master's degree" as headings: every box under one is about that schooling. */
export function sectionLevel(title: string | null | undefined): LevelAsked | null {
  if (!title) return null;
  // "Year 12" as a heading, whose number may be gone by now.
  if (/^\W*(?:year|grade)(?: ?1[0-3])?\W*$/i.test(title)) return 'high_school';
  const text = withoutPartNumber(title.normalize('NFKC')).replace(/[’]/g, "'").replace(/^\s*(?:\d{1,2}|[一二三四五六七八九十]{1,2})[.、)]\s*/, '').replace(/[*:]\s*$/, '')
    // 获本科学历信息, 取得硕士学位情况.
    .replace(/^\s*(?:获得?|取得|所获)(?=本科|学士|硕士|研究生|博士|大专|专科)/, '').trim();
  for (const [level, re] of LEVELS) {
    const m = re.exec(text);
    if (m) return OF_THE_SECTION.test(text.slice(m[0].length)) ? level : null;
  }
  // 学历信息（最高学历）, "Education - Bachelor's degree": the level is said after what the part is.
  const after = /^(?:学历|学位|教育|学习|就读|education|academic|qualifications?|degree)[^(\-—–:]{0,20}[(\-—–:]\s*([^()\-—–:]+?)\s*\)?$/i.exec(text)?.[1];
  return after ? sectionLevel(after) : null;
}

/** "Street number", "House no.": the number alone, with the street in a box of its own. */
export const isStreetNumber = (label: string | null | undefined): boolean => /^\W*(?:street|house|building|property) ?(?:number|no\.?|#)\W*$/i.test(label ?? '');

/** 初中, 进修, 交换经历, "Short courses", "Trade qualification": schooling of a kind the resume does not tell apart from its degrees. */
export const isOtherSchooling = (title: string | null | undefined): boolean =>
  /^\s*(?:初中|小学|幼儿园|中专|中等专业|中职|职高|职业高中|技校|技工|博士后|进修|规培|交换|交流|访学|游学|语言(?:学校|班|课程)|党校|军校|辅修|双学位|双专业|第二(?:学士)?学位|自考|自学考试|成人|成教|函授|电大|继续教育|职业教育|职业技能|师范|(?:医|法|药|护理)学?教育|会计教育|网络(?:课程|教育)|在线课程)/.test(withoutPartNumber(title ?? '')) ||
  /^\W*(?:(?:any |your |other )?(?:vocational|trade|tafe|teaching|teacher|nursing|professional|overseas|apprenticeship|industry|military)\s+(?:qualifications?|training|education|studies|study|certificates?|courses?)|(?:short|online|language|bar|bridging|foundation|continuing)\s+(?:courses?|school|education|studies|training)|certificates? and diplomas?|(?:primary|elementary|middle|junior high|intermediate|language|kindergarten)\s*schools?|honours year|(?:student )?exchange|(?:study|semester) abroad|apprenticeships?)\b/i.test(withoutPartNumber(title ?? ''));

/** "Prior tertiary study", 其他学历: schooling before the one another part of the form has asked about. */
export const isPriorSchooling = (title: string | null | undefined): boolean =>
  /^\W*(?:second (?:(?:tertiary|university|undergraduate)\s+)?(?:degree|qualification)s?(?=\W*$|\s*\()|(?:second|next)[- ]highest\s+(?:(?:academic|tertiary|level of)\s+)*(?:qualifications?|degrees?|education)|(?:prior|previous|other|past|additional)\s+(?:(?:tertiary|university|higher|academic|relevant)\s+)*(?:study|studies|education|qualifications?|degrees?)|(?:其他|其它|以前的?|之前的?|前置|次高)(?:学历|学位|教育))/i.test(withoutPartNumber(title ?? ''));

/** "Present post", 现工作情况: the job held now, or the last one. */
export const isPresentJob = (title: string | null | undefined): boolean =>
  /^\W*(?:(?:current|present|most recent|latest|last)\s+(?:or\s+(?:most recent|last)\s+)?(?:jobs?|employment|employers?|roles?|positions?|posts?)|(?:现|目前|当前|最近)(?:的|一份)?(?:工作|任职|就业)(?:经历|单位|情况|信息)?)/i.test(withoutPartNumber(title ?? ''));

/** "Previous jobs", 以往工作经历: the ones before the job another part of the form asks about. */
export const isPriorJob = (title: string | null | undefined): boolean =>
  /^\W*(?:(?:jobs?|employers?|roles?|positions?|posts?)\s+before\s+(?:that|this|last|the last)|(?:上|前)一(?:份|个|家)?(?:工作|单位|公司|任职|雇主)|(?:second|next)[- ](?:most recent|last)\s+(?:jobs?|employers?|roles?|positions?|posts?)|(?:previous|past|prior|earlier|other|former)\s+(?:\w+\s+)?(?:jobs?|employment|employers?|roles?|positions?|posts?|work|experience)|(?:以往|过往|以前|之前|此前|其他|其它)的?(?:工作|任职|就业)(?:经历|经验|单位|情况))/i.test(withoutPartNumber(title ?? ''));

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
