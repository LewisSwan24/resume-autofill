// Headings of parts that are about someone else than the applicant, or about a firm: 房东信息, 单位意见, "Witness", "Office use only".
// The 姓名, 电话 and 地址 under one are theirs, however much they look like the applicant's. Pure.

const PEOPLE_ZH = '房东|业主|车主|委托人|受托人|法定代表人|法人(?:代表)?|共有人|被保险人|见证人|证人|举报人|投诉人|带队老师|班主任|面试官|招聘官|(?:项目)?客户|甲方|乙方|供应商|第三方|中介(?:机构)?|对接人|经办人|审批人|审核人|学生家长|(?:学校|院校|单位|公司|院系|部门|项目|业务|实习|培训|机构|人事|就业|报名|招聘|校方|校内|工作|财务|技术|现场|面试)联系人|同住人|同行人员?|队员|组员|团队成员|孩子|儿童|幼儿|婴幼儿|宝宝|小朋友|宠物';
const FIRMS_ZH = '合作(?:单位|方)|担保(?:公司|单位|机构)|用人(?:单位|部门)|(?:接收|派遣|推荐|推送|委培|定向|签约|主办|承办|培养|送培)(?:单位|公司|机构|学校)|公司|企业|单位|开票|发票|物业|保险公司|体检机构';
const OF_ANOTHER_ZH = new RegExp(`^(?:${PEOPLE_ZH}|${FIRMS_ZH})的?(?:基本|联系|详细)?(?:信息|资料|情况|联系方式|联系人)?$`);
/** 实习单位意见, 院系审核, 以下由公司填写: what someone else writes and signs. */
const SIGNED_BY_ANOTHER_ZH = /(?:意见|审批|审核|审查|核准|批准|鉴定|盖章|签章)(?:栏|情况|信息|结果)?$|(?:由|供).{0,10}(?:公司|单位|人事|人力|hr|部门|学校|院系|内部|招聘方|面试官|工作人员).{0,4}(?:填写|使用)|^(?:公司|单位|人事|人力资源部?|hr|部门|学校|面试官)(?:填写|专用)/i;

const PEOPLE_EN =
  "landlord|(?:real estate |recruitment |letting )?agent|agency|clients?|customers?|suppliers?|vendors?|doctor|gp|general practitioner|medical practitioner|physician|dentist|witness(?:es)?|interpreter|translator|lawyer|solicitor|legal representative|sponsor(?:ing organi[sz]ation)?|host (?:organi[sz]ation|employer|company|family)|(?:placement|course|clinical|school|field|academic|project|work)? ?(?:supervisor|coordinator)|(?:line|hiring|current|store|office|practice) manager|head of (?:department|school)|(?:school |head )?principal|headteacher|(?:school|university|college|hr|company|employer|business) contact|(?:education|training|course|service|placement) provider|co-?(?:investigator|author|founder|presenter|signatory|worker)|(?:institutional|authori[sz]ed|responsible|school|university) (?:official|officer|person|representative|signatory)|nominator|proposer|seconder|co-?applicant|joint applicant|second applicant|other applicant|house ?mates?|room ?mates?|flat ?mates?|child(?:ren)?|pets?|vehicle|property|team members?|group members?|travel companions?|beneficiar(?:y|ies)|trustees?|directors?|accountant|insur(?:er|ance (?:company|provider))|guarantor|company|business|employer|firm|events?|superannuation(?: fund)?|super fund|bank";
const OF_ANOTHER_EN = new RegExp(`^(?:your |the )?(?:${PEOPLE_EN})(?:'?s)?(?: \\d+)?(?:'?s)?(?: (?:contact )?(?:details?|information|info|contact))?$`, 'i');
const SIGNED_BY_ANOTHER_EN =
  /\b(?:office|hr|internal|official|staff|school|employer|agency) use(?: only)?\b|^(?:employer|principal|supervisor|manager|doctor|landlord|school|sponsor|host|department)(?:'?s)? (?:declaration|statement|section|approval|endorsement|comments?|report|recommendation|certification)$|^approvals?$|^(?:authori[sz]ed|approved|endorsed|witnessed|verified|interviewed|assessed) by$|\bto be completed by (?!(?:the )?(?:applicant|candidate|student|you)\b)/i;

const A_FIRM = /^(?:用人|公司|企业|单位)|^(?:your |the )?(?:company|business|employer|firm)\b/i;

/** Whose a part is, from its heading: another person's (or a sheet they sign), a firm's, or nothing said. */
export function anotherParty(title: string | null | undefined): 'person' | 'firm' | null {
  const t = (title ?? '').normalize('NFKC').replace(/[’]/g, "'").replace(/^\s*(?:\d{1,2}|[一二三四五六七八九十]{1,2})[.、)]\s*/, '').replace(/\s*[(（][^()（）]*[)）]\s*$/, '').replace(/[\s*＊:：]+$/, '').trim();
  if (!t || SIGNED_BY_ANOTHER_ZH.test(t) || SIGNED_BY_ANOTHER_EN.test(t)) return t ? 'person' : null;
  return OF_ANOTHER_ZH.test(t) || OF_ANOTHER_EN.test(t) ? (A_FIRM.test(t) ? 'firm' : 'person') : null;
}

/** What a part about someone else never takes from the resume: nothing at all, but for a firm, which may be the employer. */
export const fitsAnotherParty = (whose: 'person' | 'firm', fieldKey: string, title: string | null | undefined): boolean =>
  whose === 'firm' && (/\bemployer/i.test(title ?? '') ? fieldKey.startsWith('work.') : /^work\.(?!startDate|endDate|period|current)/.test(fieldKey));

/** "Present employer", 现工作单位: a part that is about the employer itself, so that its "Name" is the company's. */
export const isEmployerPart = (title: string | null | undefined): boolean =>
  /^\W*(?:(?:your|the|current|present|previous|former|last|latest|most recent|past|or)\s+)*employers?(?:'?s)?(?:\s+(?:\d+|before last|before that|details?|information|info))*\W*$|^\s*(?:现|原|目前|当前|上一家?|前一家?)(?:的)?(?:工作|任职|就业)?(?:单位|公司|雇主)(?:信息|情况|资料)?\s*$/i.test((title ?? '').normalize('NFKC').replace(/\s*\([^()]*\)\s*$/, ''));

/** 幼儿姓名, "Child's full name": a form filled in for a child. */
export const FOR_A_CHILD = /^[\s*＊]*(?:幼儿|婴幼儿|宝宝|儿童|小朋友|孩子)的?(?:姓名|名字|全名)|^\W*(?:child|pupil|camper)(?:['’]?s)? (?:full |first |last |given |sur|family )?name\b/i;

/** What is the applicant's own. */
export const APPLICANTS_OWN = /^(?:basics|contact|education|diversity)\.|^questions\.(?:formerName|interviewCity)$/;
