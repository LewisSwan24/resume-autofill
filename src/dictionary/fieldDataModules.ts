// Hand-written zh/en label synonyms for the array modules (education, work, projects, campus, awards,
// languages, certificates, skills, family, emergency contact, referees). The same generic label
// ("姓名", "Name", "开始时间") may appear under several modules; the section context chooses between them.
import { s, type FieldSynonym } from './fieldData';

const SPAN_ZH = '起止时间|起讫年月|起讫时间|起讫日期|起迄年月|起迄时间|起迄日期|起止日期|起止年月|时间段';
const NOT_A_SPAN = '参加|首次|开始|结束|截止|要求|到岗|入职|离职|毕业|入学';
const START_ZH = '起始|开始|开始时间|开始日期|起始时间|起始年月|起始日期|开始年月|开始年份|开始月份|起始年份|起始月份';
const START_EN = 'Start date|Start|From|From date|Date from|Date started|Start month and year|Start year|Start month|Start date year|Start date month';
const END_ZH = '结束|截止|终止|终止年月|截止年月|终止日期|结束时间|结束日期|终止时间|截止时间|截止日期|结束年月|结束年份|结束月份';
const END_EN = 'End date|End|To|To date|Date to|Date finished|Finish date|End month and year|End year|End month|End date year|End date month';

