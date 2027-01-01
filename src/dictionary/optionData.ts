// Bilingual option-label synonyms per enum domain and canonical code. Domains mirror ENUM_VALUES in
// src/schema/fieldKeys.ts (codes must match exactly) plus the extra domains `languageCert` and `pronouns`.
// Entries are compared after normalization (case, punctuation, hyphens and spaces ignored), so
// "CET-6", "CET6" and "cet 6" need no separate entries.

const g = (spec: Record<string, string>): Record<string, string[]> =>
  Object.fromEntries(
    Object.entries(spec).map(([code, v]) => [code, v.split('|').map((x) => x.trim()).filter(Boolean)]),
  );

export const OPTION_SYNONYMS: Record<string, Record<string, string[]>> = {
  gender: g({
    male: '男|男性|男生|先生|男士|Male|Man|M',
    female: '女|女性|女生|女士|Female|Woman|F',
    nonbinary: '非二元|非二元性别|Non-binary|Nonbinary|Gender diverse|Genderqueer|Another term|Self-described',
    undisclosed: '不愿透露|保密|不愿意透露|不想说|不公开|未说明|不便透露|不方便透露|不透露|不想透露|拒绝回答|不愿回答|不愿说明|Prefer not to say|Prefer not to disclose|Not specified|Undisclosed|Rather not say|Decline to answer|Decline to self-identify|Decline to identify|Decline to state|Do not wish to disclose|Prefer not to respond|Prefer not to answer|I don\'t wish to answer|I do not wish to answer',
  }),

  idType: g({
    id_card: '身份证|居民身份证|中华人民共和国居民身份证|二代身份证|ID card|National ID|National ID card|Identity card|Resident identity card|PRC ID',
    passport: '护照|中国护照|Passport',
    hk_macau_permit: '港澳居民来往内地通行证|港澳通行证|回乡证|港澳居民居住证|Hong Kong/Macau permit|HK Macau Travel Permit|Home return permit',
    taiwan_permit: '台湾居民来往大陆通行证|台胞证|台湾通行证|Taiwan permit|Taiwan Compatriot Permit',
    other: '其他|其他证件|其它|Other|Other ID|Other document',
  }),

  // Where a job was found: written in words in the resume, chosen from a list on many forms.
  jobSource: g({
    company_site: '公司官网|官网|企业官网|公司网站|公司招聘官网|招聘官网|Company website|Corporate website|Company careers page|Careers page|Career site|Careers website|Company career site|Our website|Your website',
    referral: '内推|内部推荐|员工推荐|员工内推|内部员工推荐|Employee referral|Referral|Referred by an employee|Internal referral|Staff referral|Current employee|Referred by employee',
    campus_talk: '校园宣讲会|宣讲会|校园宣讲|空中宣讲会|线上宣讲会|Campus talk|Campus event|University event|On-campus event|Information session|Campus presentation|Campus recruitment event',
    job_fair: '双选会|招聘会|校园招聘会|校园双选会|现场招聘会|Job fair|Career fair|Careers fair|Career expo|Careers expo|Recruitment fair',
    job_board: '招聘网站|第三方招聘网站|求职网站|招聘平台|第三方招聘平台|网络招聘平台|Job board|Online job board|Job site|Job website|Jobs board|Online job site|Online job advertisement|Job search website',
    linkedin: '领英|LinkedIn|LinkedIn Jobs',
    seek: 'SEEK|Seek.com.au|SEEK.com',
    indeed: 'Indeed|Indeed.com',
    gradconnection: 'GradConnection|Grad Connection',
    prosple: 'Prosple|Prosple Australia',
    glassdoor: 'Glassdoor|Glassdoor.com',
    zhaopin: '智联招聘|智联|Zhaopin',
    job51: '前程无忧|51job|前程无忧51job',
    boss: 'BOSS直聘|Boss|BOSS Zhipin',
    liepin: '猎聘|猎聘网|Liepin',
    nowcoder: '牛客|牛客网|Nowcoder',
    shixiseng: '实习僧|Shixiseng',
    yingjiesheng: '应届生求职网|应届生|应届生网|YingJieSheng',
    school_site: '学校就业网|学校就业信息网|就业网|就业指导中心|学校就业指导中心|高校就业网|校园BBS|University careers site|University career centre|University career center|University careers service|Career services|University job board|University careers hub|School career center',
    teacher: '老师推荐|学校老师推荐|导师推荐|Lecturer|Professor|University staff|Faculty recommendation',
    friend: '朋友推荐|亲友推荐|朋友介绍|亲友介绍|同学推荐|朋友|Friend|Friend or family|Family or friend|Friends or family|Word of mouth|Friend referral',
    wechat: '微信公众号|公众号|微信|WeChat|WeChat official account',
    xiaohongshu: '小红书|RED|Xiaohongshu',
    social_media: '社交媒体|公众号或社交媒体|社交网络|社交平台|新媒体|Social media|Social network|Social networks|Social networking site',
    headhunter: '猎头|猎头推荐|猎头公司|Recruiter|Recruitment agency|Headhunter|Agency|Recruitment consultant|Staffing agency|Contacted by a recruiter',
    search_engine: '搜索引擎|网络搜索|百度|谷歌|Search engine|Google|Google search|Internet search|Web search|Online search',
    other: '其他|其它|其他渠道|其他途径|Other|Others|Other source',
  }),

  paperKind: g({
    paper: '论文|期刊论文|会议论文|学术论文|Paper|Journal article|Conference paper|Article|Publication',
    patent: '专利|发明专利|实用新型专利|外观设计专利|Patent',
    software_copyright: '软件著作权|软著|计算机软件著作权|Software copyright',
    book: '著作|专著|书籍|出版物|Book|Book chapter|Monograph',
    report: '研究报告|调研报告|报告|Report|Technical report',
    other: '其他|其它|Other|Others',
  }),

  schoolType: g({
    p985: '985|985工程|985院校|985高校|985大学|Project 985',
    p211: '211|211工程|211院校|211高校|211大学|Project 211',
    double_first_class: '双一流|双一流院校|双一流高校|双一流大学|Double First-Class|Double First Class university',
    public: '普通公办|普通本科|公办本科|普通院校|一般院校|公办院校|普通高校|其他公办院校|Public university|Public',
    private: '民办|民办院校|民办高校|独立学院|民办本科|Private university|Private',
    overseas: '海外院校|海外高校|国外院校|境外院校|海外|国外|境外高校|港澳台及海外院校|留学院校|Overseas university|Overseas|International university',
  }),

  companyType: g({
    state_owned: '国企|国有企业|央企|中央企业|国有|国有独资|国有控股|央企/国企|国企/央企|State-owned|State-owned enterprise',
    private: '民营|民营企业|私企|私营企业|民企|私营|民营/私企|民营/私营|Private company|Private|Privately held',
    foreign: '外企|外资|外资企业|外商独资|外资(欧美)|外资(非欧美)|外商投资企业|Foreign company|Foreign-owned|Multinational',
    joint_venture: '合资|合资企业|中外合资|合资(欧美)|合资(非欧美)|Joint venture',
    listed: '上市公司|股份制企业|已上市|Public company|Listed company|Publicly listed',
    government: '政府机关|国家机关|机关|党政机关|政府部门|政府|Government|Government agency|Public sector',
    public_institution: '事业单位|科研院所|学校/科研院所|Public institution',
    non_profit: '非营利组织|非盈利组织|社会团体|非营利机构|公益组织|Non-profit|Not-for-profit|Nonprofit|NGO|Charity',
    startup: '创业公司|初创公司|初创企业|Startup|Start-up',
    other: '其他|其它|Other|Others',
  }),

  maritalStatus: g({
    single: '未婚|单身|Single|Never married|Unmarried',
    married: '已婚|Married',
    divorced: '离异|离婚|已离异|Divorced',
    other: '其他|其它|丧偶|Widowed|Other|Separated|De facto',
  }),

  politicalStatus: g({
    party_member: '中共党员|党员|中国共产党党员|共产党员|正式党员|中国共产党|Party member|CPC member|Communist Party member|Member of the Communist Party of China|CCP member',
    probationary_party_member: '中共预备党员|预备党员|中国共产党预备党员|Probationary party member|Probationary CPC member|Probationary Communist Party member',
    league_member: '共青团员|团员|中国共产主义青年团团员|中国共产主义青年团员|共青团|Communist Youth League member|CYL member|Youth League member|League member',
    masses: '群众|普通群众|无党派群众|Masses|General public|The masses|Non-party member|No party affiliation',
    democratic_party: '民主党派|民主党派成员|民主党派人士|无党派人士|Democratic party member|Member of a democratic party|Democratic party',
    other: '其他|其它|Other|Others',
  }),

  workRightsStatus: g({
    citizen: "澳大利亚公民|Australian citizen|I'm an Australian citizen|I am an Australian citizen|" + '澳洲公民|公民|Australian citizen|Australian Citizen|Citizen|Citizen of Australia|Citizenship|Australian citizen or permanent resident|Citizen/PR|Australian citizen/PR|Citizen or PR|Citizen or permanent resident|Australian or New Zealand citizen|Australian Citizen / Permanent Resident|I have permanent work rights with no restrictions|I have permanent work right no restritions|Permanent work rights',
    permanent_resident: "永久居民|Permanent resident|I'm a permanent resident and/or NZ citizen|I'm a permanent resident|I am a permanent resident|I'm an Australian permanent resident|" + '澳洲永久居民|澳大利亚永居|永居|Permanent resident|Australian permanent resident|PR|Permanent residency|Permanent Resident of Australia|Lawful permanent resident|Australian citizen or permanent resident|Citizen/PR|Australian citizen/PR|Citizen or PR|Citizen or permanent resident|Australian Citizen / Permanent Resident|I have permanent work rights with no restrictions|I have permanent work right no restritions|Permanent work rights',
    graduate_visa: '毕业生签证|485签证|毕业生临时签证|毕业工作签证|Graduate visa|I have a graduate temporary work visa|I have a graduate visa|I am on a graduate visa|Temporary Graduate visa|Temporary Graduate visa (subclass 485)|Subclass 485|485 visa|Post-study work visa|Temporary visa with full work rights|Temporary resident with full work rights|Temporary visa - full work rights|Visa with full work rights|OPT|On a Working/Student Visa|Working/Student Visa|I have temporary work rights with no restrictions|I have tempory work rights with no restrictions|Temporary work rights with no restrictions',
    student_visa: '学生签证|留学生签证|有限工作权利的临时签证|Student visa|I have a student visa|I am on a student visa|I have a temporary visa with restrictions on hours worked|Student visa (subclass 500)|Subclass 500|500 visa|Temporary visa with limited work rights|Visa with limited work rights|Limited work rights|International student|Student visa with work restrictions|On a Working/Student Visa|Working/Student Visa|I have temporary work rights with restrictions|I have tempory work rights with restrictions|Temporary work rights with restrictions',
    working_holiday: '打工度假签证|打工度假|工作假期签证|Working holiday visa|Working holiday maker|Subclass 417|Subclass 462|WHV|Work and holiday visa|On a Working/Student Visa|Working/Student Visa|I have temporary work rights with restrictions|I have tempory work rights with restrictions|Temporary work rights with restrictions',
    other_temporary: '其他临时签证|临时签证|工作签证|其他签证|Other temporary visa|Temporary visa|Temporary resident|Temporary work visa|Skilled work visa|Subclass 482|TSS visa|Employer sponsored visa|Other visa|Visa holder|Bridging visa|On a Working/Student Visa|Working/Student Visa',
    no_rights: '无工作权利|无工作许可|无工作资格|No work rights|I do not have the right to work|I do not have work rights|No right to work|Do not have work rights|Not eligible to work|Not authorised to work|Not authorized to work|No work authorisation',
  }),

  employmentType: g({
    full_time: '全职|全职工作|正职|Full-time|Full time|Permanent full-time|Full time permanent|FT',
    part_time: '兼职|非全职|Part-time|Part time|PT',
    internship: '实习|实习生|实习岗位|暑期实习|日常实习|校园实习|Internship|Intern|Summer internship|Vacation program|Vacation placement|Cadetship|Placement',
    contract: '合同工|合同制|外包|劳务派遣|短期合同|项目制|Contract|Contractor|Fixed term|Fixed-term contract|Temporary|Freelance',
    graduate_program: '校招|校园招聘|应届生|应届毕业生|管培生|管理培训生|毕业生项目|培训生|Graduate program|Graduate programme|Graduate|Graduate role|Graduate scheme|Graduate intake|Grad program|Graduate development program|Trainee',
  }),

  degree: g({
    high_school: '高中|高中及以下|中专|高中/中专|普通高中|高中毕业|High school|Secondary school|Year 12|Senior secondary|High school diploma|Secondary education|Year 12 or equivalent',
    associate: '大专|专科|高职|副学士|高职高专|大专/专科|Associate|Associate degree|Diploma|Advanced diploma',
    bachelor: "本科|学士|本科生|学士学位|大学本科|Bachelor|Bachelors|Bachelor's|Bachelor's degree|Bachelor degree|Bachelors degree|Undergraduate|Undergraduate degree|Bachelor (Honours)|Bachelor with honours",
    master: "硕士|修士|硕士研究生|研究生|硕士学位|硕士生|全日制硕士|在读硕士|Master|Masters|Master's|Master's degree|Masters degree|Master degree|Postgraduate|Postgraduate degree|Coursework masters|Masters by research",
    phd: '博士|博士研究生|博士生|博士学位|Doctorate|Doctoral|Doctoral degree|PhD|Ph.D|DPhil|Doctor of Philosophy|Doctorate degree|Doctorate (PhD)',
    other: '其他|其它|其他学历|Other|Others|Other qualification',
  }),

  educationType: g({
    full_time: '全日制|全日制统招|统招全日制|统招|脱产|全日制学习|Full-time|Full time|Full-time study|FT',
    part_time: '非全日制|在职|非全|业余|函授|夜大|自考|成人教育|业余学习|Part-time|Part time|Part-time study|PT',
  }),

  workKind: g({
    internship: '实习|实习经历|实习生|Internship|Intern',
    full_time: '全职|全职工作|正式工作|Full-time|Full time|Employment',
    part_time: '兼职|兼职工作|Part-time|Part time',
  }),

  awardLevel: g({
    national: '国家级|国家|全国|国家级奖励|全国性|国奖|National|National level|Nation-level',
    provincial: '省级|省|省部级|自治区级|Provincial|Province level|State|State level',
    municipal: '市级|地市级|市|Municipal|City|City level|City-level',
    school: '校级|学校|校|School|University|School level|University level|Institutional',
    college: '院级|院系级|学院级|系级|学院|College|Faculty|Department|Faculty level|College level',
    international: '国际级|国际|世界级|International|Global|World|Worldwide|International level',
    other: '其他|其它|其他级别|Other|Others',
  }),

  proficiency: g({
    native: '母语|母语水平|母语者|Native|Native speaker|Native or bilingual|Native/bilingual|Mother tongue|Bilingual',
    fluent: '流利|非常流利|无障碍沟通|精通|非常熟练|优秀|Fluent|Fluency|Excellent|Very good',
    proficient: '熟练|熟练掌握|熟悉|较好|高级|Proficient|Professional working proficiency|Professional proficiency|Full professional proficiency|Advanced|Competent|Upper intermediate',
    intermediate: '中级|中等|良好|日常交流|日常会话|Intermediate|Conversational|Working proficiency|Limited working proficiency|Good|Moderate',
    basic: '初级|入门|基础|一般|较差|略懂|了解|Basic|Beginner|Elementary|Limited|Novice|Basic proficiency|Fair|A little',
  }),

  relationship: g({
    father: '父亲|爸爸|父|爸|Father|Dad',
    mother: '母亲|妈妈|母|妈|Mother|Mom|Mum',
    spouse: '配偶|丈夫|妻子|夫妻|爱人|老公|老婆|Spouse|Husband|Wife|Partner|Spouse/Partner|De facto partner',
    sibling: '兄弟姐妹|兄弟|姐妹|哥哥|姐姐|弟弟|妹妹|兄|姐|Sibling|Brother|Sister',
    other: '其他|其它|亲属|朋友|Other|Friend|Relative|Other relative|Guardian',
  }),

  diversity: g({
    yes: '是|有|Yes|Yes, Aboriginal|Yes, Torres Strait Islander|Yes, Aboriginal and Torres Strait Islander|Yes, both|Yes, I am|Yes, I do|Yes, I have a disability|Yes, I identify|Yes, I have',
    no: '否|无|没有|No|None|No, neither|Neither|No, I am not|No, I do not|No, I don\'t have a disability|I am not|No, I am not Aboriginal or Torres Strait Islander|Not Aboriginal or Torres Strait Islander',
    prefer_not_to_say: '不愿透露|不愿回答|不想回答|拒绝回答|不便透露|I decline to self-identify|Decline to self-identify|I decline to self-identify for protected veteran status|Prefer not to say|Prefer not to answer|I don\'t wish to answer|I do not wish to answer|Decline to answer|Decline to state|Decline to disclose|Choose not to disclose|Prefer not to disclose|Not disclosed|Rather not say|I prefer not to say|Prefer not to respond|I do not want to answer|I don\'t want to answer|I do not want to disclose|I would rather not say|I\'d rather not say|I choose not to answer|I do not wish to disclose|I do not wish to self-identify|I don\'t wish to self-identify',
  }),

  studentType: g({
    domestic: '本地学生|本国学生|国内学生|Domestic|Domestic student|Local student|Australian citizen or permanent resident|Australian or New Zealand citizen or permanent resident|Domestic (Australian/NZ citizen or PR)',
    international: '国际学生|留学生|海外学生|International|International student|Overseas student|Student visa holder|On a student visa',
  }),

  yesNo: g({
    yes: '是|是的|有|Yes|Y|True|接受|愿意|服从|同意|可以|能|可|能够|会|Yes, I can|Yes I can|I can|I am able|I am willing|Yes, I do|Yes, I am|Yes, I will|Yes I do|Yes I am',
    no: '否|不是|无|没有|No|N|False|不接受|不愿意|不服从|不同意|不可以|不能|不可|不能够|不会|No, I cannot|No I cannot|I cannot|I am not able|I am not willing|No, I do not|No, I don\'t|No, I am not|No I do not|No I am not',
  }),

  salaryCurrency: g({
    CNY: '人民币|RMB|CNY|CN¥|元|人民币元|¥|Chinese Yuan|Renminbi|Yuan|CNY - Chinese Yuan|CNY - Renminbi|RMB - Chinese Yuan',
    AUD: 'AUD|A$|AU$|澳元|澳币|Australian Dollar|Australian Dollars|AUD - Australian Dollar',
    USD: 'USD|US$|美元|美金|US Dollar|American Dollar|United States Dollar|USD - US Dollar',
  }),

  salaryPeriod: g({
    month: '月|月薪|每月|每月薪资|按月|月度|元/月|/月|Month|Monthly|Per month|A month|/month|Per mo',
    year: '年|年薪|每年|按年|年度|元/年|/年|Year|Yearly|Annual|Annually|Per year|Per annum|p.a.|PA|Annum|/year',
    hour: '小时|时薪|每小时|按小时|按时计薪|元/小时|/小时|Hour|Hourly|Per hour|An hour|/hour|p.h.|Hourly rate',
    day: '天|日|日薪|每天|每日|按天|按日|元/天|/天|元/日|Day|Daily|Per day|A day|/day|Day rate|Daily rate',
  }),

  workArrangement: g({
    onsite: '现场办公|线下办公|到岗办公|坐班|全职到岗|驻场|On-site|Onsite|On site|In office|In-office|Office based|Office-based|Fully on-site|Work from the office',
    hybrid: '混合办公|混合|部分远程|线上线下结合|Hybrid|Hybrid work|Hybrid working|Partly remote|Flexible|Mix of office and home',
    remote: '远程办公|远程|居家办公|线上办公|Remote|Fully remote|Work from home|WFH|Remote only|Home based|Home-based',
  }),

  graduateStatus: g({
    fresh_graduate: '应届|应届生|应届毕业生|应届届|今年毕业|本届毕业生|校招应届|New graduate|Recent graduate|Graduating this year|Class of this year|Fresh graduate',
    past_graduate: '往届|往届生|往届毕业生|非应届|非应届生|已毕业|社会人士|Past graduate|Previous graduate|Graduated before|Not a recent graduate|Experienced',
  }),

  securityClearance: g({
    none: '无|没有|暂无|未持有|None|No clearance|No|Not held|I do not hold a clearance|Nil',
    baseline: '基础安全审查|基线审查|Baseline|Baseline clearance|Baseline Vetting|AGSVA Baseline|Baseline security clearance',
    nv1: '一级负面审查|NV1|Negative Vetting 1|Negative Vetting Level 1|NV 1|Negative Vetting One',
    nv2: '二级负面审查|NV2|Negative Vetting 2|Negative Vetting Level 2|NV 2|Negative Vetting Two',
    pv: '正面审查|绝密级审查|PV|Positive Vetting|Positive Vetting (PV)|TSPV|Top Secret Positive Vetting',
  }),

  employmentState: g({
    student: '在校|在读|在校学生|在校生|在校-考虑机会|学生|Student|Current student|Studying|Full-time student',
    employed_looking: '在职-考虑机会|在职，考虑机会|在职考虑机会|在职-考虑新机会|在职，考虑新机会|在职看机会|在职|Employed and looking|Employed, open to opportunities|Employed|Currently employed',
    employed_month: '在职-月内到岗|在职，月内到岗|在职月内到岗|月内到岗|在职-一个月内到岗|一个月内到岗|Employed, available within a month|Available within a month|Available within one month',
    available_now: '离职-随时到岗|离职，随时到岗|离职随时到岗|随时到岗|离职|待业|已离职|Available immediately|Available now|Unemployed|Not currently employed|Between jobs|Not employed',
  }),

  weekday: g({
    mon: '周一|星期一|礼拜一|Monday|Mon|Mondays',
    tue: '周二|星期二|礼拜二|Tuesday|Tue|Tues|Tuesdays',
    wed: '周三|星期三|礼拜三|Wednesday|Wed|Wednesdays',
    thu: '周四|星期四|礼拜四|Thursday|Thu|Thur|Thurs|Thursdays',
    fri: '周五|星期五|礼拜五|Friday|Fri|Fridays',
    sat: '周六|星期六|礼拜六|Saturday|Sat|Saturdays',
    sun: '周日|星期日|星期天|周天|礼拜天|Sunday|Sun|Sundays',
  }),

  householdType: g({
    urban: '城镇户口|城镇|非农业户口|非农业|非农户口|非农|城市户口|城市|本地城镇|Urban|Non-agricultural',
    rural: '农村户口|农村|农业户口|农业|Rural|Agricultural',
    resident: '居民户口|居民|居民户|统一居民户口|Resident',
  }),

  bloodType: g({
    a: 'A型|A|A型血|Type A|A+',
    b: 'B型|B|B型血|Type B|B+',
    ab: 'AB型|AB|AB型血|Type AB|AB+',
    o: 'O型|O|O型血|Type O|O+',
  }),

  // ---- extra domains (not in ENUM_VALUES)
  languageCert: g({
    cet4: 'CET-4|CET4|CET 4|英语四级|大学英语四级|四级|大学英语四级考试|全国大学英语四级|College English Test Band 4|CET-4 (College English Test Band 4)',
    cet6: 'CET-6|CET6|CET 6|英语六级|大学英语六级|六级|大学英语六级考试|全国大学英语六级|College English Test Band 6|CET-6 (College English Test Band 6)',
    tem4: 'TEM-4|TEM4|专四|英语专业四级|英语专业四级考试|Test for English Majors Band 4',
    tem8: 'TEM-8|TEM8|专八|英语专业八级|英语专业八级考试|Test for English Majors Band 8',
    ielts: '雅思|雅思考试|IELTS|IELTS Academic|International English Language Testing System|IELTS General Training',
    toefl: '托福|托福考试|TOEFL|TOEFL iBT|TOEFL ITP|Test of English as a Foreign Language',
    toeic: 'TOEIC|托业|托业考试|TOEIC Listening and Reading|Test of English for International Communication',
    pte: 'PTE|PTE Academic|Pearson Test of English|Pearson English test|培生英语|培生英语测试',
    duolingo: '多邻国|多邻国英语测试|Duolingo|Duolingo English Test|DET',
    jlpt_n1: '日语N1|日语一级|JLPT N1|N1',
    jlpt_n2: '日语N2|日语二级|JLPT N2|N2',
    jlpt_n3: '日语N3|日语三级|JLPT N3|N3',
    jlpt_n4: '日语N4|日语四级|JLPT N4|N4',
    jlpt_n5: '日语N5|日语五级|JLPT N5|N5',
    topik: '韩语能力考试|韩国语能力考试|韩语等级考试|TOPIK|Test of Proficiency in Korean',
    bec: '商务英语|剑桥商务英语|商务英语证书|BEC|Business English Certificate|Cambridge Business English',
    catti: '翻译专业资格|全国翻译专业资格(水平)考试|翻译资格证|CATTI|China Accreditation Test for Translators and Interpreters',
    gre: 'GRE|GRE考试|Graduate Record Examination',
    gmat: 'GMAT|GMAT考试|Graduate Management Admission Test',
    testdaf: '德福|德福考试|TestDaF|Test Deutsch als Fremdsprache',
    delf: '法语DELF|法语DALF|DELF/DALF|DELF|DALF',
    hsk: '汉语水平考试|HSK|Chinese Proficiency Test',
    putonghua: '普通话水平测试|普通话等级|普通话证书|普通话水平测试等级证书|PSC|Putonghua Proficiency Test',
    none: '无|未考|没有|暂无|None|No certificate|Not taken|N/A',
    other: '其他|其它|Other|Others',
  }),

  genderAnswer: g({
    prefer_not_to_say: '不愿透露|Prefer not to say',
    from_resume: '按简历填写|Answer from my resume',
  }),

  salutation: g({
    mr: '先生|Mr|Mr.|Mister',
    ms: '女士|Ms|Ms.',
    mrs: '太太|夫人|Mrs|Mrs.',
    miss: '小姐|Miss',
    mx: '中性称谓|Mx|Mx.',
    dr: '博士|Dr|Dr.|Doctor',
    undisclosed: '不透露|Prefer not to say|Prefer not to answer|None|No title',
  }),

  pronouns: g({
    he_him: 'He/him|He/him/his|He, him|He/Him/His',
    she_her: 'She/her|She/her/hers|She, her|She/Her/Hers',
    they_them: 'They/them|They/them/theirs|They, them|They/Them/Theirs',
    prefer_not_to_say: 'Prefer not to say|Prefer not to disclose|Not specified|不愿透露',
  }),
};

