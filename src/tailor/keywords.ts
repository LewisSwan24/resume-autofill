// What a job description asks for, in the words a resume would use. Known skills are looked up in the list below, in
// Chinese and English and by their short names; the rest are names the text itself marks out or keeps repeating.

/** One skill per line, its names split by a bar. Any of them in the resume answers any of them in the job. */
const SKILLS = `
JavaScript|JS
TypeScript|TS
Python
Java
C++|CPP
C#|CSharp
C语言
Golang|Go语言
Rust
Kotlin
Swift
Objective-C
PHP
Ruby
Scala
MATLAB
SAS
SPSS
Stata
R语言
Shell|Bash
SQL
NoSQL
HTML|HTML5
CSS|CSS3
React|React.js|ReactJS
React Native
Vue|Vue.js|Vue3
Angular
Svelte
Next.js|NextJS
Node.js|NodeJS|Node
Express.js
Spring Boot|SpringBoot
Spring Cloud|SpringCloud
Spring
MyBatis
Django
Flask
FastAPI
.NET|ASP.NET
Laravel
Flutter
Android|安卓开发
iOS|iOS开发
小程序|微信小程序|mini program
Unity|Unity3D
Unreal|Unreal Engine|虚幻引擎
OpenGL
WebGL|Three.js
MySQL
PostgreSQL|Postgres
Oracle
SQL Server
MongoDB
Redis
Elasticsearch
ClickHouse
Hadoop
Hive
Spark
Flink
Kafka
RabbitMQ
Airflow
dbt
Snowflake
Databricks
BigQuery
Tableau
Power BI|PowerBI
Looker
Excel
VBA
PowerPoint|PPT
Microsoft Office|Office软件|办公软件|Office办公
Docker
Kubernetes|K8s
Terraform
Ansible
Jenkins
GitLab
Git
CI/CD|持续集成|continuous integration
Linux
AWS|Amazon Web Services
Azure
GCP|Google Cloud
阿里云|Alibaba Cloud
微服务|microservices
分布式|分布式系统|distributed systems
高并发|high concurrency
RESTful|REST API|REST APIs
GraphQL
gRPC
自动化测试|test automation|automated testing
性能测试|performance testing
单元测试|unit testing
功能测试|functional testing
Selenium
Playwright
Cypress
JMeter
Postman
网络安全|信息安全|cyber security|cybersecurity|information security
渗透测试|penetration testing
机器学习|machine learning
深度学习|deep learning
强化学习|reinforcement learning
自然语言处理|NLP|natural language processing
计算机视觉|computer vision
大语言模型|大模型|LLM|LLMs|large language model|large language models
生成式AI|generative AI|GenAI|AIGC
提示词工程|prompt engineering
推荐系统|recommender systems
PyTorch
TensorFlow
scikit-learn|sklearn
pandas
NumPy
OpenCV
数据分析|data analysis|data analytics
数据挖掘|data mining
数据可视化|data visualisation|data visualization
数据仓库|数仓|data warehouse|data warehousing
数据建模|data modelling|data modeling
数据治理|data governance
ETL
统计分析|statistical analysis|统计学
A/B测试|AB测试|A/B testing|AB test
商业分析|business analysis
需求分析|requirements analysis|requirements gathering
用户研究|用户调研|user research
可用性测试|usability testing
市场调研|市场研究|market research
竞品分析|competitor analysis|competitive analysis
产品设计|product design
产品规划|product planning|product roadmap
产品管理|product management
原型设计|prototyping|wireframing
交互设计|interaction design
视觉设计|visual design
平面设计|graphic design
UI设计|UI design
UX设计|UX design|用户体验|user experience
设计系统|design system|design systems
Figma
Sketch
Axure
Adobe XD
Photoshop|PS软件
Illustrator
InDesign
After Effects
Premiere|Premiere Pro
剪映
视频剪辑|video editing
CAD|AutoCAD
SolidWorks
CATIA
Revit
BIM
ANSYS
有限元|finite element analysis|FEA
Blender
Maya
3ds Max
PLC
单片机|microcontroller
嵌入式|embedded systems|embedded
FPGA
Verilog
PCB
电路设计|circuit design
机械设计|mechanical design
工艺设计|process design
质量管理|quality management
质量控制|quality control|quality assurance
六西格玛|Six Sigma
精益生产|lean manufacturing
供应链|供应链管理|supply chain
采购|procurement
物流|logistics
仓储管理|warehouse management
SAP
ERP
CRM
Salesforce
HubSpot
项目管理|project management
PMP
敏捷|敏捷开发|agile
Scrum
Jira
Confluence
Notion
跨部门协作|跨部门沟通|cross-functional
利益相关者|stakeholder management|stakeholder engagement
客户关系|客户关系管理|client relationship|customer relationship
客户服务|customer service|customer support
客户成功|customer success
销售|sales
商务拓展|商务谈判|business development|BD
渠道管理|渠道拓展
电商|电子商务|e-commerce|ecommerce
直播|直播运营|直播带货
用户运营|用户增长|user growth|growth marketing
内容运营|content operations
新媒体|新媒体运营|social media
活动策划|活动运营|event planning|event management
社群运营|community management
文案|文案撰写|copywriting
内容营销|content marketing
数字营销|digital marketing
品牌|品牌营销|brand marketing|branding
公关|公共关系|public relations
SEO|搜索引擎优化|search engine optimisation|search engine optimization
SEM
Google Analytics|GA4
Google Ads
广告投放|media buying|信息流投放
财务分析|financial analysis
财务报表|financial statements|financial reporting
财务建模|financial modelling|financial modeling
估值|valuation
会计|accounting
审计|audit|auditing
税务|taxation|tax
预算|预算管理|budgeting
成本控制|成本核算|cost control|cost accounting
风险管理|风控|risk management
合规|compliance
尽职调查|due diligence
投资研究|行业研究|equity research|industry research
量化|quantitative
CPA|注册会计师
CFA
ACCA
法律职业资格|司法考试
合同审核|contract review|contract management
知识产权|intellectual property
人力资源|human resources|HR
招聘|recruitment|recruiting
薪酬绩效|绩效管理|compensation and benefits|performance management
员工培训|培训体系
员工关系|employee relations
行政管理|行政|office administration
档案管理|records management
英语|English
CET-4|英语四级|大学英语四级
CET-6|英语六级|大学英语六级
雅思|IELTS
托福|TOEFL
日语|Japanese
普通话|Mandarin
粤语|Cantonese
翻译|translation
沟通能力|communication skills
团队合作|团队协作|teamwork
领导力|leadership
解决问题|问题解决|problem solving|problem-solving
逻辑思维|analytical skills|analytical thinking
时间管理|time management
抗压能力|work under pressure
学习能力|快速学习|fast learner
教学|teaching
课程设计|curriculum design|curriculum development
临床|clinical
护理|nursing
药品注册|regulatory affairs
实验设计|experimental design
PCR
HPLC
细胞培养|cell culture
GMP
GIS|ArcGIS|QGIS
施工管理|construction management
工程造价|造价|cost estimation|quantity surveying
安全管理|安全生产|workplace safety|WHS|OHS
可持续发展|sustainability
ESG
驾照|驾驶证|driver's licence|driver's license|driver licence
`;

