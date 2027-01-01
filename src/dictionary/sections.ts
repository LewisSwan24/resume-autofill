// Section-title synonyms (zh + en) and a fuzzy section-title matcher.
import { labelSimilarity } from './similarity';
import { normalizeLabel } from './normalize';
import type { SectionKey } from '../schema/fieldKeys';

export const SECTION_SYNONYMS: Record<SectionKey, string[]> = {
  basics: [
    '基本信息', '基本情報', '考生基本信息', '个人信息', '基础信息', '个人资料', '个人基本信息', '申请人信息', '求职者信息',
    'Personal details', 'Personal information', 'Basic information', 'Basic details', 'About you', 'Your details',
    'Applicant details',
    '个人基本资料', '个人基本情况', '基本资料', '基本情况', '身份信息',
  ],
  contact: [
    '联系方式', '联系信息', '通讯信息', '联系地址', '通讯方式',
    'Contact details', 'Contact information', 'Contact info', 'Address details', 'Contact',
    'Social profiles', 'Online profiles', 'Social media profiles', 'Online presence',
  ],
  jobIntention: [
    'Employment desired', 'Desired employment', 'Position desired', 'Employment preferences', 'Employment sought',
    '求职意向', '应聘信息', '应聘意向', '申请职位', '应聘职位', '应聘岗位', '申请岗位', '报考岗位', '竞聘岗位', '意向岗位', '岗位意向', '期望职位', '志愿信息',
    'Job preferences', 'Job intention', 'Position applied for', 'Role preferences', 'Application details',
    'Position details', 'Desired position', 'Preferences', 'Your preferences',
    '投递信息', '意向信息', '投递意向', '工作意向',
  ],
  education: [
    '教育经历', '教育背景', '学历信息', '学习经历', '教育信息', '学历教育', '学历学位', '教育情况',
    'Education', 'Academic history', 'Education history', 'Educational background', 'Academic background',
    'Qualifications', 'Education details',
    '海外学历', '国内学历', '海外学历信息', '国内学历信息', '海外教育经历', '国内教育经历', '境外教育经历', '海外学习经历', '国内学习经历', '留学经历', 'Overseas education', 'University education', 'Higher education', 'Undergraduate education', 'Postgraduate education', 'University details', 'Education and grades',
    '受教育经历', '受教育情况', 'Education and qualifications', 'Tertiary education', 'Education and training',
  ],
  work: [
    'Work', 'Your work',
    '教学经历', '任教经历', '从教经历', '执教经历', 'Teaching experience', 'Teaching history',
    '工作经历', '从业经历', '从业履历', '从业背景', '职业履历', '任职经历', '任职履历', '工作背景', '工作历史', '职业生涯', '过往工作', '过往工作经历', '历任职务', '工作经验', '工作履历', '职历', '職歴', '规培经历', '住院医师规范化培训经历', '进修经历', '工作简历', '工作简况', '职业经历', '工作情况', '就业经历',
    'Employment history', 'Work experience', 'Work history', 'Employment', 'Professional experience',
    'Career history', 'Career background', 'Work background', 'Employment background', 'Job history', 'Last two jobs', 'Last three jobs', 'Last two employers', 'Last three employers', 'Two most recent jobs', 'Three most recent jobs', 'Most recent jobs', 'Recent jobs', '最近两份工作', '最近三份工作', '近两份工作', 'Work record', 'Positions held', 'Occupational history', 'Current or most recent job', 'Current or most recent employment', 'Current or most recent employer', 'Present or most recent employer', 'Current employer', 'Present employer', 'Present post', 'Current post', 'Previous posts', 'Previous employers', 'Current job', 'Most recent job', 'Current employment', 'Previous jobs', 'Previous employment', 'Previous work experience', 'Past employment', '以往工作经历', '最近一份工作', '目前工作',
    // Jobs and internships in one list: every entry belongs there, not the internships alone.
    '工作/实习经历', '实习/工作经历', '工作实习经历', '实习工作经历', '工作及实习经历', '实习及工作经历', '工作与实习经历', '实习与工作经历', '工作和实习经历',
    'Working experience', 'Working experiences', 'Work and internship experience', 'Work/internship experience', 'Internship and work experience', 'Employment details', 'Relevant experience', 'Relevant work experience', 'Professional background',
  ],
  internship: [
    '实习经历', '实习经验', '实习情况', '实习信息', '实践实习', '实习实践', '实习实践经历', '实习与实践', '实习及实践经历',
    'Internship', 'Internships', 'Internship experience', 'Intern experience', 'Vacation work',
  ],
  projects: [
    '项目经历', '项目经验', '项目经验与成果', '项目情况', '科研项目', '项目信息',
    'Projects', 'Project experience', 'Project history', 'Key projects', 'Personal projects',
    '科研经历', '科研经验', '研究经历', '科研项目经历', 'Research experience', 'Research projects',
  ],
  works: [
    '作品', '作品展示', '个人作品', '作品信息', '作品经历', '作品集', '代表作品', '作品介绍',
    'Work samples', 'Portfolio', 'Portfolio pieces', 'Selected work', 'Samples of work',
  ],
  papers: [
    '发表作品', '出版作品', '已发表作品', '发表文章',
    '论文', '专利', '论文专利', '论文与专利', '论文/专利', '科研成果', '学术成果', '代表性成果', '代表性学术成果', '主要学术成果', '研究成果', '发表论文', '论文著作', '论文情况', '专利情况', '科研论文', '知识产权', '论文发表',
    'Publications', 'Patents', 'Publications and patents', 'Research output', 'Papers', 'Academic publications',
    '论著', '学术论文',
  ],
  training: [
    '培训经历', '培训经验', '培训信息', '培训情况', '培训背景', '受训经历', '参加培训', '培训记录',
    'Training', 'Training history', 'Training and development', 'Professional development', 'Courses and training', 'Training courses',
  ],
  campus: [
    '校园经历', '校园活动', '社会实践', '社团经历', '学生干部经历', '实践经历', '校内经历', '课外活动', '在校实践', '在校经历', '校内实践',
    'Campus activities', 'Campus experience', 'Extracurricular activities', 'Extracurriculars',
    'Leadership and activities', 'Volunteering', 'Student activities',
    '学生工作', '学生工作经历', '学生干部任职', '校内任职', '校园任职', '在校任职', '任职经历（校内）', '志愿服务', '志愿者经历', '志愿经历', '志愿服务经历', '公益经历',
    'Volunteer experience', 'Volunteer work', 'Volunteer history', 'Community involvement', 'Clubs and societies',
  ],
  awards: [
    '获奖证书', '荣誉证书',
    '获奖情况', '获奖经历', '获奖', '奖项荣誉', '荣誉奖励', '奖励荣誉', '所获荣誉', '荣誉奖项', '奖学金情况',
    'Awards', 'Honours', 'Honors', 'Honours and awards', 'Awards and achievements', 'Achievements',
    'Scholarships and awards',
    '奖惩情况', '奖惩信息', '竞赛经历', '竞赛情况', '比赛经历', '竞赛获奖', '竞赛与获奖', '获奖与竞赛', '竞赛及获奖', '荣誉奖项情况',
  ],
  languages: [
    '语言能力', '外语能力', '语言水平', '外语水平', '语言技能', '语言信息',
    'Languages', 'Language skills', 'Language proficiency', 'Languages spoken', 'Foreign languages',
    '英语能力', '语言与证书',
  ],
  certificates: [
    '证书', '资格证书', '证书资质', '技能证书', '职业资格', '获得证书', '证书信息',
    'Certificates', 'Certifications', 'Licences and certifications', 'Licenses and certifications',
    'Professional certifications', 'Professional licences',
    'Licences and tickets', 'Licences and registrations', 'Registrations and memberships', 'Professional registrations',
  ],
  skills: [
    '技能', '专业技能', '技能特长', '技能清单', '技能与特长', '个人技能', '职业技能',
    'Skills', 'Technical skills', 'Key skills', 'Skills and abilities', 'Core competencies', 'Skill set',
    '计算机技能', '计算机能力', 'IT技能', 'IT技能情况', 'Skills and expertise', 'Skills and experience',
  ],
  family: [
    '家庭成员', '家庭情况', '家庭信息', '家庭主要成员', '家庭关系', '社会关系', '主要社会关系', '亲属信息',
    '家属', '家属信息', '直系亲属', '家庭及社会关系', '家庭成员及社会关系', '父母信息',
    '家庭主要成员及社会关系', '家庭主要成员及重要社会关系', '家庭成员及主要社会关系', '家庭成员及重要社会关系', '主要家庭成员及社会关系', '主要家庭成员', '家庭主要成员情况',
    'Family members', 'Family details', 'Family information', 'Family background', 'Family',
    'Parent', 'Parents', 'Guardian', 'Guardians', 'Parent details', 'Guardian details',
  ],
  emergencyContact: [
    '紧急联系人', '紧急联络人', '应急联系人', '紧急联系人信息', '紧急联系方式', '联系人信息', '联系人',
    'Emergency contact', 'Emergency contacts', 'Emergency contact details', 'Emergency contact information',
    'Next of kin',
  ],
  referees: [
    '推荐人', '证明人', '推荐人信息', '证明人信息', '工作推荐人', '推荐信息',
    'Referees', 'References', 'Referee details', 'Professional references', 'Work references',
  ],
  workRights: [
    '工作权利', '工作签证', '工作许可', '签证信息', '工作资格', '工作签证信息', '身份与签证',
    'Work rights', 'Work authorisation', 'Work authorization', 'Visa status', 'Visa', 'Visa details', 'Visa information', 'Right to work',
    'Visa and work rights', 'Work eligibility',
    'Eligibility to work', 'Citizenship and residency', 'Citizenship and work rights', 'Work entitlements',
  ],
  diversity: [
    '多元化', '多元与包容', '多样性与包容', '平等机会', '多元化调查', '多元化信息', '平等就业机会',
    'Diversity', 'Diversity and inclusion', 'Diversity & inclusion', 'Equal opportunity', 'Equal employment opportunity',
    'EEO', 'Diversity information',
    'Equity and diversity', 'Voluntary self-identification', 'Diversity questions', 'Diversity survey', 'Voluntary disclosures', 'Demographic information', 'Demographic questions',
  ],
  selfIntro: [
    '自我评价', '自我介绍', '个人简介', '个人陈述', '个人总结', '自我描述', '个人评价', '自荐信',
    'Personal statement', 'About me', 'Self introduction', 'Self-introduction', 'Professional summary',
    'Cover letter', 'Tell us about yourself', 'Personal summary',
  ],
  attachments: [
    '附件', '附件上传', '上传附件', '简历附件', '文件上传', '材料上传', '上传简历',
    'Attachments', 'Documents', 'Upload documents', 'Supporting documents', 'File uploads', 'Upload resume',
    // A portfolio: its link and its file. Feishu calls the section 作品.
    '作品', '作品集', '作品展示', '个人作品', 'Portfolio', 'Work samples',
    'Supporting documentation', 'Your documents',
  ],
  other: [
    '其他信息', '其它信息', '其他', '补充信息', '附加信息', '更多信息', '其他情况',
    'Other information', 'Additional information', 'Other details', 'Additional details', 'Other', 'Miscellaneous',
  ],
};