export const MODULE_FIELD_SYNONYMS: Record<string, FieldSynonym> = {
  // ------------------------------------------------------------ education
  'education.school': s(
    '学校|学校或大学|大学或学校|就读的学校|毕业的学校|学校名称|学校中文名称|院校中文名称|毕业院校|毕业学校|院校|院校名称|就读学校|就读院校|大学|学校全称|所在学校|本科院校|本科学校|最高学历学校|最高学历院校|最高学历毕业院校|本科毕业院校|硕士院校|硕士学校|硕士毕业院校|研究生院校|研究生毕业院校|博士院校|博士学校|大专院校|第一学历院校|第一学历毕业院校|高中学校|高中名称',
    'University you attend|University you are attending|Institution|Institution name|School|School name|University|University name|College|College/University|School/University|Name of institution|Educational institution|Name of school|Institution attended|Undergraduate university|Undergraduate institution|Postgraduate university|Postgraduate institution|Bachelor\'s university|Master\'s university',
    '英文|中学|交换|交流|辅修|访学|双学位|exchange|地址|城市|国家|所在地|english|high school|address|city|location|country|faculty|department|院系|编号|number|email|e-mail|phone|邮箱|电话',
  ),
  'education.schoolEn': s(
    '学校英文名|学校英文名称|学校英文全称|院校英文全称|院校英文名称|学校名称(英文)|英文学校名称|毕业院校英文名',
    'School name (English)|School name in English|Institution name (English)|University name in English|English name of school|School (English)',
  ),
  'education.country': s(
    '学校所在国家|院校所在国家/地区|就读国家|留学国家|学校国家|毕业院校所在国家|留学国家/地区|所在国家|所在国家/地区|国家|国家/地区',
    'Country|Country/Region|Country of study|School country|Institution country|Country of institution|University country|Country where you studied|Country of education',
  ),
  'education.city': s(
    '学校所在城市|学校所在地|院校所在地|院校所在城市|学校地点|就读城市|城市|所在地|所在地点|学校所在地点|院校所在地点',
    'School city|Institution city|Institution location|School location|University location|City of institution|City of study|City|Location',
  ),
  'education.studyYears': s(
    '学制|学制年限|学习年限|修业年限|学制(年)',
    'Length of degree|Length of program|Length of course|Degree length|Course duration|Duration of course|Program length',
  ),
  'education.yearOfStudy': s(
    '年级|在读年级|当前年级|目前年级|所在年级|目前所在年级|现就读年级|就读年级|您目前的在读年级|目前就读年级|您目前几年级',
    'Year of study|Current year of study|What year of study are you in|Year level|Which year of study are you currently in|What year of your degree are you in|What year are you in',
    '人数|排名|名次|rank|graduat|毕业|start',
  ),
  'education.schoolAndMajor': s(
    '毕业院校系及专业|毕业院校及专业|毕业院校和专业|毕业学校及专业|毕业院校、专业|毕业院校与专业|毕业院校专业|学校及专业|院校及专业|学校和专业|毕业院校、院系及专业|毕业院校院系及专业|毕业学校、系及专业',
    'University and major|School and major|Institution and major|University and course|Institution and course|University and degree',
  ),
  'education.classYear': s(
    '届别|毕业届别|所属届别|毕业届|届次|应届届别',
    'Class of|Graduating class|Graduation class|Graduating year group',
  ),
  'education.degreeClass': s(
    '荣誉学位等级|学位等级|学位荣誉等级',
    'Degree classification|Degree class|Class of degree|Classification|Honours classification|Degree classification (achieved or predicted)|Predicted degree classification|Expected degree classification|Final degree classification|Degree classification achieved or predicted|Degree result|Class of honours',
    'job|security|classified|clearance|current|level|employ',
  ),
  'education.supervisor': s(
    '在校导师|导师|导师姓名|指导老师|指导教师|研究生导师|论文导师|学业导师',
    // Not a bare Supervisor: in a job's card that is the manager there.
    'Academic supervisor|Thesis supervisor|Research supervisor|PhD supervisor|Academic advisor',
    '电话|手机|邮箱|职称|单位|方向|phone|mobile|email|title|position',
  ),
  'education.degree': s(
    '学历|学位|学历/学位|最高学历|最高学位|学历层次|学历学位|学历水平|受教育程度|教育程度|文化程度|毕业学历',
    'Degree|Degree level|Degree type|Qualification|Qualification level|Level of education|Education level|Highest level of education|Highest level of tertiary education|Highest qualification|Highest degree|Highest degree obtained|Highest qualification obtained|Level of study|Type of degree|Degree/qualification',
    '编号|证书|证号|授予|论文|其他|其它|number|certificate|专业|major|name of degree|other|additional',
  ),
  // Asked on each schooling card: is this one the highest?
  'education.isHighest': s(
    '是否最高学历|是否为最高学历|是否最高学位|是否为最高学位|是否是最高学历|最高学历与否',
    // Not "Highest qualification?": with its mark dropped it reads as the degree asked over a list of degrees.
    'Is this your highest degree|Is this your highest qualification|Is this the highest degree you hold',
  ),
  'education.educationType': s(
    '学历类型|学历类别|学历性质|学习形式|学习方式|教育形式|学制类型|培养方式|就读方式|教育类型|全日制/非全日制|是否全日制|学习类型',
    'Study mode|Mode of study|Study type|Study load|Education type|Attendance|Attendance mode|Enrolment type|Full-time/part-time study',
  ),
  'education.major': s(
    '专业|科系|科系名称|就读科系|毕业科系|专业名称|所学专业|就读专业|主修专业|专业方向|学习专业|毕业专业|本科专业|硕士专业|研究生专业|博士专业|大专专业|第一学历专业|最高学历专业',
    'Major|Field of study|Area of study|Course|Course name|Course title|Degree name|Name of degree|Name of course|Program|Programme|Program name|Specialisation|Specialization|Degree program|Study area|Discipline|Subject|Main subject|Course of study|Field of study/major',
    '报考|拟报|排名|辅修|课程|绩点|成绩|ranking|rank|minor|courses|coursework|gpa|score|second|start|end date|commence|mm/|yyyy|length|duration|failed|failures|repeated',
  ),
  'education.minor': s(
    '辅修专业|辅修|第二专业|双学位专业|双专业|辅修方向',
    'Minor|Minor subject|Minor in|Second major|Secondary major|Double major',
    'second degree|第二学位|gpa|grade|mark|credit|成绩|绩点|学校|院校',
  ),
  'education.department': s(
    '学院|院系|所在院系|院系名称|系|学院名称|所在学院|系别|专业院系',
    'Department|Faculty|School/Faculty|Faculty/School|Faculty or department|School of|Division|Faculty/Department',
    'preferred|desired|interested|期望|意向|phone|电话|联系人|email|邮箱',
  ),
  'education.startDate': s(
    `${START_ZH}|入学时间|入学日期|入学年月|就读开始时间`,
    `${START_EN}|Enrolment date|Year commenced|Date commenced|Commencement date|Admission date|Course start|Course start date|Program start date|Programme start date`,
  ),
  'education.endDate': s(
    `${END_ZH}|毕业时间|毕业日期|毕业年月|预计毕业时间|预计毕业日期|离校时间|毕业年份|毕业月份|本科毕业时间|硕士毕业时间|研究生毕业时间|博士毕业时间|第一学历毕业时间|毕业(预定)时间|毕业(预计)时间|毕业预定时间|预定毕业时间|毕业(预计)日期`,
    `${END_EN}|Graduation date|Expected graduation date|Date of graduation|Year completed|Completion date|Date completed|Expected completion date|Graduation year|Year of graduation|Graduation month|Year of completion|Date completed or expected completion|Completion or expected completion date|Actual or expected completion date|Date completed or expected`,
    // "Years completed" counts them.
    'years completed|years attended|number of years|highest year|year level',
  ),
  'education.current': s(
    '至今|在读|是否在读|是否在校|目前在读|尚未毕业|仍在就读',
    'Currently studying|I currently study here|Still studying|Present|Current student|Currently enrolled|Ongoing',
  ),
  'education.gpa': s(
    '绩点|平均绩点|成绩|学分绩点|平均成绩|学业成绩|成绩(GPA)|GPA(成绩)|绩点(GPA)|GPA(绩点)|平均成绩(GPA)|平均绩点(GPA)|成绩/GPA|GPA/成绩|平均成绩/GPA|绩点/GPA|本科绩点|硕士绩点|本科GPA|硕士GPA|研究生绩点',
    'GPA|Current GPA|Current GPA/WAM|Current WAM/GPA|WAM or GPA|GPA or WAM|WAM/GPA|GPA/WAM|Current WAM or GPA|Current GPA or WAM|Grade point average|Cumulative GPA|Overall GPA|Final grade|Marks',
    // "GPA (out of 7)" and 绩点（4分制） ask for the grade; values.ts gives it only on that very scale.
    '满分|总分|绩点制|最高|排名|scale|max|rank|total',
  ),
  // Out of 100. A grade point is no answer here, nor this to a grade point (values.ts).
  'education.averageMark': s(
    '加权平均分|平均分|均分|加权平均|加权均分|学分加权平均分|加权平均成绩|平均成绩(百分制)|成绩(百分制)|百分制成绩|百分制平均分|课程平均分|专业平均分|总平均分',
    'WAM|Weighted average mark|Average mark|Overall average|Weighted average|Average score|Overall mark|Percentage|Average percentage',
    '绩点|排名|满分|高考|面试|gpa|rank|max|discount|commission',
  ),
  'education.gpaScale': s(
    '绩点满分|满分|总分|绩点制|绩点制度|成绩满分|GPA满分|满分值|绩点总分',
    'GPA scale|GPA out of|Maximum GPA|Grading scale|GPA total|Out of|Max GPA|Scale|GPA maximum',
    // "GPA (out of 7)" asks for the grade.
    'out of 1|out of 4|out of 5|out of 7|out of 9|高考|考试|中考|初试|复试|笔试|面试|四级|六级|雅思|托福|exam|test',
  ),
  'education.rankTotal': s(
    '专业总人数|专业人数|年级总人数|年级人数|班级总人数|班级人数|排名总人数|总人数|参与排名人数',
    'Class size|Cohort size|Number of students in class|Total students in cohort|Total number of students',
    '公司|单位|团队|部门|家庭|下属|排名/|名次/|company|team|department|employees',
  ),
  'education.ranking': s(
    '专业排名|成绩排名|排名/总人数|名次/总人数|专业排名/总人数|班级排名/总人数|年级排名/总人数|排名|年级排名|班级排名|综合排名|绩点排名|排名百分比|排名比例|综合测评排名|排名名次|名次|本科排名|硕士排名|本科专业排名|硕士专业排名|专业排名百分比|成绩排名百分比',
    'Class rank|Rank|Ranking|Academic ranking|Class ranking|Rank in class|Percentile|Academic rank',
    // QS排名 is the school's place in the world, not the applicant's in the class.
    'qs|世界|全球|软科|大学排名|院校排名|学校排名|the排名|university ranking|school ranking|world',
  ),
  'education.courses': s(
    '主修课程|相关课程|核心课程|专业课程|主要课程|课程|所修课程|课程设置|专业核心课程|修读课程',
    'Relevant coursework|Relevant courses|Coursework|Courses|Key subjects|Major courses|Core courses|Subjects studied|Main subjects',
    '培训|擅长|可授|所授|教授|开设|training|short course|taught|teach',
  ),
  'education.thesis': s(
    '毕业论文|论文题目|毕业设计|论文|毕业论文题目|论文名称|研究课题',
    'Thesis|Thesis title|Dissertation|Dissertation title|Research topic|Research title|Capstone|Final year project|Honours thesis',
    'supervisor|advisor|adviser|mark|date|journal|导师|教师|时间|日期|期刊|成绩|字数',
  ),
  'education.researchArea': s(
    '研究方向|研究领域|科研方向|学习及科研方向|学习与研究方向|主攻方向|培养方向|主要研究方向',
    'Research area|Area of research|Field of research|Research focus|Research interests|Research field|Concentration|Area of specialisation',
  ),
  'education.schoolType': s(
    '学校类别|院校类别|学校类型|院校类型|学校层次|院校层次|学校性质|院校性质|学校级别|学校属性',
    'School type|Type of institution|Institution type|Type of school|University type|Type of university',
  ),
  'education.diplomaNumber': s(
    '毕业证书编号|毕业证编号|毕业证书号|毕业证号|学历证书编号|学历证编号|学历证书号|毕业证书号码',
    'Diploma number|Graduation certificate number',
    '学位|degree',
  ),
  'education.degreeNumber': s('学位证书编号|学位证编号|学位证书号|学位证号|学位证书号码', 'Degree certificate number', '毕业证|学历证|diploma'),
  'education.honors': s(
    '在校荣誉|荣誉奖励|在校获奖|在校奖励|奖学金|获得荣誉|荣誉|校内荣誉|在校期间荣誉|在校表现',
    'Academic honours|Honours|Honors|Scholarships|Academic awards|Academic achievements|Awards and honours|Academic scholarship|Distinctions|Prizes',
    'average|mark|gpa|平均|均分|amount|value|金额',
  ),

  // ------------------------------------------------------------ work / internship
  'work.kind': s(
    '经历类型|经历性质|工作类型|工作性质|工作经历类型|实习还是工作|经历分类',
    'Experience type|Type of experience|Work experience type|Employment type|Type of employment|Experience category|Internship or employment',
  ),
  'work.company': s(
    '上一家公司|上段公司|上一段公司|上一家单位|上家公司|上家单位|上份公司|上一份公司|上份工作单位|上一份工作单位|上一工作单位|前公司|前一家公司|原单位|原公司|原工作单位|曾任职单位|曾任职公司|曾就职单位|曾就职公司|曾工作单位|原任职单位|原就职单位|公司|公司名称|单位|单位名称|工作单位|就职单位|任职公司|所在公司|实习单位|实践单位|实习公司|雇主|用人单位|企业名称|公司全称|机构|机构名称|最近一份工作公司|最近一份工作单位|最近工作单位|最近就职公司|最近任职公司|最近一家公司|现工作单位|现单位|现任职单位|目前工作单位|当前工作单位|目前单位|现就职单位|现任职公司|目前就职公司',
    'Company|Company name|Current company|Employer|Employer name|Organisation|Organization|Organisation name|Name of organisation|Name of employer|Name of school/employer|School/employer|Business name|Workplace|Previous employer|Current employer|Most recent employer|Present employer|Present company|Last employer|Last company|Previous company|Latest employer|Former employer',
    // 培训机构 runs a course, it employs no one.
    '报考|应聘|意向|期望|申报|投递|拟|成员|家属|亲属|配偶|地址|电话|邮箱|行业|规模|城市|网站|性质|培训|applying|applied|address|phone|email|industry|size|city|website|location|type|training|abn|acn|ein|tax|税号|注册号|信用代码|经纪|经济人|保险公司|物业|快递',
  ),
  'work.position': s(
    '上一家职位|上一家职务|上段职位|上一段职位|上一家岗位|上家职位|上家公司职位|上份职位|上份工作岗位|上一份工作职位|上一份工作职务|上一份工作岗位|前一家职位|原职务|原职位|原岗位|曾任职务|曾任职位|曾任岗位|职位|现任职位|现任职务|职位名称|岗位|岗位名称|职务|担任职务|任职岗位|工作职位|工作岗位|实习岗位|实践岗位|实习职位|最近一份工作职位|最近一份工作岗位|最近任职岗位|最近职位|现任岗位|现职位|现职务|现岗位|目前职位|目前职务|目前岗位',
    'Job title|Position|Position title|Role|Job role|Title|Role title|Designation|Position held|Post held|Your role|Job position|Current title|Current job title|Current position|Current role|Current or most recent job title|Most recent job title|Most recent position|Most recent role',
    '应聘|申请|期望|意向|报考|志愿|类型|applying|applied|desired|preferred|expected|type|wanted|sought',
  ),
  'work.department': s(
    '部门|所在部门|实习部门|实践部门|任职部门|工作部门|部门名称|团队|所属部门',
    'Department|Team|Division|Business unit|Department/team|Function',
    '主管部门|招聘|报考|亲属|亲戚|家属|推荐人|内推|联系人|期望|意向|应聘|relative|referr|preferred|applying',
  ),
  'work.city': s(
    '工作城市|工作地点|工作地|就职城市|公司所在地|公司所在城市|公司地点|实习城市|实习地点|城市|所在地|所在地点|公司所在地点',
    'Work location|Job location|Company location|Employer location|Location|Work city|Place of work|City',
    // Where the applicant wants to work, not where they did.
    '期望|希望|意向|志愿|理想|接受|preferred|desired|preference|would like',
  ),
  'work.companyIndustry': s(
    '所属行业|公司行业|公司所属行业|单位行业|所在行业|行业类别|行业|企业行业|从事行业',
    'Industry|Company industry|Employer industry|Industry sector|Type of business|Nature of business',
    '期望|意向|目标|expected|desired|preferred',
  ),
  'work.companyType': s(
    '公司性质|单位性质|企业性质|公司类型|企业类型|单位类型|公司类别|单位类别',
    'Company type|Type of company|Type of organisation|Organisation type|Employer type',
  ),
  'work.companySize': s(
    '公司规模|企业规模|单位规模|公司人数|公司员工人数|企业人数',
    'Company size|Number of employees|Size of company|Organisation size',
  ),
  'work.reportsTo': s(
    '汇报对象|直接上级|直属上级|汇报上级|直属领导|上级姓名|上级领导|汇报对象姓名|直接上级姓名',
    'Reports to|Reporting to|Supervisor|Supervisor name|Manager|Manager name|Line manager|Name of supervisor|Immediate supervisor|Direct manager',
    '电话|职务|职位|邮箱|phone|email|title|contact',
  ),
  'work.teamSize': s(
    '下属人数|管理经验下属人数|管理人数|直接下属人数|下属数量|下属规模|带团队人数|管理下属人数|团队人数',
    'Number of direct reports|Direct reports|Number of people managed|Number of employees supervised|Team size|How many people did you manage',
  ),
  'work.salary': s(
    '上家公司薪资|上家公司工资|上家薪资|上份工作薪资|上一份工作薪资|上一家公司薪资|原单位薪资|原公司薪资|税前月薪|月薪|薪资|薪酬|工资|离职薪资|离职前薪资|离职月薪|税前薪资|薪资水平|税前年薪|年薪|该岗位薪资',
    'Salary|Final salary|Ending salary|Leaving salary|Base salary|Salary in this role|Final pay',
    '期望|目前|当前|起薪|expected|desired|current|starting',
  ),
  'work.reasonForLeaving': s(
    '离职原因|为什么从上一家公司离职|为什么离开上一家公司|上一份工作离职原因|离开原因|离职理由|离职说明|变动原因|离职/变动原因|离任原因',
    'Reason for leaving|Reasons for leaving|Why did you leave|Why did you leave this job|Reason for leaving this position|Reason you left',
  ),
  'work.referenceName': s(
    '证明人|证明人姓名|工作证明人|经历证明人|单位证明人',
    'Reference|Reference name|Name of reference|Employment reference',
    '电话|手机|联系方式|职务|职位|关系|单位|phone|contact|title|email|relationship',
  ),
  'work.referencePhone': s(
    '证明人电话|证明人联系方式|证明人手机|证明人联系电话|证明人手机号|证明人手机号码',
    'Reference phone|Reference phone number|Reference contact number',
  ),
  'work.mayContact': s(
    '是否可以联系该单位|是否可联系|是否允许联系该公司|是否可以向该公司核实|是否同意联系前雇主',
    'May we contact this employer|May we contact|May we contact them|Can we contact this employer|May we contact your supervisor|May we contact your previous supervisor|Permission to contact',
  ),
  'work.companyAndPosition': s(
    '工作单位及职务|现工作单位及职务|工作单位及职位|现工作单位及职位|单位及职务|单位及职位|工作单位及岗位|工作单位和职务|工作单位、职务|现任职单位及职务|公司及职位|公司及岗位|单位及部门|工作单位及部门|单位/部门|公司及部门|公司/部门|单位和部门|所在单位及部门',
    'Current role and company|Current position and company|Current job title and company|Current title and company|Current role and employer|Role and company|Employer and position|Company and position|Company and title|Current employer and position|Employer and job title',
    '成员|家属|亲属|配偶|父|母|报考|应聘',
  ),
  'work.firstStart': s(
    '参加工作时间|首次参加工作时间|参加工作年月|参加工作日期|开始工作时间|首次工作时间|何时参加工作|参加工作年份',
    'Date of first employment|First employed',
    '意向|期望|可以|最早|最快',
  ),
  'work.period': s(
    `${SPAN_ZH}|上份工作时间|上一份工作时间|上家公司工作时间|上一家公司工作时间|上家在职时间|上一家在职时间|在职时间|实践时间|实践起止时间|工作时间|工作起止时间|任职时间|任职起止时间|实习时间|实习起止时间`,
    'Dates of employment|Employment dates|Employment period|Period of employment|Dates employed|Dates|Dates (from - to)|Dates from and to',
    NOT_A_SPAN,
  ),
  'education.period': s(
    `${SPAN_ZH}|在校时间|就读时间|在读时间|学习时间|学习起止时间|教育时间`,
    'Dates of attendance|Dates attended|Study period|Period of study|Dates|Dates (from - to)|Years attended',
    NOT_A_SPAN,
  ),
  'projects.period': s(
    `${SPAN_ZH}|项目时间|项目周期|项目起止时间`,
    'Project dates|Project period',
    NOT_A_SPAN,
  ),
  'campus.period': s(
    `${SPAN_ZH}|任职时间|担任时间|在任时间|活动时间`,
    'Dates of involvement|Period of involvement',
    NOT_A_SPAN,
  ),
  'work.startDate': s(
    `${START_ZH}|入职时间|入职日期|开始工作时间|工作开始时间|实习开始时间`,
    `${START_EN}|Employment start date|Job start date|Date commenced|When did you start|When did you start there|When did you start this job`,
    '可入职|可到岗|预计|期望|最早|最快|社保|公积金|合同|试用|earliest|available|preferred|desired',
  ),
  'work.endDate': s(
    `${END_ZH}|离职时间|离职日期|工作结束时间|实习结束时间`,
    `${END_EN}|Employment end date|Date left|Leaving date|When did you leave|When did you finish there|When did you leave this job`,
  ),
  'work.current': s(
    '至今|是否在职|是否仍在职|目前在职|我目前在此工作|至今在职|目前仍在职',
    'I currently work here|I currently work in this role|Currently working here|Still working here|Current job|Present|Currently employed here|This is my current role',
  ),
  'work.description': s(
    '工作内容|实习经历简述|工作经历简述|工作描述|工作职责|职责描述|主要职责|工作业绩|工作成果|实习内容|实习描述|岗位职责|实践内容|实践描述|工作经历描述|经历描述|具体工作|主要业绩|工作内容及业绩|主要工作及业绩|主要工作内容|描述',
    'Description|Main responsibilities and achievements|Responsibilities and achievements|Key responsibilities and achievements|Job description|Role description|Responsibilities|Duties|Key responsibilities|Main duties|Duties and responsibilities|Key achievements|Role and responsibilities|Describe your role|Achievements|Summary of duties',
  ),

  // ------------------------------------------------------------ projects
  'projects.name': s(
    '项目名称|项目|项目名|项目题目|项目标题',
    'Project name|Project|Project title|Project name/title|Name of project',
  ),
  'projects.role': s(
    '项目角色|担任角色|角色|项目中的角色|项目职位|我的角色|项目担任|职责',
    'Role|Project role|Your role|Role in project|Position in project|Responsibility',
  ),
  'projects.startDate': s(
    `${START_ZH}|项目开始时间|项目开始日期`,
    `${START_EN}|Project start date`,
  ),
  'projects.endDate': s(
    `${END_ZH}|项目结束时间|项目完成时间`,
    `${END_EN}|Project end date|Completion date`,
  ),
  'projects.current': s(
    '至今|进行中|项目进行中|是否进行中|项目仍在进行',
    'Ongoing|Present|Project ongoing|Currently working on this project|In progress',
  ),
  'projects.description': s(
    '项目描述|项目内容|项目简介|项目介绍|项目职责|项目经历描述|主要工作',
    'Project description|Project details|Project summary|Project overview|Description|Responsibilities|Describe the project',
  ),
  // What the applicant did in the project, asked apart from what the project was: drafted from the role and the
  // description, written only when the applicant says so. A plain 项目职责 stays the description, filled as before.
  'projects.duties': s(
    '项目中职责|项目中的职责|项目中承担的职责|个人职责|本人职责|个人负责内容|本人负责内容|你在项目中的职责|你在项目中负责什么|承担工作',
    'Your responsibilities in the project|Your responsibilities|Your contribution|Your contributions|What was your contribution|What did you do on this project|My responsibilities|Personal contribution',
  ),
  // What came of it, asked apart from what the project was: drafted from the sentences of the description that say so.
  // With no box for the description beside it, it is the description after all (classifyAll).
  'projects.outcomes': s(
    '项目成果|项目业绩|项目成绩|项目中成果|项目中的成果|项目取得的成果|取得成果|取得的成果|主要成果|个人成果|项目收获',
    'Project outcomes|Outcomes|Project results|Results|Project achievements|What was the outcome|What were the results|Impact',
  ),
  'projects.link': s(
    '项目链接|项目地址|项目网址|项目主页|作品链接|代码链接|仓库地址',
    'Project link|Project URL|Project link/URL|Demo link|Repository|Repository URL|Link|URL',
  ),

  'projects.company': s(
    '所属公司|项目所属公司|所在公司|所属单位|项目单位|项目所属单位|所在单位|关联公司|公司名称',
    'Company|Client|Organisation|Associated with|Project company|Employer',
  ),
  'projects.teamSize': s(
    '项目人数|团队规模|团队人数|项目团队人数|项目成员数|项目组人数',
    'Team size|Project team size|Number of team members|Size of team',
  ),
  'projects.tools': s(
    '使用技术|技术栈|所用技术|开发工具|开发环境|使用工具|软件环境|项目技术|涉及技术|核心技术',
    'Technologies used|Tech stack|Tools used|Technologies|Tools and technologies|Skills used|Tools',
  ),

  // ------------------------------------------------------------ works
  'works.title': s(
    '作品名称|作品标题|作品名|作品题目|名称|标题',
    'Title|Work title|Piece title|Sample title|Name of work|Portfolio piece title',
    '报告|论文|文章|report|paper|article',
  ),
  'works.link': s(
    '作品链接|作品地址|作品网址|作品URL|链接|网址',
    'Link|URL|Work link|Sample link|Portfolio link|Link to work',
  ),
  'works.description': s(
    '作品描述|作品介绍|作品说明|作品简介|描述|简介|说明',
    'Description|Work description|About this work|Sample description',
  ),
  'works.fileId': s(
    '作品附件|上传作品|作品文件|作品上传|作品附件上传',
    'Work file|Sample file|Upload work sample|Work sample file|File of work',
  ),

  // ------------------------------------------------------------ papers and patents
  'papers.title': s(
    '论文题目|论文名称|论文标题|专利名称|成果名称|著作名称|软著名称|科研成果名称|发表论文|论文/专利名称|题目|标题|名称',
    'Publication title|Paper title|Title of publication|Patent title|Title|Article title|Name of publication|Patent name',
    '期刊|作者|刊物|会议|编号|journal|author|number',
  ),
  'papers.kind': s(
    '成果类型|论文类型|专利类型|成果类别|论文/专利类型|科研成果类型|类型|类别',
    'Publication type|Type of publication|Type|Patent type|Category',
  ),
  'papers.venue': s(
    '发表期刊|期刊名称|刊物名称|发表刊物|发表期刊/会议|会议名称|期刊/会议名称|发表于|出版社|授权单位|发表刊物名称|期刊',
    'Journal|Journal name|Published in|Publisher|Journal/conference|Conference|Publication|Patent office|Issuing office',
    '等级|级别|因子|level|factor',
  ),
  'papers.date': s(
    '发表时间|发表日期|发表年月|授权时间|授权日期|申请时间|出版时间|出版日期|获得时间|时间|日期',
    'Publication date|Date published|Date of publication|Issue date|Date of issue|Year published|Date|Year',
    '高考|考试|exam',
  ),
  'papers.authorship': s(
    '作者排序|作者排名|本人排名|第几作者|作者顺序|作者次序|署名顺序|本人排序|作者身份',
    'Author order|Authorship|Author position|Order of authorship|Your role',
  ),
  'papers.number': s(
    '专利号|专利编号|登记号|论文编号|检索号|期刊号|刊号|成果编号|授权号|申请号',
    'Patent number|DOI|Publication number|Application number|ISBN|ISSN|Registration number',
  ),
  'papers.link': s('论文链接|成果链接|专利链接|链接|网址', 'Publication URL|Link to publication|Publication link|Patent URL|URL|Link'),
  'papers.description': s(
    '论文描述|论文摘要|摘要|成果描述|成果简介|专利描述|内容摘要|论文简介|描述|简介',
    'Abstract|Publication summary|Description|Publication description|Patent description',
  ),

  // ------------------------------------------------------------ training
  'training.name': s(
    '培训名称|培训课程|课程名称|培训内容名称|培训项目|培训主题|培训课程名称',
    'Training name|Course|Course name|Course title|Training course|Program name|Name of course|Training title',
  ),
  'training.organization': s(
    '培训机构|培训单位|培训机构名称|培训学校|主办单位|举办单位|培训单位名称',
    'Training provider|Provider|Training organisation|Organisation|Institution|Course provider|Offered by',
  ),
  'training.city': s('培训地点|培训城市|培训地址|地点', 'Training location|Location|City'),
  'training.period': s(`${SPAN_ZH}|培训时间|培训周期|培训起止时间`, 'Training dates|Training period', NOT_A_SPAN),
  'training.startDate': s(`${START_ZH}|培训开始时间|培训开始日期`, `${START_EN}|Training start date`),
  'training.endDate': s(`${END_ZH}|培训结束时间|培训结束日期|培训完成时间`, `${END_EN}|Training end date|Completion date|Date completed`),
  'training.current': s('至今|培训中|是否进行中', 'Ongoing|Present|In progress'),
  'training.certificate': s(
    '所获证书|获得证书|培训证书|证书名称|所获证书名称|结业证书|证书',
    'Certificate|Certificate obtained|Certificate received|Qualification obtained|Certification',
  ),
  'training.description': s(
    '培训内容|培训描述|培训详情|培训收获|培训说明|培训简介|描述|内容',
    'Description|Training description|Course description|What you learned|Details|Training content',
  ),

  // ------------------------------------------------------------ campus
  'campus.organization': s(
    '组织|组织名称|任职单位|任职组织|所在组织|社团|社团名称|学生组织|学生组织名称|活动名称|社团/组织名称|所属组织|参与组织',
    'Organisation|Organization|Club|Society|Club/society|Student organisation|Student club|Activity|Activity name|Extracurricular activity|Name of organisation',
  ),
  'campus.role': s(
    '在校期间担任职务|在校担任职务|在校职务|在校期间职务|曾任学生干部职务|校内职务|学生职务|担任职务|担任角色|职务|职位|角色|社团职务|学生干部职务|活动角色',
    'Role|Position|Position held|Title|Role in organisation|Role in activity',
    '应聘|申请|期望|意向|报考|报名|志愿|applying|applied|desired|preferred|expected',
  ),
  'campus.startDate': s(
    `${START_ZH}|活动开始时间|任职开始时间`,
    `${START_EN}|Activity start date`,
  ),
  'campus.endDate': s(
    `${END_ZH}|活动结束时间|任职结束时间`,
    `${END_EN}|Activity end date`,
  ),
  'campus.current': s(
    '至今|任职中|是否在任|目前在任|活动进行中',
    'Ongoing|Present|Currently involved|I am currently involved|Current role',
  ),
  'campus.description': s(
    '活动描述|活动内容|经历描述|主要工作|工作内容|所获成就|主要职责|描述|社团经历描述|实践内容',
    'Description|Activity description|Responsibilities and achievements|Details|Achievements|Activity details',
  ),

  'campus.level': s(
    '组织级别|社团级别|活动级别|职务级别|任职级别|职务等级|实践级别',
    'Level of organisation|Activity level|Level of activity',
  ),

  // ------------------------------------------------------------ awards
  'awards.name': s(
    '奖项名称|获奖名称|奖励名称|荣誉名称|奖项|荣誉称号|所获奖项|获奖项目|竞赛名称|比赛名称|赛事名称|奖励|荣誉',
    'Award|Award name|Award title|Name of award|Honour|Honor|Scholarship|Prize|Achievement|Accomplishment|Honour/award',
  ),
  'awards.date': s(
    '获奖时间|获奖日期|获奖年月|颁发时间|颁奖时间|授予时间|时间',
    'Award date|Date awarded|Date received|Date of award|Year awarded|Year received|Date',
    '高考|考试|起止|在职|在校|在读|入职|离职|处分',
  ),
  'awards.level': s(
    '奖项级别|获奖级别|奖励级别|奖项等级|荣誉级别|级别|获奖等级|奖励等级|荣誉等级',
    'Award level|Level of award|Award scope|Level|Award type|Award category',
  ),
  'awards.issuer': s(
    '颁发单位|颁奖单位|颁发机构|授予单位|发奖单位|颁发组织|授予机构|评选单位|主办单位',
    'Issuer|Issued by|Awarding body|Awarded by|Awarding organisation|Granted by|Issuing organisation|Organisation',
  ),
  'awards.description': s(
    '奖项说明|获奖说明|获奖描述|获奖情况|获奖详情|获奖经历|荣誉描述|奖项描述|获奖情况描述|说明|描述',
    'Award description|Description|Details|Award details|Reason for award',
    '其他|其它|补充|备注|情况说明|other|additional',
  ),

  // ------------------------------------------------------------ languages
  'skills.asked': s('是否熟悉该工具', 'Experience with the named tool'),
  'skills.askedYears': s('该工具使用年限', 'Years with the named tool'),
  'languages.asked': s('是否会说该语言', 'Speaks the named language'),
  'education.asked': s('是否具有该学历', 'Holds the named degree'),
  'certificates.asked': s('是否持有该证书', 'Holds the named certificate'),
  'languages.language': s(
    '语种|语言|外语语种|语言种类|外语|语言名称|语言类型|外语类型|外语种类|语言技能|掌握语言|掌握的语言|语言类别|外语类别',
    'Language|Language name|Foreign language|Language spoken',
    // Another language than the first is not answered by the first.
    '其他|其它|面试|笔试|页面|编程|程序|开发|计算机|other|additional|programming|coding|computer|等级|水平|证书|成绩|level|proficiency|certificate|score|test|家庭语言|家庭使用|在家|at home|home language',
  ),
  'languages.proficiency': s(
    '精通程度|熟练程度|掌握程度|语言水平|语言能力|外语水平|掌握情况|水平|熟练度|语言熟练度|外语能力|语言能力等级|外语能力等级|能力等级',
    'Proficiency|Language proficiency|Proficiency level|Fluency|Level|Language level|Skill level',
    '证书|考试|成绩|听说|读写|粤语|方言|闽南|客家|cantonese|certificate|test|exam|score|speaking|listening|reading|writing',
  ),
  // Asked apart from the overall level; the overall level answers them when the applicant gave none.
  'languages.listeningSpeaking': s(
    '听说能力|听说水平|听说|听说程度|口语能力|口语水平|口语|听力口语|听说熟练程度',
    'Speaking and listening|Listening and speaking|Speaking|Spoken|Oral|Speaking level|Spoken proficiency|Oral proficiency|Listening/Speaking|Speaking/Listening',
    '读写|阅读|写作|reading|writing|written',
  ),
  'languages.readingWriting': s(
    '读写能力|读写水平|读写|读写程度|书面能力|书面表达|阅读写作|读写熟练程度',
    'Reading and writing|Writing and reading|Reading|Writing|Written|Written proficiency|Reading/Writing|Writing/Reading',
    '听说|口语|speaking|listening|spoken|oral',
  ),
  'languages.certificate': s(
    '英语水平等级|英语等级|外语等级|语言等级|语言证书|外语证书|英语证书|等级证书|语言考试|语言考试类型|英语考试|考试类型|英语水平考试|英语四六级|四六级|证书|所获证书|已获证书|获得证书',
    'Language certificate|English level|Language test|English test|English test type|Test type|Language qualification|Language exam|English proficiency test|Test taken',
  ),
  'languages.score': s(
    '外语成绩|外语分数|CET-6分数|CET6分数|CET-6成绩|CET6成绩|CET-4分数|CET4分数|CET-4成绩|CET4成绩|成绩|分数|考试成绩|语言成绩|得分|总分|英语成绩|英语分数|四六级成绩|四六级分数|四级成绩|四级分数|六级成绩|六级分数|英语四级分数|英语六级分数|雅思总分|托福总分|雅思总成绩|英语四级成绩|英语六级成绩|专四成绩|专四分数|专八成绩|专八分数|雅思成绩|雅思分数|托福成绩|托福分数|证书成绩',
    'Score|Test score|Overall score|Language score|Result|Band score|IELTS score|TOEFL score|Overall band',
  ),

  // ------------------------------------------------------------ certificates
  'certificates.name': s(
    '证书名称|证书|证书名|资格证书|资格证书名称|技能证书|职业资格|资格证|所获证书|证书/资质',
    'Certificate|Certificate name|Certification|Certification name|Licence|License|Licence/certification|Name of certificate',
    // A named certificate is asked for by itself: the first one on the resume need not be it.
    '编号|日期|颁发|机构|语言|职称|急救|无犯罪|健康证|number|date|issu|language|first aid|rsa|rcg|forklift|police|children|white card|driver|security licen',
  ),
  'certificates.date': s(
    '获得时间|获证时间|获得日期|取得时间|取得日期|发证日期|发证时间|颁发日期|证书获得时间|证书日期',
    'Date obtained|Date issued|Issue date|Date achieved|Date earned|Date of issue|Year obtained|Date',
    '职称|学位|学历|毕业|签证|护照|visa|passport|degree|police',
  ),
  'certificates.issuer': s(
    '发证机构|颁发机构|发证单位|颁发单位|认证机构|发证机关|证书颁发机构',
    'Issuing organisation|Issuing authority|Issuing body|Issued by|Certifying body|Certification body|Issuer',
  ),
  'certificates.number': s(
    '证书编号|证书号|证书号码|编号|证件编号|资格证书编号|证书序号',
    'Certificate number|Certificate no|Certificate ID|Credential ID|Licence number|License number|Registration number|Credential number',
    '毕业|学位|学历|党员|学员|学生|员工|会员|驾|身份|护照|准考|执业|教师|普通话|driver|passport|student|employee|member|medicare|vehicle',
  ),

  'certificates.expiryDate': s(
    '有效期|有效期至|证书有效期|到期日期|到期时间|失效日期|有效期限|证书到期日|有效截止日期',
    'Expiry date|Expiration date|Date of expiry|Expires|Expires on|Valid until|Valid to|Expiry',
  ),

  // ------------------------------------------------------------ skills
  'languages.others': s(
    '其他语言|其它语言|其他外语|其它外语|其他语言能力|其他外语及水平|其他语种|第二外语|第二外语及水平|除英语外的其他外语|小语种',
    'Other languages|Other languages spoken|Additional languages|Languages other than English|What other languages do you speak|Second foreign language|Languages spoken other than English',
  ),
  'languages.english': s(
    '英语水平|英语能力|英语水平及成绩|外语水平及成绩|英语等级及成绩|外语语种及水平|外语语种及等级|外语水平及等级|英语水平及等级',
    'English level|English proficiency|Level of English|English language level|English language proficiency',
    '除英语|其他|其它|第二|other than|second',
  ),
  // Found by the certificate it names; nothing else is worded so.
  'certificates.named': s('所指证书的内容', 'Of the certificate it names'),
  'languages.putonghua': s(
    '普通话水平|普通话等级|普通话水平等级|普通话证书等级|普通话测试等级|普通话水平测试等级|普通话级别|普通话证书',
    'Putonghua level|Putonghua Proficiency Test level',
  ),
  'skills.name': s(
    '擅长的工具|擅长工具|熟练使用的工具|常用工具|技能|技能名称|专业技能|技能名|技能特长|特长|掌握技能|技能/工具|软件技能|工具',
    'Skill|Skill name|Skills|Technical skills|Key skills|Tool|Technology|Technologies|Software|Competencies',
  ),
  'skills.level': s(
    '熟练程度|掌握程度|技能等级|技能水平|熟练度|水平|技能熟练度|掌握水平',
    'Skill level|Proficiency|Level|Competency level|Expertise|Experience level|Rating',
  ),
  'skills.years': s(
    '使用年限|使用年数|使用时间(年)|使用时长(年)|经验年限|年限',
    'Years of experience|Years used|Years of use|Number of years|Years|Years of experience with this skill',
    '月|month',
  ),

  // ------------------------------------------------------------ family
  'family.name': s(
    '姓名|成员姓名|家庭成员姓名|亲属姓名|家属姓名|家人姓名',
    'Name|Family member name|Relative\'s name|Member name|Full name|Name of family member',
  ),
  'family.relationship': s(
    '与本人关系|关系|成员关系|亲属关系|称谓|家庭关系|与本人的关系|与您的关系|与申请人关系|亲属称谓',
    'Relationship|Relationship to you|Relation|Relationship to applicant|Relation to you',
    '状态|status|politic',
  ),
  'family.employer': s(
    '成员工作单位|工作单位|单位|所在单位|单位名称|工作单位名称|就职单位',
    'Employer|Workplace|Company|Organisation|Employer name|Place of work',
    '报考|应聘|意向|申请',
  ),
  'family.position': s(
    '职务|职位|工作职务|职业|岗位|担任职务',
    'Position|Occupation|Job title|Title|Profession',
    // The post applied for is nobody's in the family.
    '应聘|申请|期望|意向|报考|报名|志愿|applying|applied|desired|preferred|expected',
  ),
  'family.phone': s(
    '联系电话|电话|手机|手机号码|联系方式|电话号码|成员电话|家属电话|联系手机',
    'Phone|Phone number|Mobile|Contact number|Telephone|Contact phone',
    '备用|导师|辅导员|老师|alternat|secondary|backup|supervisor|teacher',
  ),
  'family.politicalStatus': s(
    '政治面貌|成员政治面貌|党派|政治身份|家属政治面貌',
    'Political status|Political affiliation|Party affiliation|Political party',
  ),

  'family.birthDate': s(
    '出生日期|出生年月|生日|成员出生日期|出生时间|出生年月日',
    'Date of birth|Birth date|Birthday|DOB',
  ),
  'family.employerAndPosition': s(
    '工作单位及职务|工作单位及职位|单位及职务|单位及职位|工作单位和职务|工作单位、职务|工作单位及岗位|现工作单位及职务|单位职务|工作单位与职务',
    'Employer and position|Employer and occupation|Workplace and position',
  ),
  'family.age': s('年龄|成员年龄|家属年龄', 'Age', '满18|over|under'),
  'family.education': s(
    '学历|文化程度|最高学历|受教育程度|教育程度|成员学历',
    'Education|Education level|Highest education|Highest level of education',
  ),
  'family.address': s(
    '住址|家庭住址|现住址|居住地|现居住地|居住地址|所在城市|所在地|现居地',
    'Address|Home address|Place of residence|Lives in|City',
  ),

  // ------------------------------------------------------------ emergency contact
  'emergencyContact.name': s(
    '紧急联系人|紧急联系人姓名|紧急联络人|应急联系人|紧急联系人名称|联系人|联系人姓名|联络人姓名|姓名',
    'Emergency contact|Emergency contact name|Emergency contact person|Name of emergency contact|Contact name|Next of kin|Next of kin name|Name',
    '第二|备用|second|alternat|邮箱|地址|学院|学校|院系|公司|单位|企业|hr|email|e-mail|address|school|faculty|company|是否|whether|is this',
  ),
  'emergencyContact.nameAndPhone': s(
    '紧急联系人及电话|紧急联系人及联系方式|紧急联系人及联系电话|紧急联系人姓名及电话|紧急联系人姓名及联系方式|紧急联系人/电话|紧急联系人和电话|紧急联系人及手机号',
    'Emergency contact name and number|Emergency contact name and phone|Emergency contact (name and number)|Emergency contact and phone number|Emergency contact name and phone number|Next of kin name and number',
    '',
    '及|和|与|/|and|&',
  ),
  'emergencyContact.relationship': s(
    '与紧急联系人关系|紧急联系人关系|与本人关系|关系|联系人关系|与联系人关系|应急联系人关系',
    'Emergency contact relationship|Relationship to emergency contact|Relationship|Relationship to you|Next of kin relationship',
  ),
  'emergencyContact.phone': s(
    '紧急联系人电话|紧急联系人手机|紧急联系电话|紧急联系方式|联系人电话|联系人手机|应急联系电话|电话|联系电话',
    'Emergency contact phone|Emergency contact number|Emergency phone|Emergency contact mobile|Next of kin phone|Phone|Phone number|Mobile',
    '第二|备用|second|alternat|work phone|office|单位电话|办公',
  ),

  'emergencyContact.email': s(
    '紧急联系人邮箱|紧急联系人电子邮箱|联系人邮箱|应急联系人邮箱',
    'Emergency contact email|Emergency contact email address|Next of kin email|Contact email',
  ),
  'emergencyContact.address': s(
    '紧急联系人地址|紧急联系人住址|联系人地址|联系人住址|应急联系人地址|紧急联系人通讯地址',
    'Emergency contact address|Address of emergency contact|Next of kin address',
  ),

  // ------------------------------------------------------------ referees
  'referees.name': s(
    '推荐人|推荐人姓名|证明人|证明人姓名|担保人|推荐人名称|姓名',
    'Referee|Referee name|Reference name|Name of referee|Reference|Referee full name|Employer referee name|Work referee name|Name',
    'company|organisation|organization|title|position|occupation|relationship|公司|单位|职位|职务|关系|工号|编号|内推|referral|job reference|vacancy|reference number|ref no|employee id|staff id|number|two|three|2|3|两名|两位|details|letter|推荐信',
  ),
  'referees.title': s(
    '推荐人职位|推荐人职务|证明人职位|证明人职务|职位|职务',
    'Referee title|Referee position|Referee job title|Job title|Position|Title|Position/title|Reference title|Reference position|Reference job title|Reference occupation',
  ),
  'referees.company': s(
    '推荐人公司|推荐人单位|证明人单位|证明人公司|公司|单位|所在公司',
    'Referee company|Reference company|Reference employer|Reference organisation|Reference organization|Referee organisation|Referee employer|Referee institution|Reference institution|Company|Organisation|Employer|Institution',
  ),
  'referees.email': s(
    '推荐人邮箱|推荐人邮件|证明人邮箱|邮箱|电子邮箱',
    'Contact email|Contact email address|Employer referee email|Work referee email|Referee email|Referee email address|Reference email|Reference email address|Email|Email address',
    '导师|辅导员|supervisor|advisor',
  ),
  'referees.phone': s(
    '推荐人电话|推荐人手机|证明人电话|证明人手机|联系电话|电话',
    'Referee phone|Employer referee phone|Work referee phone|Referee phone number|Referee mobile|Reference phone|Reference phone number|Phone|Phone number|Mobile|Contact number|Contact phone|Telephone|Daytime phone',
  ),
  'referees.relationship': s(
    '与推荐人关系|与推荐人的关系|与证明人关系|关系|推荐人关系|认识方式',
    'How do you know this referee|How do you know this person|How do you know them|Relationship to referee|Relationship|Capacity known|Relationship with referee|Referee relationship',
    '工号|编号|内推|referral|employee id|staff id|number',
  ),  'referees.yearsKnown': s(
    '认识年限|认识时间|相识年限|认识多久|相识时间',
    'Years known|How long have you known this person|How long have you known them|How long have you known this referee|Length of relationship|Number of years known',
  ),
};