const GROUPS: readonly string[][] = SKILLS.trim().split('\n').map((line) => line.split('|'));

const escapeText = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isLatin = (s: string) => /^[\x20-\x7e]+$/.test(s);

/** A Latin name counts only as a word of its own: Java is not in JavaScript, nor R in Rust. */
const patternOf = (name: string): RegExp => {
  if (!isLatin(name)) return new RegExp(escapeText(name), 'gi');
  // BD, HR and SQL are names only in capitals.
  const flags = name.length <= 3 && name === name.toUpperCase() ? 'g' : 'gi';
  return new RegExp(`(?<![A-Za-z0-9])${escapeText(name).replace(/ /g, '[\\s-]+')}(?![A-Za-z0-9+#]|\\.[A-Za-z])`, flags);
};
const cache = new Map<string, RegExp>();
const cachedPattern = (name: string): RegExp => {
  let pattern = cache.get(name);
  if (!pattern) cache.set(name, (pattern = patternOf(name)));
  pattern.lastIndex = 0;
  return pattern;
};

const PATTERNS: readonly { names: string[]; patterns: RegExp[] }[] = GROUPS.map((names) => ({ names, patterns: names.map(patternOf) }));

const STOP_EN = new Set(
  `a an and are as at be by can do for from has have if in into is it its may more most must no not of on or our out own per role so some such than that the their them they this to up us via was we well were what when where which who will with work working would you your about after all also any across along among around based being between both but each every first good great high how including join key like looking make making new need next offer one opportunity other over part people plus preferred provide required requirements responsibilities strong successful support team teams through time together under understanding use using want within years year experience experienced experiences skill skills ability able candidate candidates company business environment knowledge qualifications qualification degree bachelor master day days week month job jobs position positions apply application applications employer equal culture benefits salary location description please including excellent proven related relevant minimum ideal passion passionate help ensure drive build develop developing development manage managing lead leading deliver delivering create creating world global leader best fast growing dynamic innovative opportunity opportunities full part-time full-time hybrid remote onsite office daily regular level senior junior graduate intern internship department industry professional personal career growth impact mission values january february march april june july august september october november december monday tuesday wednesday thursday friday saturday sunday australia australian sydney melbourne brisbane perth adelaide canberra hobart darwin nsw vic qld tas act nt wa sa singapore london china chinese zealand super superannuation annum aud usd cny rmb hr ceo cv resume cover letter closing closes date note rights citizen permanent resident visa analyst engineer developer manager designer officer coordinator consultant assistant specialist associate administrator executive advisor technician representative`.split(/\s+/),
);
const STOP_ZH = new Set(
  '工作 经验 负责 参与 具备 熟悉 掌握 良好 优先 要求 职责 能力 学历 以上 相关 团队 岗位 职位 公司 我们 你将 进行 完成 以及 或者 并且 能够 可以 具有 较强 优秀 一定 根据 通过 提供 支持 协助 推动 制定 执行 落地 日常 专业 本科 硕士 大专 毕业 应届 应届生 实习 实习生 全职 兼职 年龄 性别 不限 福利 待遇 薪资 五险 一金 双休 地点 城市 时间 每周 描述 任职 资格 条件 加入 发展 平台 机会 环境 业务 行业 部门 领导 同事 其他 方面 问题 方案 需求 项目 产品 用户 客户 数据 系统 技术 管理 分析 设计 开发 运营 市场 内容 使用 了解 精通 熟练 擅长 善于 热爱 认真 细心 积极 主动 责任 责任心 沟通 协作 合作 学习 思维 意识 精神 态度 者优先 至少 及以上 左右 包括 但不 限于 等等 需要 必须 确保 保证 提升 提高 优化 维护 跟进 对接 整理 收集 撰写 输出 参加 组织 协调 招聘 校招 校园招聘 社招 内推 内推码 投递 简历 截止 链接 邮箱 邮件 官网 专业优先'.split(' '),
);

