// The page is sent only what its boxes ask for. For every field, what is filled from that part is what the whole resume
// would have given: a value left behind on the way shows up as a blank, or as a wrong one.
import { describe, expect, it } from 'vitest';
import { FIELD_SYNONYMS } from '../../../src/dictionary';
import { buildResumeSubset } from '../../../src/background/subset';
import { computeFrameNeeds } from '../../../src/content/needs';
import { planFill } from '../../../src/engine/plan';
import { scanDocument } from '../../../src/engine/scan';
import { FIELD_KEYS } from '../../../src/schema/fieldKeys';
import { createSampleProfile } from '../../../src/schema/samples';

const HEADING: Record<string, string> = {
  basics: '基本信息', contact: '联系方式', education: '教育经历', work: '工作经历', internship: '实习经历', projects: '项目经历', family: '家庭成员',
  emergencyContact: '紧急联系人', referees: '推荐人', jobIntention: '求职意向', campus: '校园经历', awards: '获奖情况', languages: '语言能力',
  certificates: '证书', skills: '技能', papers: '论文专利', training: '培训经历', works: '作品',
};
const said = (resume: Parameters<typeof planFill>[2], scan: ReturnType<typeof scanDocument>) =>
  planFill(scan.contexts, scan.classifications, resume, {}, { now: new Date('2026-12-25T00:00:00Z') }).steps.map((s) => ({
    key: s.fieldKey,
    ...Object.fromEntries(Object.entries(s.intent).filter(([, v]) => typeof v !== 'function' && !(v instanceof File))),
  }));

describe.each(createSampleProfile().resumes.map((r) => [r.id, r] as const))('%s', (_, resume) => {
  it.each(FIELD_KEYS.filter((d) => d.type !== 'file').map((d) => [d.key, d.sections[0] ?? ''] as const))('%s', (key, section) => {
    const { zh, en } = FIELD_SYNONYMS[key]!;
    for (const label of [zh[0], en[0]].filter(Boolean)) {
      for (const box of ['<input id="q">', '<div><span>+1</span><input id="q" type="tel"></div>']) {
        document.body.innerHTML = `<h3>${HEADING[section] ?? '其他'}</h3><div><label for="q">${label}</label>${box}</div>`;
        const scan = scanDocument(document);
        expect(said(buildResumeSubset(resume, computeFrameNeeds(document)), scan), label).toEqual(said(resume, scan));
      }
    }
  });
});
