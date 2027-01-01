// Boxes that ask for a whole part of the resume at once, as public-sector forms do: 个人简历 as dated lines, 奖惩情况,
// 家庭主要成员. Only what the resume holds is written, and nothing when what is asked for goes further back than it does.
import { languageLine } from '../schema/languageTests';
import type { Resume } from '../schema/resume';
import { word } from '../templates/document';
import { languageOf } from './languageAsked';

const HAN = /\p{Script=Han}/u;
const month = (day: string, zh: boolean): string => (day.length < 7 ? day : zh ? day.slice(0, 7).replace('-', '.') : `${day.slice(5, 7)}/${day.slice(0, 4)}`);
const said = (parts: readonly string[], between: string): string => parts.map((p) => p.trim()).filter(Boolean).join(between);

/** 2019.09—2023.06 某大学 应用统计学 本科, earliest first. Null when a line has no start, for then the order is a guess. */
export function timelineText(resume: Resume, asked: string): string | null {
  const zh = resume.locale === 'zh-CN';
  const from = asked.normalize('NFKC');
  if (/小学/.test(from) || (/高中|中学/.test(from) && !resume.education.some((e) => e.degree === 'high_school'))) return null;
  const only = /学习经历|教育经历|求学/.test(from) && !/工作/.test(from) ? 'education' : /工作经历|工作简历/.test(from) && !/学习|教育/.test(from) ? 'work' : null;
  const rows = [
    ...(only === 'work' ? [] : resume.education.map((e) => ({ from: e.startDate, to: e.endDate, current: e.current, what: said([(zh ? e.school : e.schoolEn || e.school) || e.schoolEn, zh ? '' : word('degree', e.degree, zh), e.major, zh ? word('degree', e.degree, zh) : ''], zh ? ' ' : ', ') }))),
    ...(only === 'education' ? [] : resume.work.map((w) => ({ from: w.startDate, to: w.endDate, current: w.current, what: said([w.company, w.department, w.position], zh ? ' ' : ', ') }))),
  ].filter((r) => r.what);
  if (rows.length === 0 || rows.some((r) => !r.from)) return null;
  return rows
    .sort((a, b) => a.from.localeCompare(b.from) || (a.to ?? '9').localeCompare(b.to ?? '9'))
    .map((r) => {
      const to = r.current ? (zh ? '至今' : 'present') : month(r.to ?? '', zh);
      return `${month(r.from, zh)}${to ? `${zh ? '—' : ' - '}${to}` : ''}${zh ? '  ' : ': '}${r.what}`;
    })
    .join('\n');
}

/** Each award on its line, newest first; with none listed, the honours kept with the schools. */
/** Which awards a label is about: 竞赛经历 is no place for a scholarship. */
const COMPETITION = /竞赛|大赛|比赛|挑战赛|邀请赛|联赛|杯|奥林匹克|奥赛|黑客松|hackathon|competition|contest|olympiad|championship|challenge|\bcup\b/i;

export function awardsText(resume: Resume, asked = ''): string | null {
  const zh = resume.locale === 'zh-CN';
  const races = /竞赛|比赛|参赛/.test(asked);
  const rows = [...resume.awards].filter((a) => a.name.trim() && (!races || COMPETITION.test(a.name))).sort((a, b) => b.date.localeCompare(a.date));
  const lines = rows.map((a) => {
    const about = said([word('awardLevel', a.level, zh), a.issuer], zh ? '，' : ', ');
    return said([month(a.date, zh), `${a.name.trim()}${about ? (zh ? `（${about}）` : ` (${about})`) : ''}`], zh ? ' ' : ' ');
  });
  if (races) return lines.join('\n') || null;
  return (lines.length > 0 ? lines : resume.education.map((e) => e.honors.trim()).filter(Boolean)).join('\n') || null;
}