export interface SectionMatch {
  section: SectionKey;
  confidence: number;
}

const MIN_SECTION_CONFIDENCE = 0.8;

/** "Section F - Secondary education", "Part 2: Referees", 第三部分：家庭成员: the name of the part alone. */
export const withoutPartNumber = (title: string): string =>
  title.replace(/^\s{0,9}(?:(?:section|part|step|page)\s{1,3}(?:[A-Z]|\d{1,2}|[ivx]{1,4})(?:\s{0,3}[-–—:.)]|\s)\s{0,9}|第[一二三四五六七八九十\d]{1,3}(?:部分|步|页|章)\s{0,3}[:、.-]?\s{0,3})(?=\S)/i, '');

// "第1段", "第二条", leading "1.", trailing " 2" / "#2" are card numbering, not title text.
function stripNumbering(title: string): string {
  return withoutPartNumber(title.normalize('NFKC'))
    .replace(/第\s*[一二三四五六七八九十\d]+\s*[段条项个份]/g, ' ')
    .replace(/^\s*\d+\s*[.、)]\s*/, '')
    .replace(/\s*#?\d+\s*$/, '');
}

/** Sections whose name, phone and address are another person's. */
export const ABOUT_SOMEONE_ELSE: ReadonlySet<SectionKey> = new Set<SectionKey>(['referees', 'family', 'emergencyContact']);