/**
 * Synonyms that say more than their code. A resume or a page that says one is understood, but it is not picked for a
 * resume that holds only the code: a spouse is not known to be a husband, nor a master's degree to be still going on.
 */
export const SAYS_MORE: Record<string, Record<string, string[]>> = {
  gender: g({ nonbinary: 'Genderqueer' }),
  idType: g({ hk_macau_permit: '港澳居民居住证', passport: '中国护照' }),
  maritalStatus: g({ other: '丧偶|Widowed|Separated|De facto' }),
  politicalStatus: g({ democratic_party: '无党派人士' }),
  workRightsStatus: g({
    permanent_resident: 'Lawful permanent resident',
    graduate_visa: 'OPT',
    working_holiday: 'Subclass 417|Subclass 462',
    other_temporary: '工作签证|Temporary work visa|Skilled work visa|Subclass 482|TSS visa|Employer sponsored visa|Bridging visa',
  }),
  employmentType: g({
    internship: '暑期实习|日常实习|Summer internship|Vacation program|Vacation placement|Cadetship',
    contract: '外包|劳务派遣|项目制|Freelance',
    graduate_program: '管培生|管理培训生',
  }),
  degree: g({
    high_school: '中专|普通高中|高中毕业',
    bachelor: 'Bachelor (Honours)|Bachelor with honours',
    master: '全日制硕士|在读硕士|Coursework masters|Masters by research',
  }),
  educationType: g({
    full_time: '全日制统招|统招全日制|统招',
    part_time: '在职|业余|业余学习|函授|夜大|自考|成人教育',
  }),
  relationship: g({
    spouse: '丈夫|妻子|老公|老婆|Husband|Wife|De facto partner',
    sibling: '兄弟|姐妹|哥哥|姐姐|弟弟|妹妹|兄|姐|Brother|Sister',
    other: '亲属|朋友|Friend|Relative|Other relative|Guardian',
  }),
  diversity: g({ yes: 'Yes, Aboriginal|Yes, Torres Strait Islander|Yes, Aboriginal and Torres Strait Islander|Yes, both' }),
  workArrangement: g({ onsite: '驻场', hybrid: 'Flexible' }),
  employmentState: g({ employed_looking: '在职|Employed|Currently employed', available_now: '待业' }),
  bloodType: g({ a: 'A+', b: 'B+', ab: 'AB+', o: 'O+' }),
  graduateStatus: g({ fresh_graduate: '今年毕业|Graduating this year|Class of this year', past_graduate: '社会人士|Experienced' }),
  languageCert: g({ ielts: 'IELTS Academic|IELTS General Training', toefl: 'TOEFL ITP' }),
};