/** 父亲 某某 某单位 职务, a line for each. A phone number, a birthday or a political status only where the label asks for it. */
export function familyText(resume: Resume, asked: string): string | null {
  const zh = resume.locale === 'zh-CN';
  const lines = resume.family
    .filter((f) => f.name.trim())
    .map((f) =>
      said(
        [
          word('relationship', f.relationship, zh || HAN.test(asked)),
          f.name,
          /出生|年龄|生日|birth/i.test(asked) ? month(f.birthDate, zh) : '',
          /政治面貌/.test(asked) ? word('politicalStatus', f.politicalStatus, zh) : '',
          f.employer,
          f.position,
          /电话|联系方式|手机|phone|contact number/i.test(asked) ? f.phone : '',
        ],
        zh ? ' ' : ', ',
      ),
    );
  return lines.join('\n') || null;
}

/** 英语水平 in one box: the tests with their scores, or how well it is spoken. 外语水平 names the language as well. */
export function englishText(resume: Resume, asked: string): { raw: string; source: string } | null {
  const zh = resume.locale === 'zh-CN';
  const rows = resume.languages.map((l, index) => ({ l, index, code: languageOf(l) }));
  const foreign = /外语/.test(asked);
  const english = rows.filter((r) => r.code === 'en');
  // 外语水平 of someone who learnt Japanese and has no English on the resume.
  const others = rows.filter((r) => r.code !== 'zh' && r.code !== 'yue' && r.l.language.trim());
  const from = english.length > 0 ? english : foreign && others.length === 1 ? others : [];
  if (from.length === 0) return null;
  const lines = from.map((r) => languageLine({ ...r.l, language: '' })).filter(Boolean);
  const text = lines.length > 0 ? lines.join(zh ? '，' : ', ') : word('proficiency', from.find((r) => r.l.proficiency)?.l.proficiency ?? null, zh);
  const name = from[0]!.l.language.trim();
  return text ? { raw: foreign && name && !text.includes(name) ? `${name} ${text}` : text, source: `languages[${from[0]!.index}].${lines.length > 0 ? 'certificate' : 'proficiency'}` } : null;
}

/** 其他语言: each one beside English and the language the resume is written in, with how well. */
export function otherLanguages(resume: Resume, all = false): { raw: string; source: string } | null {
  const zh = resume.locale === 'zh-CN';
  const rows = resume.languages.map((l, index) => ({ l, index, code: languageOf(l) })).filter((r) => r.l.language.trim() && (all || (r.code !== 'en' && !(zh && r.code === 'zh'))));
  if (rows.length === 0) return null;
  const lines = rows.map(({ l }) => {
    const level = [word('proficiency', l.proficiency, zh), languageLine({ ...l, language: '' })].filter(Boolean).join(zh ? '，' : ', ');
    return level ? `${l.language.trim()}${zh ? `（${level}）` : ` (${level})`}` : l.language.trim();
  });
  return { raw: lines.join(zh ? '、' : ', '), source: `languages[${rows[0]!.index}].language` };
}

/** 二级甲等, from a test under a language or from the name of a certificate. */
export function putonghuaLevel(resume: Resume): { raw: string; source: string } | null {
  const LEVEL = /([一二三])级\s*([甲乙])等?/;
  const read = (text: string, source: string) => {
    const m = LEVEL.exec(text.normalize('NFKC'));
    return m ? [{ raw: `${m[1]}级${m[2]}等`, source }] : [];
  };
  const found = [
    ...resume.languages.flatMap((l, i) => l.tests.flatMap((x, k) => (x.test === 'putonghua' ? read(x.score, `languages[${i}].tests[${k}].score`) : []))),
    ...resume.languages.flatMap((l, i) => (/普通话|putonghua/i.test(l.certificate) ? read(`${l.certificate} ${l.score}`, `languages[${i}].certificate`) : [])),
    ...resume.certificates.flatMap((c, i) => (/普通话|putonghua/i.test(c.name) ? read(c.name, `certificates[${i}].name`) : [])),
  ];
  return found.length > 0 && found.every((f) => f.raw === found[0]!.raw) ? found[0]! : null;
}