const GENERAL = new Set(['details', 'detail', 'information', 'info', 'history', 'background', 'about', 'your', 'the', 'and', 'of', 'my', 'section', 'summary', 'other', 'additional', 'further']);
const telling = (words: string): string[] => words.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2 && !GENERAL.has(w));
/** "Teacher details" is no "Referee details": what they share says nothing of what they are about. */
function sameSubject(title: string, known: string): boolean {
  const [a, b] = [telling(title), telling(known)];
  if (a.length === 0 || /\p{Script=Han}/u.test(title)) return true;
  return a.some((x) => b.some((y) => x.slice(0, 4) === y.slice(0, 4) || labelSimilarity(x, y) >= 0.9));
}

/** "Gaps in employment", 职业空窗期: when there was no job. */
const NO_JOBS = /^(?:employment|job|work)?\s?(?:application\s?)?form$|^(?:employment|job) application(?: form)?$|^application (?:form )?for employment(?: form)?$|\bgaps?\b|\bcareer breaks?\b|空窗|空档|待业/;

/** A question that reads like a section's name. */
const NOT_A_SECTION = /^(?:family name|家庭住址|家庭地址)$/;

/** The same few titles are asked about again and again: by every box under them, and by every line of a resume. */
const matched = new Map<string, SectionMatch | null>();
const MAX_MATCHED = 2000;

