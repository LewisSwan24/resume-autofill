// Names with one usual translation, for starting a resume in the other language: majors, jobs, languages, cities, common
// awards and certificates. Whole names only: a sentence is never put together from these. Pure data.

const T = (rows: string): readonly (readonly [string, string])[] =>
  rows
    .trim()
    .split(/\s*\n\s*|\s*;\s*/)
    .filter(Boolean)
    .map((row) => row.split('=') as [string, string]);

const TERMS: readonly (readonly [string, string])[] = [
  // ---- majors
  ...T(`计算机科学与技术=Computer Science and Technology; 计算机科学=Computer Science; 软件工程=Software Engineering; 网络工程=Network Engineering; 信息安全=Information Security; 网络空间安全=Cyber Security
    物联网工程=Internet of Things Engineering; 人工智能=Artificial Intelligence; 数据科学与大数据技术=Data Science and Big Data Technology; 数据科学=Data Science; 信息管理与信息系统=Information Management and Information Systems; 信息技术=Information Technology
    电子信息工程=Electronic Information Engineering; 电子科学与技术=Electronic Science and Technology; 通信工程=Communication Engineering; 微电子科学与工程=Microelectronics Science and Engineering; 自动化=Automation; 电气工程及其自动化=Electrical Engineering and Automation; 电气工程=Electrical Engineering
    机械工程=Mechanical Engineering; 机械设计制造及其自动化=Mechanical Design, Manufacturing and Automation; 车辆工程=Vehicle Engineering; 工业工程=Industrial Engineering; 工业设计=Industrial Design; 材料科学与工程=Materials Science and Engineering
    土木工程=Civil Engineering; 建筑学=Architecture; 城乡规划=Urban and Rural Planning; 工程管理=Construction Management; 工程造价=Construction Cost Engineering; 环境工程=Environmental Engineering; 环境科学=Environmental Science; 化学工程与工艺=Chemical Engineering and Technology; 应用化学=Applied Chemistry
    数学与应用数学=Mathematics and Applied Mathematics; 应用数学=Applied Mathematics; 统计学=Statistics; 应用统计学=Applied Statistics; 物理学=Physics; 化学=Chemistry; 生物科学=Biological Sciences; 生物技术=Biotechnology; 生物工程=Bioengineering; 心理学=Psychology; 应用心理学=Applied Psychology
    临床医学=Clinical Medicine; 护理学=Nursing; 药学=Pharmacy; 公共卫生=Public Health; 预防医学=Preventive Medicine; 口腔医学=Stomatology; 食品科学与工程=Food Science and Engineering
    经济学=Economics; 金融学=Finance; 金融工程=Financial Engineering; 国际经济与贸易=International Economics and Trade; 会计学=Accounting; 财务管理=Financial Management; 审计学=Auditing; 保险学=Insurance; 工商管理=Business Administration; 市场营销=Marketing; 人力资源管理=Human Resource Management
    电子商务=E-commerce; 物流管理=Logistics Management; 供应链管理=Supply Chain Management; 旅游管理=Tourism Management; 酒店管理=Hotel Management; 国际商务=International Business; 公共管理=Public Administration; 行政管理=Administrative Management; 项目管理=Project Management
    法学=Law; 社会学=Sociology; 社会工作=Social Work; 政治学=Political Science; 国际关系=International Relations; 教育学=Education; 学前教育=Early Childhood Education; 小学教育=Primary Education; 体育教育=Physical Education
    汉语言文学=Chinese Language and Literature; 汉语国际教育=Teaching Chinese to Speakers of Other Languages; 英语=English; 商务英语=Business English; 翻译=Translation and Interpreting; 日语=Japanese; 新闻学=Journalism; 传播学=Communication; 广告学=Advertising; 网络与新媒体=Internet and New Media; 历史学=History; 哲学=Philosophy
    视觉传达设计=Visual Communication Design; 环境设计=Environmental Design; 产品设计=Product Design; 数字媒体艺术=Digital Media Arts; 数字媒体技术=Digital Media Technology; 动画=Animation; 交互设计=Interaction Design; 服装与服饰设计=Fashion Design; 音乐学=Musicology; 广播电视编导=Radio and Television Directing`),
  // ---- jobs
  ...T(`软件工程师=Software Engineer; 前端工程师=Front-end Engineer; 前端开发工程师=Front-end Developer; 后端工程师=Back-end Engineer; 后端开发工程师=Back-end Developer; 全栈工程师=Full-stack Engineer; 测试工程师=Test Engineer; 运维工程师=Operations Engineer; 算法工程师=Algorithm Engineer; 数据工程师=Data Engineer
    数据分析师=Data Analyst; 数据科学家=Data Scientist; 商业分析师=Business Analyst; 产品经理=Product Manager; 产品助理=Product Assistant; 项目经理=Project Manager; 项目助理=Project Assistant; 产品运营=Product Operations; 用户运营=User Operations; 内容运营=Content Operations; 新媒体运营=Social Media Specialist; 运营专员=Operations Specialist
    UI设计师=UI Designer; UX设计师=UX Designer; 用户体验设计师=User Experience Designer; 交互设计师=Interaction Designer; 平面设计师=Graphic Designer; 视觉设计师=Visual Designer; 产品设计师=Product Designer; 游戏策划=Game Designer; 游戏设计师=Game Designer
    市场专员=Marketing Specialist; 市场经理=Marketing Manager; 市场助理=Marketing Assistant; 销售代表=Sales Representative; 销售经理=Sales Manager; 客户经理=Account Manager; 客服专员=Customer Service Representative; 人力资源专员=Human Resources Specialist; 招聘专员=Recruiter; 行政助理=Administrative Assistant; 行政专员=Administrative Officer
    会计=Accountant; 出纳=Cashier; 审计助理=Audit Assistant; 审计员=Auditor; 财务分析师=Financial Analyst; 管理培训生=Management Trainee; 研究助理=Research Assistant; 助教=Teaching Assistant; 教师=Teacher; 家教=Private Tutor; 翻译员=Translator; 编辑=Editor; 记者=Journalist; 律师助理=Legal Assistant; 护士=Registered Nurse; 店员=Shop Assistant; 收银员=Cashier; 服务员=Waiter
    实习生=Intern; 软件开发实习生=Software Development Intern; 产品经理实习生=Product Manager Intern; 数据分析实习生=Data Analyst Intern; 运营实习生=Operations Intern; 市场实习生=Marketing Intern; 设计实习生=Design Intern; 志愿者=Volunteer; 负责人=Lead; 组长=Team Leader; 队长=Team Captain; 成员=Member; 项目负责人=Project Lead; 组员=Team Member; 独立完成=Sole contributor`),
  // ---- student life, awards, certificates
  ...T(`学生会=Student Union; 学生会主席=President of the Student Union; 主席=President; 副主席=Vice President; 部长=Head of Department; 副部长=Deputy Head of Department; 干事=Officer; 班长=Class Monitor; 团支书=Secretary of the Youth League Branch; 学习委员=Study Representative; 社长=Club President; 会长=President; 青年志愿者协会=Young Volunteers Association
    国家奖学金=National Scholarship; 国家励志奖学金=National Encouragement Scholarship; 校级奖学金=University Scholarship; 一等奖学金=First-class Scholarship; 二等奖学金=Second-class Scholarship; 三等奖学金=Third-class Scholarship; 三好学生=Merit Student; 优秀学生干部=Outstanding Student Leader; 优秀毕业生=Outstanding Graduate; 优秀志愿者=Outstanding Volunteer; 优秀毕业论文=Outstanding Graduation Thesis
    全国大学生数学建模竞赛=China Undergraduate Mathematical Contest in Modeling; 蓝桥杯=Lanqiao Cup; 教育部=Ministry of Education
    驾驶证=Driver's Licence; 教师资格证=Teacher Qualification Certificate; 初级会计职称=Junior Accounting Title; 注册会计师=Certified Public Accountant; 普通话二级甲等=Putonghua Proficiency Level 2-A; 普通话二级乙等=Putonghua Proficiency Level 2-B; 全国计算机等级考试二级=National Computer Rank Examination Level 2; 计算机二级=National Computer Rank Examination Level 2`),
  // ---- languages, skills
  ...T(`普通话=Mandarin; 中文=Chinese; 汉语=Chinese; 粤语=Cantonese; 英文=English; 日文=Japanese; 韩语=Korean; 法语=French; 德语=German; 西班牙语=Spanish; 俄语=Russian; 葡萄牙语=Portuguese; 意大利语=Italian; 阿拉伯语=Arabic; 越南语=Vietnamese; 泰语=Thai; 印尼语=Indonesian
    数据分析=Data analysis; 机器学习=Machine learning; 深度学习=Deep learning; 自然语言处理=Natural language processing; 计算机视觉=Computer vision; 用户研究=User research; 原型设计=Prototyping; 需求分析=Requirements analysis; 竞品分析=Competitor analysis; 视频剪辑=Video editing; 摄影=Photography; 文案写作=Copywriting; 客户服务=Customer service; 数据可视化=Data visualisation; 数据库=Databases; 办公软件=Microsoft Office; 团队管理=Team management; 沟通=Communication
    熟练=Proficient; 精通=Expert; 熟悉=Familiar; 了解=Basic; 掌握=Proficient`),
  // ---- places
  ...T(`中国=China; 中国大陆=China; 中国香港=Hong Kong; 香港=Hong Kong; 中国澳门=Macau; 澳门=Macau; 中国台湾=Taiwan; 台湾=Taiwan; 澳大利亚=Australia; 新西兰=New Zealand; 美国=United States; 英国=United Kingdom; 加拿大=Canada; 新加坡=Singapore; 日本=Japan; 韩国=South Korea; 德国=Germany; 法国=France
    北京=Beijing; 上海=Shanghai; 广州=Guangzhou; 深圳=Shenzhen; 杭州=Hangzhou; 南京=Nanjing; 苏州=Suzhou; 成都=Chengdu; 重庆=Chongqing; 武汉=Wuhan; 西安=Xi'an; 天津=Tianjin; 长沙=Changsha; 郑州=Zhengzhou; 青岛=Qingdao; 大连=Dalian; 厦门=Xiamen; 宁波=Ningbo; 合肥=Hefei; 济南=Jinan; 沈阳=Shenyang; 哈尔滨=Harbin; 长春=Changchun; 福州=Fuzhou; 昆明=Kunming; 无锡=Wuxi; 佛山=Foshan; 东莞=Dongguan; 珠海=Zhuhai; 南昌=Nanchang; 南宁=Nanning; 贵阳=Guiyang; 太原=Taiyuan; 石家庄=Shijiazhuang; 兰州=Lanzhou; 海口=Haikou
    悉尼=Sydney; 墨尔本=Melbourne; 珀斯=Perth; 阿德莱德=Adelaide; 堪培拉=Canberra; 奥克兰=Auckland; 伦敦=London; 纽约=New York; 东京=Tokyo; 首尔=Seoul; 多伦多=Toronto; 温哥华=Vancouver
    广东=Guangdong; 浙江=Zhejiang; 江苏=Jiangsu; 山东=Shandong; 四川=Sichuan; 湖北=Hubei; 湖南=Hunan; 河南=Henan; 河北=Hebei; 福建=Fujian; 安徽=Anhui; 江西=Jiangxi; 辽宁=Liaoning; 黑龙江=Heilongjiang; 陕西=Shaanxi; 山西=Shanxi; 云南=Yunnan; 贵州=Guizhou; 甘肃=Gansu; 海南=Hainan`),
  // ---- lines of business, departments
  ...T(`互联网=Internet; 金融=Finance; 银行=Banking; 教育=Education; 医疗=Healthcare; 制造业=Manufacturing; 房地产=Real estate; 零售=Retail; 物流=Logistics; 咨询=Consulting; 广告=Advertising; 游戏=Games; 汽车=Automotive; 能源=Energy; 餐饮=Hospitality; 政府=Government; 快消=Consumer goods; 电信=Telecommunications
    技术部=Engineering; 研发部=Research and Development; 产品部=Product; 市场部=Marketing; 销售部=Sales; 运营部=Operations; 设计部=Design; 人力资源部=Human Resources; 人事部=Human Resources; 财务部=Finance; 行政部=Administration; 客服部=Customer Service; 宣传部=Publicity; 组织部=Organisation; 外联部=External Relations; 学习部=Academic Affairs`),
];

const toEn = new Map<string, string>();
const toZh = new Map<string, string>();
for (const [zh, en] of TERMS) {
  if (!toEn.has(zh)) toEn.set(zh, en);
  if (!toZh.has(en.toLowerCase())) toZh.set(en.toLowerCase(), zh);
}

const HAN = /\p{Script=Han}/u;

/** The usual name in the other language, or null when this one is not known for sure. */
export function termIn(language: 'zh' | 'en', text: string): string | null {
  const plain = text.normalize('NFKC').replace(/\s+/g, ' ').trim();
  if (!plain) return null;
  if (language === 'zh') return HAN.test(plain) ? plain : (toZh.get(plain.toLowerCase()) ?? null);
  if (!HAN.test(plain)) return plain;
  const bare = plain.replace(/\s/g, '');
  return toEn.get(bare) ?? toEn.get(bare.replace(/(?:省|市|专业)$/, '')) ?? null;
}