const WANTED = /required|must|essential|proficien|精通|熟练|熟悉|掌握|核心|必备|必须/i;
const NICE = /preferred|nice to have|bonus|desirable|优先|加分/i;

const HOW_TO_APPLY = /https?:\/\/|@|内推码|投递|截止|报名|邮箱|\b(?:closing date|applications? close|apply (?:at|via|here|now)|referral code)\b/i;
const A_DEGREE = /\b(?:degree|bachelor|master|tertiary|qualifications?)\b/i;

interface Found {
  display: string;
  weight: number;
  known: boolean;
}

function chineseWords(text: string): string[] {
  const han = text.replace(/[^\u4e00-\u9fff]+/g, ' ');
  if (typeof Intl === 'undefined' || !('Segmenter' in Intl)) return [];
  return Array.from(new Intl.Segmenter('zh', { granularity: 'word' }).segment(han), (s) => s.segment).filter((w) => w.length >= 2 && !STOP_ZH.has(w));
}

/** The names a job asks for, the most telling first. */
export function findKeywords(jobText: string, max: number): string[] {
  const found = new Map<string, Found>();
  const lines = jobText.split(/\r?\n/);
  const worth = (line: string) => (WANTED.test(line) ? 1.5 : 1) * (NICE.test(line) ? 0.8 : 1);

  PATTERNS.forEach(({ patterns }, group) => {
    let weight = 0;
    let display = '';
    for (const line of lines) {
      for (const pattern of patterns) {
        const hits = line.match(pattern);
        if (!hits) continue;
        // The longest way of saying it on the page: 数据分析 before 分析, Spring Boot before Spring.
        if (hits[0].length > display.length) display = hits[0];
        weight += (weight === 0 ? 3 : 0.5 * hits.length) * worth(line);
      }
    }
    if (weight > 0) found.set(`#${group}`, { display, weight, known: true });
  });
  // Spring, when the page only says Spring Boot, is the same ask twice.
  for (const [key, f] of found) {
    const inner = f.display.toLowerCase();
    if ([...found.values()].some((g) => g !== f && g.display.length > f.display.length && g.weight >= f.weight && g.display.toLowerCase().includes(inner))) found.delete(key);
  }
  const known = [...found.values()].map((f) => f.display.toLowerCase());

  const counted = new Map<string, Found & { n: number; marked: boolean }>();
  const count = (word: string, line: string, marked: boolean) => {
    const key = word.toLowerCase();
    const prev = counted.get(key);
    if (prev) {
      prev.n++;
      prev.weight += worth(line);
      prev.marked ||= marked;
    } else counted.set(key, { display: word, weight: worth(line), known: false, n: 1, marked });
  };
  for (const [n, line] of lines.entries()) {
    // Where to apply and by when, and the fields of a degree, name nothing to be able to do.
    if (HOW_TO_APPLY.test(line)) continue;
    const aboutTheDegree = A_DEGREE.test(line);
    // The job's title, the company and the town, at the top of a post.
    const heads = n < 4 && line.trim().length <= 60 && !/^\s*[•·*\-–]/.test(line);
    // 15k-25k is a wage: letters right after a figure begin no name.
    for (const m of line.matchAll(/(?<![A-Za-z0-9])[A-Za-z][A-Za-z0-9+#.-]{1,24}/g)) {
      const word = m[0].replace(/[.\-]+$/, '');
      const lower = word.toLowerCase();
      if (word.length < 2 || STOP_EN.has(lower) || known.some((k) => k.split(/[\s/-]+/).includes(lower))) continue;
      // A name of something: capitals or digits inside it, or a capital in the middle of a sentence.
      const before = line.slice(0, m.index).trimEnd();
      const midSentence = before !== '' && !/[.!?:：。；;•*-]$/.test(before);
      const marked = /[A-Z].*[A-Z0-9]|[a-z][A-Z]|\d|[+#]/.test(word) || (/^[A-Z]/.test(word) && midSentence);
      if ((heads || aboutTheDegree) && !/[A-Z].*[A-Z]|[a-z][A-Z]|[+#]/.test(word)) continue;
      count(word, line, marked);
    }
    for (const word of chineseWords(line)) if (!known.some((k) => k.includes(word))) count(word, line, false);
  }
  for (const [key, c] of counted) if (c.marked || (c.n >= 2 && c.display.length >= (isLatin(c.display) ? 4 : 2))) found.set(key, { ...c, weight: c.weight * (c.marked ? 1.2 : 0.7) });

  return [...found.values()]
    .sort((a, b) => b.weight - a.weight || b.display.length - a.display.length)
    .slice(0, max)
    .map((f) => f.display);
}

/** A name on the list of tools and skills, and not only a word that holds one. */
export const namesTool = (name: string): boolean => {
  const lower = name.trim().toLowerCase().replace(/\s+/g, ' ');
  return GROUPS.some((names) => names.some((n) => n.toLowerCase() === lower));
};

/** The other names of a keyword, itself first. */
export function namesFor(keyword: string): readonly string[] {
  const lower = keyword.toLowerCase();
  const group = GROUPS.find((names) => names.some((n) => n.toLowerCase() === lower.replace(/\s+/g, ' ')));
  return group ? [keyword, ...group.filter((n) => n.toLowerCase() !== lower)] : [keyword];
}

/** The resume says it, under this name or another. */
export function mentions(text: string, keyword: string): boolean {
  return namesFor(keyword).some((name) => cachedPattern(name).test(text));
}