/** Best-matching section for a heading text, or null when nothing reaches confidence 0.8. */
export function matchSection(title: string): SectionMatch | null {
  const seen = matched.get(title);
  if (seen !== undefined) return seen;
  if (matched.size >= MAX_MATCHED) matched.clear();
  const found = findSection(title);
  matched.set(title, found);
  return found;
}

const A_REFEREE =
  /^(?:(?:your|first|second|third|1st|2nd|3rd|professional|character|academic|personal|work|employment|employer'?s?|current|present|previous|former|last|most|recent|or)\s+){0,5}(?:referees?|references?|recommenders?)\b(?!\s*(?:number|no\b|code|id\b|check|letter|material|book))|^(?:推荐人|证明人|背调联系人|背调人|背景调查(?:联系人|证明人))|^background check (?:contacts?|referees?)\b/i;

function findSection(title: string): SectionMatch | null {
  // 学习经历（从高中填起）, "Employment (most recent first)": how to fill it in, and no part of its name.
  const t = normalizeLabel(stripNumbering(title.replace(/\s+(?:in|over|for|during) the (?:last|past) (?:\d+|two|three|five|ten) years\s*$/i, '').replace(/\s*[(（][^()（）]*(?:填|起|含|包括|倒序|倒叙|正序|由近|由远|从高到低|从低到高|时间顺序|\bfirst\b|chronological|可选|选填|必填|最近|仅限|如有|如无|若有|若无|if any|if applicable|most recent|optional|required|start with|last \d+ years)[^()（）]*[)）]\s*$/i, '') || title));
  if (!t || NOT_A_SECTION.test(t) || NO_JOBS.test(t)) return null;
  // "Referee 1 (current employer)", "Current employer reference": someone else, whatever else the title names.
  if (A_REFEREE.test(t)) return { section: 'referees', confidence: 1 };
  let best: SectionMatch | null = null;
  for (const [section, synonyms] of Object.entries(SECTION_SYNONYMS) as [SectionKey, string[]][]) {
    for (const syn of synonyms) {
      const confidence = labelSimilarity(t, syn);
      if (confidence >= MIN_SECTION_CONFIDENCE && (!best || confidence > best.confidence) && (confidence === 1 || sameSubject(t, syn))) {
        best = { section, confidence };
      }
    }
  }
  return best;
}
