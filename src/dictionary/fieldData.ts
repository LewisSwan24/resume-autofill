// Hand-written zh/en label synonyms for the single-instance modules (basics, contact, work rights,
// job intention, diversity, free-text modules, attachments). Array modules live in fieldDataModules.ts.
//
// Conventions
// - Entries are matched after `normalizeLabel`, so punctuation/asterisks/"请输入" need not be listed.
// - zh/en are split by "|" for compactness; the arrays are built by `s()`.
// - `exclude` words veto the whole key when the label contains them (prefix match for latin words).
// - Synonyms of ≤ 1 CJK char or ≤ 2 latin chars are exact-only (see isExactOnlySynonym in fields.ts).

export interface FieldSynonym {
  zh: string[];
  en: string[];
  /** Words that veto this key when present in the label (e.g. "家庭" for basics.familyName). */
  exclude?: string[];
  /** Words of which the label must have one, or the key is vetoed: "citizen or permanent resident" is not "citizen". */
  require?: string[];
}

export const s = (zh: string, en: string, exclude = '', require = ''): FieldSynonym => {
  const split = (v: string) => v.split('|').map((x) => x.trim()).filter(Boolean);
  const out: FieldSynonym = { zh: split(zh), en: split(en) };
  if (exclude) out.exclude = split(exclude);
  if (require) out.require = split(require);
  return out;
};

/** Labels that belong to an organisation/other entity rather than a person's own name. */
/** Words that make a name, phone or email someone else's, among the applicant's own questions. */
const OTHER_PEOPLE = '父亲|母亲|配偶|导师|领导|上级|家长|监护人|亲属|家属|联系人|hr姓名|hr电话|hr手机|hr邮箱|father|mother|spouse|guardian|parent|supervisor';
const NOT_PERSON = `${OTHER_PEOPLE}|` + '同事|上级|领导|主管|经理|老板|colleague|coworker|co-worker|supervisor|manager|公司|单位|学校|院校|项目|奖|证书|组织|社团|推荐人|证明人|紧急|联系人|家庭|家属|亲属|company|employer|school|university|institution|project|award|certificate|organi|referee|emergency|contact|family member|file name|user name|username';
/** Region-ish qualifiers that make a plain "city / province / country" label something else. */
const OTHER_PLACE = '籍贯|高考|考生|户口|户籍|生源|出生|学校|院校|公司|单位|期望|意向|工作|birth|school|university|company|employer|work|preferred|desired|expected';

export const PERSONAL_FIELD_SYNONYMS: Record<string, FieldSynonym> = {
  // ------------------------------------------------------------ basics
  'basics.fullName': s(
    '姓名|全名|真实姓名|中文姓名|姓名中文|姓名/称呼|姓名全称|您的姓名|申请人姓名|应聘者姓名|求职者姓名|本人姓名|考生姓名|报考人姓名|报名人姓名|候选人姓名|氏名|氏名(漢字)|氏名(汉字)',
    'Full name|Name|Your name|Your full name|Legal name|Full legal name|Applicant name|Candidate name|Name as per ID',
    `姓氏|英文|昵称|名字拼音|课程|first|last|middle|given|family|surname|preferred|nick|english|${NOT_PERSON}`,
  ),
  'basics.familyName': s(
    '姓|姓氏|中文姓|中文姓氏|姓(中文)',
    'Family name(s) - Local Script|Family name - Local Script|Last name - Local Script|Last name|Surname|Family name|Lastname|Last name/surname|Family name/surname',
    '家庭|家人|家属|拼音|英文|family member|family background|family info|family detail|family contact|pinyin|in english|english',
  ),
  'basics.givenName': s(
    '名|名字|中文名|名(中文)',
    'Given name(s) - Local Script|Given name - Local Script|First name - Local Script|First name|Given name|Given names|Given name(s)|Forename|Firstname|First/given name|Legal first name',
    '昵称|公司|学校|项目|拼音|英文|nick|company|school|project|pinyin|in english|english',
  ),
  'basics.salutation': s(
    '称谓|尊称|称谓(先生/女士)',
    'Title|Salutation|Prefix|Name prefix|Honorific|Courtesy title|Mr/Ms',
    '职位|岗位|职务|代词|job|position|role|pronoun',
  ),
  'basics.middleName': s(
    '中间名|中间名字',
    'Middle name|Middle names|Middle name(s)|Middle initial|Second name',
  ),
  'basics.preferredName': s(
    '常用名|昵称|称呼|希望的称呼|惯用名',
    'Preferred name|Preferred first name|Nickname|Known as|What should we call you|Preferred name (if different)|name you\'d prefer us to use|name you would prefer us to use|name would you prefer us to use',
    '曾用',
  ),
  'basics.englishName': s(
    '英文名|英文姓名|英文名字|姓名(英文)|氏名(英文)',
    'English name|Preferred English name|Name in English|Western name|English first name',
    '学校|院校|公司|单位|拼音|school|university|company|employer|pinyin',
  ),
  // A name in Latin letters is not an English name: Zhang San, and not Kevin.
  'basics.chineseName': s(
    '姓名(中文)|姓名(汉字)',
    'Chinese name|Name in Chinese|Name (Chinese)|Chinese characters of your name|Name in Chinese characters|Full name in Chinese',
    'pinyin|roman|拼音',
  ),
  'basics.asked': s('是否为该身份', 'Is of the named status'),
  'jobIntention.asked': s('能否在该日期到岗', 'Can start by the named date'),
  'jobIntention.dayTime': s('该日可工作时间', 'Times free on the named day'),
  'basics.namePinyin': s(
    '姓名拼音|拼音姓名|拼音|姓名(拼音)|姓名全拼|姓名汉语拼音|名字拼音|中文名拼音|中文姓名拼音|拼音全名|汉语拼音|护照姓名',
    'Name in pinyin|Pinyin name|Name (Pinyin)|Full name in pinyin|Romanised name|Romanized name|Chinese name in pinyin',
    '学校|院校|公司|单位|school|university|company|employer',
  ),
  'basics.familyNamePinyin': s(
    '姓拼音|姓(拼音)|姓氏拼音|姓氏(拼音)|拼音姓|姓的拼音|姓(汉语拼音)|姓(英文)|英文姓|英文姓氏|姓氏(英文)|姓(英文/拼音)|姓(拼音/英文)',
    'Family name(s) - Western Script|Family name - Western Script|Last name - Western Script|Surname (Pinyin)|Last name (Pinyin)|Family name (Pinyin)|Surname in pinyin|Last name in English|Surname in English|Family name in English|English surname|English last name',
    '学校|院校|公司|单位|家庭|school|university|company|employer',
  ),
  'basics.givenNamePinyin': s(
    '名拼音|名(拼音)|拼音名|名的拼音|名(汉语拼音)|名(英文)|名(英文/拼音)|名(拼音/英文)',
    'Given name(s) - Western Script|Given name - Western Script|First name - Western Script|Given name (Pinyin)|First name (Pinyin)|Given name in pinyin|First name in pinyin|Given name in English|First name in English',
    '学校|院校|公司|单位|school|university|company|employer',
  ),
  'basics.pronouns': s(
    '代词|人称代词|性别代词|称谓代词',
    'Pronouns|Preferred pronouns|Your pronouns|Personal pronouns|Gender pronouns',
  ),
  'basics.gender': s(
    '性别|您的性别|性别(男/女)|性别男女',
    'Gender|Sex|Your gender|Gender (male/female)|Legal sex|Please indicate your gender|Indicate your gender|What is your gender',
    '认同|identity|identify|orientation|pronoun',
  ),
  'basics.birthDate': s(
    '出生日期|出生年月|出生年月日|生日|出生时间|出生日|出生年份|出生月份|出生日期(年龄)',
    'Date of birth|DOB|Birth date|Birthdate|Birthday|D.O.B|Date of birth (dd/mm/yyyy)|Year of birth|Birth year|Month of birth|Birth month|Day of birth|Birth day',
    '农历|阴历|旧历|lunar',
  ),
  'basics.nationality': s(
    '国籍|国籍/地区|国籍地区|所属国籍|公民身份国家',
    'Nationality|Citizenship|Country of citizenship|Citizen of|Country of nationality',
    '状态|身份类型|签证|居留|第二|其他|双重|status|residency|visa|permanent|work rights|second|dual|other|additional',
  ),
  'basics.ethnicity': s(
    '民族|族别|民族名称|所属民族',
    'Ethnicity|Ethnic group|Ethnic background|Race|Race/ethnicity|Ethnic origin',
    'indigenous|aboriginal|torres|原住民',
  ),
  'basics.idType': s(
    '证件类型|身份证件类型|证件种类|有效证件类型|身份类型|证件类别|有效证件类别|身份证件类别',
    'ID type|Identification type|Document type|ID document type|Type of identification|Identity document type',
  ),
  'basics.idNumber': s(
    '证件号码|身份证|证件号|身份证号|身份证号码|证件编号|护照号|护照号码|有效证件号码',
    'ID number|Identity number|Identification number|Passport number|Passport no|ID no|Document number',
    '学号|工号|有效期|到期|签发|student|employee|tax file|certificate|visa|expir|issue|issuing|valid|发票',
  ),
  'basics.maritalStatus': s(
    '婚姻状况|婚否|婚姻|婚姻情况|是否已婚|婚育状况|婚育情况|婚姻状态',
    'Marital status|Relationship status|Marital|Are you married',
  ),
  'basics.politicalStatus': s(
    '政治面貌|党派|政治身份|政治状态|政治面貌(党派)|政治面貌党派',
    'Political status|Political affiliation|Party affiliation|Political party|Party membership',
  ),
  'basics.partyJoinDate': s(
    '入党时间|入党日期|入党团时间|加入党派时间|入团时间|入党年月|入党(团)时间',
    'Party join date|Date joined party|Date of joining the party|Party membership date|Party admission date',
  ),
  'basics.height': s(
    '身高|身高(cm)|身高厘米|您的身高',
    'Height|Height (cm)|Your height|Body height',
  ),
  'basics.weight': s(
    '体重|体重(kg)|体重公斤|您的体重',
    'Weight|Weight (kg)|Your weight|Body weight',
  ),
  'basics.nativePlace': s(
    '籍贯|祖籍|原籍|籍贯所在地|家乡|老家',
    'Native place|Hometown|Place of origin',
  ),
  // Not 籍贯: many were born away from where the family is from.
  'basics.birthPlace': s(
    '出生地|出生地点|出生地(省市)|出生城市|出生省份|出生所在地',
    'Place of birth|Birthplace|Country of birth|Town of birth|City of birth|Birth place|Birth country|Country/region of birth',
  ),
  'basics.studentOrigin': s(
    '生源地|生源所在地|生源省份|生源地区|考生所在地|高考所在地|高考所在省份|高考所在省|高考省份|高考地区|高考报名地|入学前户籍所在地|入学前户口所在地',
    'Student origin|Student source location|Origin of student|Place of origin before enrollment|Place of origin before enrolment',
  ),
  'basics.household': s(
    '户口所在地|户籍所在地|户籍地|户口|户籍|户口地|户口所在地(省市)',
    'Household registration|Hukou|Hukou location|Registered residence|Household registration location|Hukou registration place',
  ),
  'basics.currentLocation': s(
    '现居住地|现居地|居住地|当前所在地|目前所在地|现所在地|所在地|居住城市|现居城市|现居住城市|所在地点|当前所在地点|目前所在地点|现所在地点',
    'Location|Your location|Current location|Current city|Location (City)|Location City|Where are you based|Where are you located|Where are you currently located|Where are you currently based|Current residence|City of residence|Place of residence',
    '期望|意向|工作|学校|院校|公司|单位|preferred|desired|expected|school|company|employer|work',
  ),
  'basics.age': s(
    '年龄|岁数|周岁|实际年龄|您的年龄|年龄段|年龄范围|年龄区间',
    'Age group|Age range|Age bracket|Which age group are you in|What is your age group|What is your age range|Age|Your age|Age (years)|Current age|Age in years',
  ),
  'education.fullTimeStudent': s(
    '是否为全日制在校学生|是否全日制在校学生|是否为全日制在校生|是否全日制在校生|是否为在校全日制学生|是否全日制在读',
    'Are you a full-time student|Are you currently a full-time student|Currently enrolled full-time',
  ),
  'basics.isAdult': s(
    '是否年满18周岁|是否已满18周岁|是否年满18岁|是否已满18岁|是否年满十八周岁|年满18周岁|是否成年|是否已成年',
    'Are you over 18|Are you over 18 years|Are you over 18 years old|Are you 18 or over|Are you 18 or older|Are you 18 years or older|Are you 18 years of age or older|Are you at least 18|Are you at least 18 years of age|Are you at least 18 years old|Are you over the age of 18|Over 18|18 years or older|18 or over',
  ),

  // ------------------------------------------------------------ contact
  'contact.email': s(
    '邮箱|电子信箱|电邮|电邮地址|电子邮箱|电子邮件|邮件|常用邮箱|个人邮箱|确认邮箱|再次输入邮箱|邮箱确认|邮箱地址|电子邮件地址',
    'Contact email|Contact email address|Applicant email|Applicant\'s email|Candidate email|Preferred email|Preferred email address|Best email|Email|E-mail|Email address|Confirm email|Confirm email address|Re-enter email|Retype email|Personal email|Email (confirm)',
    `备用|第二|其他|学校|校园|校内|单位|公司|工作|办公|university|student|school|college|work|office|推荐人|证明人|验证|紧急|alternat|secondary|backup|other|additional|referee|reference|verif|emergency|code|同事|上级|领导|主管|经理|老板|colleague|coworker|co-worker|supervisor|manager|${OTHER_PEOPLE}`,
  ),
  'contact.phoneCountryCode': s(
    '国家区号|区号|国家代码|手机区号|国际区号|国家/地区代码|电话区号|国家码',
    'Country code|Phone country code|Territory phone code|Dialing code|Dialling code|Calling code|Country calling code|Mobile country code|International dialing code',
    '邮编|邮政|邮递|（含|(含|带国|加国|include|incl|with |post|zip',
  ),
  'contact.phone': s(
    '電話番号|携帯電話|携帯番号|联系方式|手机|手机号|手机号码|联系电话|电话|联系手机|移动电话|电话号码|常用电话|联系电话(手机)|本人手机',
    'Phone|Phone number|Mobile|Mobile number|Mobile phone|Contact number|Telephone|Telephone number|Telephone no|Tel|Tel no|Tel. no|Tel. no.|Tel no.|Phone no.|Mobile no.|Contact no.|Phone no|Mobile no|Contact no|Cell phone|Contact phone|Contact phone number|Mobile/phone|Primary phone|Primary phone number|Primary contact number|Preferred phone|Preferred contact number|Best contact number|Cell|Daytime phone',
    `备用|第二|其他|单位|公司|办公|学校|宿舍|传真|住宅|住家|office|fax|home|work|alternat|secondary|backup|additional|紧急|应急|家庭|推荐人|证明人|区号|验证|emergency|referee|reference|country code|verif|code|family|next of kin|同事|上级|领导|主管|经理|老板|colleague|coworker|co-worker|supervisor|manager|${OTHER_PEOPLE}`,
  ),
  'contact.altPhone': s(
    '备用手机|备用手机号|备用电话|备用联系方式|备用联系电话|第二联系电话|其他联系电话|其他联系方式|备用号码',
    'Alternative phone|Alternate phone|Alternative phone number|Alternate phone number|Secondary phone|Second phone number|Other phone|Alternative contact number|Backup phone number|Additional phone number',
    `紧急|应急|推荐人|证明人|备用联系人|第二联系人|其他联系人|emergency|referee|${OTHER_PEOPLE.replace('|联系人', '')}`,
  ),
  'contact.altEmail': s(
    '备用邮箱|备用电子邮箱|第二邮箱|其他邮箱|备用邮件地址',
    'Alternative email|Alternate email|Secondary email|Alternative email address|Alternate email address|Other email|Backup email|Additional email',
    `紧急|推荐人|证明人|emergency|referee|${OTHER_PEOPLE.replace('|联系人', '')}`,
  ),
  'basics.birthAndAge': s(
    '出生年月(年龄)|出生年月(岁)|出生年月( 岁)|出生年月(周岁)|出生年月及年龄|出生年月/年龄|出生日期及年龄',
    'Date of birth and age|Date of birth (age)|Date of birth / age',
  ),
  'contact.phoneType': s(
    '电话类型|号码类型|联系电话类型|电话号码类型',
    'Phone device type|Phone type|Device type|Type of phone|Phone number type|Telephone type|Contact number type',
  ),
  'contact.phoneFull': s(
    '手机号(含区号)|手机号含区号|国际电话|电话(含国家代码)|电话含国家代码|含区号手机号|带区号手机号',
    'Phone with country code|International phone number|Full phone number|Mobile (with country code)|Phone (including country code)|Mobile number with country code|Mobile (including country code)|Mobile number (including country code)|Phone number (including country code)|Phone number with country code|Telephone (including country code)',
  ),
  'contact.wechat': s(
    '微信|微信号|微信账号|微信ID|微信号码',
    'WeChat|WeChat ID|WeChat account|Weixin|WeChat number',
  ),
  'contact.qq': s(
    'QQ|QQ号|QQ号码|QQ账号|QQ账号/号码',
    'QQ number|QQ ID|QQ account|Tencent QQ',
  ),
  'contact.inNamedCountry': s('是否位于该国家|是否身在该国', 'Located in the named country|In the named country'),
  'contact.addressCountry': s(
    '国家|国家/地区|所在国家|居住国家|所在国家/地区|居住国家/地区',
    'Country|Country/Region|Country of residence|Residential country|Country or region|Country/territory',
    '国籍|出生|区号|学校|院校|签发|外派|意向|期望|目标|nationality|citizenship|birth|code|school|university|issue|study|institution|permanent|永久',
  ),
  'contact.addressProvince': s(
    '省|省份|省/直辖市|所在省份|省/自治区/直辖市|省市|所在省',
    'State|State/Territory|State/Province|Province/Territory|Province or territory|Province|State or territory|State/Province/Region|County/State|Residential address state|Home address state|Current address state|Address state',
    `${OTHER_PLACE}|家庭所在|wwcc|check|card|licen[cs]e|registration|issue|school`,
  ),
  'contact.addressCity': s(
    '城市|所在城市|目前所在城市|目前所在的城市|现在所在的城市|现居住的城市|市|所在市|地级市|居住城市|市/区',
    'Suburb and postcode|Suburb & postcode|Suburb/Postcode|Suburb, state and postcode|Suburb, state, postcode|Suburb/State/Postcode|City, state and postcode|Town and postcode|City|Suburb|Town|Town/City|Town or city|City or town|Town/Suburb|City/Suburb|Suburb/Town|City/Town|Locality|Suburb or town|Residential address suburb|Residential address city|Home address suburb|Home address city|Current address suburb|Current address city|Address suburb|Address city',
    `${OTHER_PLACE}|家庭所在|第二|第三`,
  ),
  'contact.addressDistrict': s(
    '区|区县|区/县|所在区县|区域|县|所在区',
    'District|Local government area|LGA|Borough|Region|Area',
    OTHER_PLACE,
  ),
  'contact.addressStreet': s(
    '街道|街道地址|详细地址|详细住址|门牌号|街道门牌号|地址行1|地址行 1|地址行一|地址第一行',
    'Street|Street name|Street number|Street no|House number|House no|Building number|Street and house number|House number and street|Street and number|Street name and house number|Street address|Address line 1|Address line|Address 1|Street name and number|Residential street address|Address line one|Residential address line 1|Home address line 1|Postal address line 1|Current address line 1',
    'email|邮箱|邮件|company|公司|单位|work|报考|应聘|意向|服务',
  ),
  'contact.postcode': s(
    '邮编|邮政编码|邮政编号|邮码|邮递区号',
    'Postcode|Post code|Postal code|ZIP|ZIP code|Zip/Postal code|ZIP/Postcode|Residential address postcode|Home address postcode|Current address postcode|Address postcode',
  ),
  'contact.addressFull': s(
    '家庭详细住址|家庭详细地址|现详细住址|通讯地址及邮编|通讯地址及邮政编码|联系地址及邮编|家庭住址及邮编|地址及邮编|現住所|现住所|通讯地址|地址|联系地址|家庭住址|家庭地址|现住址|现居住地址|住址|居住地址|邮寄地址|通信地址|详细通讯地址',
    'Address|Mailing address|Postal address|Residential address|Physical address|Home address|Current address|Full address|Contact address|Address (full)',
    'suburb|state|postcode|zip|line 1|line 2|email|e-mail|web|ip|company|work|office|billing|school|college|campus|site|branch|store|shop|clinic|doctor|gp|hospital|venue|event|property|门店|分店|宿舍|校区|仓库|场地|店铺|邮箱|邮件|公司|单位|工作|学校|籍贯|户口|户籍|院校|博客|网站|网址|主页|链接|blog|link|url',
  ),
  'contact.linkedin': s(
    '领英|领英主页|领英链接|领英账号',
    'LinkedIn|LinkedIn URL|LinkedIn profile|LinkedIn profile URL|LinkedIn link|LinkedIn account',
  ),
  'contact.github': s(
    'GitHub主页|GitHub链接|GitHub地址|GitHub账号|代码仓库主页',
    'GitHub|GitHub URL|GitHub profile|GitHub link|GitHub username|GitHub account',
  ),
  'contact.portfolio': s(
    '作品集|作品集链接|作品集网址|个人作品|作品链接|作品展示|个人网站或作品集|作品集或个人网站|个人主页/作品集|作品集/个人主页',
    'Portfolio|Link to your work|Links to your work|Link to your portfolio|Please provide a link to your portfolio|Share a link to your portfolio|Portfolio URL|Portfolio link|Online portfolio|Portfolio website|Behance|Dribbble|Personal website or portfolio|Website or portfolio|Portfolio or website|Portfolio or personal website|Portfolio/website|Website/portfolio',
    'github|linkedin|附件|upload|文件',
  ),
  'contact.website': s(
    '个人网站|个人主页|个人博客|博客|主页|网站|个人网址|博客地址|博客链接|个人主页地址|个人网站地址|主页链接',
    'Website|Personal website|Website URL|Personal site|Blog|Other URL|Other links|Personal blog',
    'linkedin|github|portfolio|公司|company|作品集|学校',
  ),

  // ------------------------------------------------------------ work rights
  'workRights.status': s(
    '工作权利|工作许可|工作资格|签证状态|工作身份|在澳工作权利|工作签证状态|居留状态|身份状态',
    'Work rights|Work rights status|Work authorisation|Work authorization|Visa status|Working rights|Citizenship status|Residency status|Immigration status|Visa/work rights|Current work rights|Work rights in Australia|Work rights in your country|What are your working rights in Australia|What are your work rights in Australia|Working rights in Australia|What are your working rights|What are your work rights',
    // Yes/no questions about the status go to their own keys; "What are your working rights" still asks for it.
    '担保|赞助|需要|是否有|是否为|sponsor|do you have|full work|are you a|are you legally|are you eligible|are you currently|are you permitted|require',
  ),
  'workRights.visaType': s(
    '签证类型|签证种类|签证类别|签证子类|持有签证类型',
    'Visa type|Visa subclass|Type of visa|Visa class|Visa category|Visa subclass number',
    'visa number|grant number|签证号|label number',
  ),
  'workRights.visaExpiry': s(
    '签证到期|签证到期日|签证有效期|签证有效期至|签证过期时间|签证到期时间',
    'Visa expiry date|Visa expiry|Visa expiration|Visa expires|Date visa expires|Work rights expiry|Visa expiration date',
  ),
  'workRights.requiresSponsorship': s(
    '是否需要工作签证|是否需要办理工作签证|是否需要签证担保|是否需要担保|是否需要雇主担保|需要担保|签证担保|工作签证担保|是否需要工作签证担保',
    'Require work visa|Will you require a visa now or in the future|Do you require a visa to work|Will you need a visa to work in this country|Require sponsorship|Do you require sponsorship|Sponsorship required|Visa sponsorship|Require visa sponsorship|Need sponsorship|Employer sponsorship|Will you now or in the future require sponsorship|Do you now or will you in the future require visa sponsorship to work|Will you now or in the future require visa sponsorship to work',
    // 是否需要提前实习 asks when someone can start, not about a visa.
    '实习|入职|到岗',
  ),
  'workRights.citizenOrResident': s(
    '是否为澳大利亚公民或永久居民|是否为公民或永久居民|是否为公民或永久居民身份|公民或永久居民',
    'Are you an Australian citizen or permanent resident|Are you an Australian Citizen, Permanent Resident or a New Zealand Citizen|Are you an Australian citizen, permanent resident or New Zealand citizen|Are you a citizen or permanent resident|Australian citizen or permanent resident|Australian citizen, permanent resident or New Zealand citizen|Citizen or permanent resident',
    '',
    'permanent resident|permanent residency|permanent residence|永久居民|永久居留|永居',
  ),
  'workRights.studentType': s(
    '学生类别|本地学生还是国际学生|是本地学生还是国际学生',
    'Are you a domestic or international student|Are you an international or domestic student|Domestic or international student|Domestic or international|International or domestic student|Student type|Student status|Residency status as a student',
  ),
  'workRights.citizen': s(
    '是否为澳大利亚公民|是否澳大利亚公民|是否为澳洲公民|是否拥有澳大利亚国籍|是否为本国公民',
    'Are you an Australian citizen|Australian citizen|Do you hold Australian citizenship|Are you a citizen of Australia|Australian citizenship',
    // Permanent residents are asked about too in those questions, and another country's citizenship is not this one.
    'permanent|resident|永久|居民|new zealand|新西兰|nz citizen|status|状态',
  ),
  'workRights.hasFullWorkRights': s(
    '是否拥有完整工作权利|是否有工作权利|是否有合法工作资格|是否可以合法工作|完整工作权利|是否有完整工作权利|是否有权在澳工作',
    'Full work rights|Full legal working rights|Current work rights in this country|Current work rights in Australia|Do you have full work rights|Do you have the right to work|Right to work in Australia|Legally authorised to work|Legally authorized to work|Unrestricted work rights|Do you have unrestricted work rights|Do you have unrestricted work rights in Australia|Do you have unlimited work rights|Eligible to work|Authorised to work|Authorized to work',
  ),

  // ------------------------------------------------------------ job intention
  'jobIntention.positions': s(
    '求职意向岗位|求职岗位|最想去的岗位|最想应聘的岗位|想应聘的岗位|应聘职位|申请职位|应聘岗位|意向岗位|期望职位|期望岗位|求职意向|意向职位|报考职位|报考岗位|报名岗位|报名职位|拟报岗位|竞聘岗位|岗位名称|职位名称|志愿岗位|第一志愿|第二志愿|第三志愿|第一志愿岗位|第二志愿岗位|第三志愿岗位|第一意向岗位|第二意向岗位|第三意向岗位|第二意向职位|备选岗位',
    'Position wanted|Position sought|Position desired|Position applying for|Job wanted|Role wanted|Role sought|Job sought|Position applied for|Role applying for|Position of interest|Desired position|Desired role|Job applied for|Preferred role|Role preference|Job preference|Applying for|First choice of role|Second choice of role|Second preference',
    // Which of them a second or third choice means: resolveValue in the engine.
    '城市|地点|学校|院校|大学|专业|city|location|school|university|course',
  ),
  'jobIntention.cities': s(
    '考虑城市|可考虑城市|考虑的城市|目标城市|目标工作城市|倾向城市|首选城市|接受城市|可接受城市|可去城市|可选城市|愿意去的城市|应聘城市|报考城市|投递城市|能接受的工作城市|可接受的工作城市|可接受的工作地点|可接受工作地点|能接受的工作地点|想去的城市|期望工作地点|意向城市|期望城市|城市意向|实习城市意向|意向实习城市|期望实习城市|意向实习地点|意向工作地|期望工作城市|工作地点意向|意向工作城市|志愿城市|第一志愿城市|第二志愿城市|第三志愿城市|第二意向城市|第三意向城市|第二期望城市|希望工作地|希望工作地点|希望工作城市|希望城市|希望勤务地|勤務地希望',
    'Preferred location|Preferred work location|Preferred city|Location preference|Desired location|Work location preference|Preferred office location|Which office|First choice of location|Second choice of location|Second preferred location|Which office location do you prefer',
  ),
  'jobIntention.industry': s(
    '期望行业|意向行业|行业|所属行业|从事行业|意向行业类别',
    'Industry|Preferred industry|Desired industry|Industry of interest|Sector|Preferred sector',
    '公司|单位|现行业|现从事|现在从事|当前|目前|company|employer|current',
  ),
  'jobIntention.employmentType': s(
    '工作性质|求职类型|职位类型|工作类型|期望工作性质|雇佣类型|用工类型|应聘类型|招聘类型|岗位类型',
    'Employment type|Job type|Work type|Type of employment|Position type|Role type|Contract type|Employment status sought',
  ),
  'jobIntention.salaryMin': s(
    '最低薪资|最低期望薪资|期望薪资下限|薪资下限|最低月薪|期望薪资|期望月薪|薪资期望|期望年薪|期望税前月薪|期望税前年薪|期望的税前年薪|期望的税前月薪|期望的年薪|期望的月薪|期望的薪资|期望税前薪资|要求待遇|待遇要求|期望待遇|希望年收|期望工资|要求工资|工资要求|希望年収|希望年薪|希望月薪|希望薪资|希望待遇',
    'Minimum salary|Min salary|Salary from|Salary range from|Expected salary|Minimum expected salary|Lowest salary|Desired salary|Expected CTC|Expected compensation|Expected remuneration',
    '最高|上限|maximum|max|highest|upper',
  ),
  'jobIntention.salaryMax': s(
    '最高薪资|薪资上限|期望薪资上限|最高月薪|最高期望薪资|薪资最高',
    'Maximum salary|Max salary|Salary to|Salary range to|Maximum expected salary|Highest salary|Upper salary',
  ),
  // One box for the whole range; a box for one figure is the minimum or the maximum above.
  'jobIntention.salaryRange': s(
    '期望薪酬|期望薪资范围|薪资范围|期望薪资区间|薪资区间|薪资要求|期望薪酬范围|薪酬要求',
    'Salary expectations|Salary expectation|What are your salary expectations|Expected salary range|Salary range expectation|Desired salary range|Compensation expectations|What are your compensation expectations|Remuneration expectations|Salary requirements|Desired pay|Expected pay|Pay expectations|What are your pay expectations|Desired pay range|Pay requirements|Desired compensation|Desired wage|Expected wage|Asking pay|Asking salary|What salary range are you seeking|What salary are you seeking|Salary sought',
    '最低|最高|下限|上限|minimum|maximum|min|max|currency|币种',
  ),
  'jobIntention.salaryCurrency': s(
    '币种|货币|薪资币种|货币类型|薪资货币',
    'Currency|Salary currency|Currency type|Pay currency',
  ),
  'jobIntention.salaryPeriod': s(
    '薪资周期|薪资单位|计薪周期|薪资类型|薪资方式|计薪方式',
    'Salary period|Pay period|Salary frequency|Pay frequency|Salary basis|Salary type|Rate type',
  ),
  'jobIntention.availableFrom': s(
    '最早可以什么时候入职|最快什么时候可以入职|什么时候可以入职|什么时候可以到岗|最快什么时候到岗|可实习时间|到岗时间|最快到岗|最快入职|最早到岗|最快到岗时间|可到岗时间|期望到岗时间|可入职时间|预计入职时间|最早入职时间|可入职日期|最早入职日期|最快入职时间|最快入职日期|最快到岗日期|预计入职日期|期望入职日期|可到岗日期|期望入职时间|最早到岗日期',
    'Earliest start date|Earliest possible starting date|Earliest possible start date|Possible starting date|Earliest starting date|Available from|Availability date|Available start date|Date available|When can you start|Available to start|Earliest availability|Commencement date|Preferred start date|Availability|Earliest availability to start|Your earliest availability to start employment|Earliest availability to start employment|When could you start|Earliest date you could start',
    '毕业|学校|每周|每月|每天|天数|时长|多久|面试|电话|视频|shift|roster|weekend|graduat|school|education|per week|hours|interview|call|video|chat|meeting',
  ),
  'jobIntention.noticePeriod': s(
    '通知期|离职通知期|离职交接期|到岗通知期|需提前通知时间|提前通知期|离职通知时间',
    'Notice period|Notice period (weeks)|Notice period in weeks|Notice period (days)|Notice period in days|Notice required|Current notice period|Length of notice|Period of notice|How much notice|How much notice do you need to give|Notice',
  ),
  'jobIntention.acceptAdjustment': s(
    '是否服从调剂|是否接受调剂|是否同意调剂|是否服从分配|服从调剂|接受调剂|是否服从岗位调剂|是否服从调配|是否愿意调剂|是否接受调剂岗位|是否接受岗位调剂|是否愿意服从公司分配|是否服从公司分配|服从公司分配|是否愿意服从分配|是否接收组织调配|是否接受组织调配|是否服从组织调配|服从组织调配|接受组织调配',
    'Accept adjustment|Willing to be reassigned|Open to other roles|Open to alternative positions|Consider other roles|Would you consider other positions|Open to similar roles|Willing to accept alternative positions',
  ),
  'jobIntention.acceptRelocation': s(
    '是否接受外派|是否接受工作地点调剂|是否服从工作地点调剂|是否接受工作地点分配|是否接受异地工作|是否服从工作地点调配|是否愿意外派|是否接受外地工作|是否愿意异地就业|是否接受调动|是否愿意到外地工作|外派',
    'Relocate|Willing to relocate|Are you willing to relocate|Open to relocation|Relocation|Willing to move|Able to relocate|Open to relocating|Willing to work in other locations',
  ),
  'jobIntention.howDidYouHear': s(
    '信息来源|如何了解到本次招聘|您如何了解到本次招聘|如何了解到我们的招聘|如何得知我们|如何了解到我们|从哪里了解到我们|招聘渠道|渠道来源|从哪里得知本岗位|从何处得知本岗位|从哪里得知本次招聘|从何处得知招聘信息|您从何处获知招聘信息|从何渠道得知|如何得知本岗位|您从哪里了解到我们|您是如何得知本次招聘的|如何得知招聘信息|获知渠道|获取信息渠道|招聘信息获取渠道|了解渠道|招聘信息来源|应聘渠道',
    'Where did you see this vacancy advertised|Where did you see this job advertised|Where did you see this position advertised|Where did you see the advertisement|How did you become aware of us|How did you become aware of this role|How did you become aware of this position|How did you learn about us|How did you hear about us|How did you hear about this role|How did you hear about this position|How did you hear about this job|Where did you hear about us|How did you find out about this job|Referral source|Source of information|Source of vacancy|How did you learn about this job|How did you learn about this role|How did you learn about this position|Application source|Where did you find this job|How did you find us',
  ),

  // ------------------------------------------------------------ application questions
  'questions.canTravel': s(
    '能否出差|是否接受出差|是否能接受出差|能否接受出差|是否愿意出差|能否适应出差|是否能出差|是否接受短期出差|能否接受经常出差|出差',
    'Willing to travel|Are you willing to travel|Able to travel|Are you able to travel|Open to travel|Willing to travel for work|Travel required|Can you travel|Are you willing to travel for work',
    '补贴|费用|报销|住宿|allowance|expense|insurance|time|distance|commute',
  ),
  'questions.shiftWork': s(
    '是否接受轮班|能否接受轮班|是否接受倒班|能否接受倒班|能否倒班|是否能倒班|是否可以倒班|是否接受夜班|能否夜班|能否上夜班|是否接受周末上班|能否接受周末工作|是否能接受排班',
    'Shift work|Are you willing to work rotating rosters including nights and weekends|Are you willing to work rotating rosters|Are you available to work a rotating roster|Can you work rotating shifts including nights and weekends|Are you able to work shifts|Are you able to work shifts including weekends|Are you available to work shifts|Willing to work shifts|Rotating shifts|Night shifts|Roster|Available for night shift|Available for night shifts|Available for shift work',
  ),
  'questions.weekendWork': s(
    '能否周末上班|周末能否工作|周末是否可以工作|是否可以周末工作|周末能否上班|是否接受周末加班',
    'Able to work weekends|Are you available to work weekends|Are you able to work weekends|Can you work weekends|Are you available on weekends|Willing to work weekends|Weekend work|Weekend availability|Available weekends|Available on weekends|Are you available to work on weekends|Are you willing to work weekends',
    'public holidays only|哪|which|how many',
  ),
  'jobIntention.week': s(
    '可授课时段|可授课时间|可授课时间段|每周可工作时间段|每周可上班时间段|可上班时间段|可工作时间段|每周空闲时间|每周可排班时间|可排班时间|每周可到岗时间段|请填写每周可工作的时间',
    'Weekly availability|Your weekly availability|Availability during the week|Please list your availability|Please outline your availability|Please provide your availability|Please detail your availability|What is your availability|What is your weekly availability|What is your availability during the week|Days and times available|Days and times you are available|Days and hours available|Available days and times|Availability (days and times)|What days and times are you available|What days and times are you available to work|When are you available to work each week',
    'start|commence|interview|面试|入职|小时数|几天|天数|how many|number of|per week hours',
  ),
  'questions.availableDays': s(
    '每周哪几天可以上班|哪几天可以工作|可上班日期|每周可到岗日|可工作日|每周哪几天可到岗|哪些天可以实习',
    'Which days are you available to work|What days are you available|What days can you work|Available days|Days available|Days available to work|Days you can work|Which days can you work|Please select the days you are available|Availability (days)|Working days available',
    '共几天|每周天数|how many|number of|per week|hours|start|interview',
  ),
  'questions.acceptConversion': s(
    '是否可以转正|是否接受转正|是否有转正意向|实习结束后是否愿意留用|是否愿意转正|是否接受实习转正|是否有意向转正|是否接受留用',
    'Would you consider a permanent role after the internship|Are you open to a permanent role after the internship|Interested in converting to a full-time role|Would you accept a graduate role after the internship',
    '时间|日期|date|when',
  ),
  'questions.contactMethod': s(
    '首选联系方式|偏好的联系方式|希望的联系方式|优先联系方式|期望联系方式',
    'Preferred contact method|Preferred method of contact|Preferred method of communication|How would you like to be contacted|How should we contact you|Best way to contact you|Preferred way to contact you|Contact preference',
    'time|时间|emergency|紧急',
  ),
  'questions.interviewAdjustments': s(
    '面试是否需要特殊安排|面试需要的协助|是否需要面试便利|面试特殊需求',
    'What adjustments do you need|Please describe any adjustments you require|What reasonable adjustments do you need|Details of adjustments required|Adjustments required for the interview|Please list any adjustments|Reasonable adjustments|Accommodations needed|Please describe any accommodation you need',
    'agree|consent',
  ),
  'questions.tripartiteSigned': s(
    '是否已签三方|是否签订三方|是否已签订三方协议|是否签署三方协议|是否已签约|是否已签订就业协议|三方协议是否已签|是否签过三方|是否签署就业协议',
    'Have you signed a tripartite agreement|Tripartite agreement signed|Have you signed an employment agreement with another employer',
    '时间|日期|编号|date|能否|可否',
  ),
  'questions.formerName': s(
    '曾用名|曾用姓名|原名|别名',
    'Former name|Previous name|Former names|Previous names|Maiden name|Other names|Any other names|Other names known by|Previous legal name|Have you been known by any other name|Former surname|Previous surname',
    '公司|学校|单位|employer|company|school|是否有|preferred|英文',
  ),
  'questions.gaokaoYear': s(
    '高考年份|高考时间|参加高考年份|高考年度|参加高考时间',
    'Year of college entrance exam|Gaokao year',
    '成绩|分数|总分|省|所在地',
  ),
  'questions.computerLevel': s(
    '计算机等级|计算机水平|计算机能力|计算机等级考试|计算机证书|计算机技能|计算机应用能力',
    'Computer level|Computer proficiency|Computer skills level',
    '专业|学院|课程|编号|时间|日期',
  ),
  'questions.gapReason': s(
    '空窗期说明|空档期说明|空窗期原因|职业空窗期说明|学习或工作中断说明|简历空白期说明|空白期说明|请说明空档期原因|经历中断原因|间断说明',
    'Please explain any gaps in your employment|Please explain any gaps in your employment history|Gap in employment explanation|Explain any gaps in your work history|Reason for employment gap|Employment gap explanation|Please explain any gaps',
    '是否|do you have|have you',
  ),
  'questions.isFreshGraduate': s(
    '是否应届|是否应届生|是否为应届生|是否应届毕业生|是否为应届毕业生|是否是应届生|应届生|应届毕业生|是否属于应届生',
    'Are you a fresh graduate|Are you a recent graduate|Are you a new graduate|Fresh graduate|Recent graduate',
    '往届|非应届|时间|年份|届别|status|type|date|year',
  ),
  'questions.overtime': s(
    '是否接受加班|是否能加班|能否接受加班|是否能接受加班|是否愿意加班|能否适应加班|能否加班|可否加班|是否可以加班',
    'Willing to work overtime|Are you willing to work overtime|Able to work overtime|Overtime|Extra hours|Are you able to work additional hours',
  ),
  'questions.canWorkOnsite': s(
    '是否可以到岗办公|能否到公司办公|是否接受现场办公|能否线下办公|是否能到办公室工作|是否接受驻场',
    'Can you work on-site|Are you able to work on-site|Able to work on site|Can you work onsite|Can you work from the office|Are you able to work in the office|Willing to work on-site|On-site availability',
  ),
  'questions.workArrangement': s(
    '工作方式|办公方式|期望办公方式|期望工作方式|远程办公|线上或线下',
    'Work arrangement|Preferred work arrangement|Work arrangements|Working arrangement|Work model|Preferred work model|Remote or hybrid|On-site, hybrid or remote|Workplace type|Working style',
  ),
  'questions.earlyInternship': s(
    '是否需要/可以提前实习|是否可以提前实习|能否提前实习|是否可提前实习|是否接受提前实习|是否愿意提前实习|提前实习',
    'Can you start your internship early|Available to start the internship early|Early internship|Able to intern before graduation|Can you start an internship before the program begins',
  ),
  'questions.internshipDaysPerWeek': s(
    '每周可授课天数|每周可上课天数|每周可实习天数|每周实习天数|每周实习时间|每周能实习几天|每周可到岗天数|每周出勤天数|一周可实习几天|每周实习',
    'Days per week|How many days per week can you intern|Days available per week|Internship days per week|How many days a week can you work|Days per week available|Weekly availability (days)',
  ),
  'questions.internshipMonths': s(
    '可实习时长|实习时长|实习周期|可实习多久|可实习几个月|实习期限|可持续实习时间|实习持续时间',
    'Internship duration|How long can you intern|Length of internship|Internship length|How many months can you intern|Duration of internship|Available internship period',
  ),
  'questions.hoursPerWeek': s(
    '每周可工作小时数|每周可工作时长|每周可工作几小时|每周工作小时数|每周可工作时间(小时)',
    'Hours per week|How many hours per week are you available|How many hours per week can you work|Hours available per week|Weekly hours available|How many hours a week can you work|Preferred hours per week',
    '学习|课程|加班|study|class|overtime|current|previous|worked|maximum visa',
  ),
  'questions.interviewCity': s(
    '面试城市|笔试城市|意向面试城市|期望面试城市|面试地点|笔试地点|意向笔试城市|期望笔试城市|笔试考点|面试站点|宣讲会城市|选择面试城市|笔试/面试城市',
    'Interview city|Preferred interview location|Interview location|Preferred interview city|Test location|Preferred test location|Assessment centre location',
    '时间|日期|date|time',
  ),
  'questions.ownTransport': s(
    '是否有私家车|是否自备车辆|是否有自己的交通工具|是否自驾|是否有车',
    'Do you have your own transport|Own reliable transport|Do you have access to a reliable vehicle|Do you have your own vehicle|Do you own a car|Access to own vehicle|Do you have your own reliable transport',
    '补贴|allowance',
  ),
  'questions.offerCount': s(
    '已获得几份其他公司offer|已获得几份offer|目前已有几个offer|手头offer数量|已有offer数量|已拿到offer数量|已获offer数|获得的offer数量|已获得offer数量',
    'How many job offers do you currently hold|How many offers do you currently hold|Number of offers|Number of job offers|Offers in hand|How many offers do you have|Current number of offers',
    '薪资|薪酬|待遇|salary|pay|compensation',
  ),
  'questions.offerSalaryRange': s(
    '已获得offer薪资范围|offer薪资范围|已有offer薪资|已获offer薪资|手头offer薪资|已获得offer的薪资|offer薪酬',
    'Salary of offers in hand|Offer salary range|Salary range of current offers|What salary are your current offers|Offered salary',
  ),
  'questions.currentSalary': s(
    '目前薪资|当前薪资|当前年薪|目前年薪|目前月薪|当前月薪|现薪资|现在薪资|目前薪酬|当前薪酬|目前年收入|目前月收入|当前年收入|当前月收入|目前税前年薪|目前税前月薪',
    'Current salary|What is your current salary|Current pay|Current base salary|Current compensation|Current remuneration|Current package|Present salary|Current annual salary|Current CTC|Current annual income',
    '期望|expected|desired|expectation',
    // "Present" alone is a box to tick beside an end date.
    '薪|收入|待遇|salary|pay|compensation|remuneration|package|ctc|income|wage',
  ),
  'questions.relativesAtCompany': s(
    '是否有亲友在本公司就职|是否有亲友就职|是否有亲属在本公司工作|是否有亲友在我司|有无亲友在本公司|是否有亲属在公司任职|是否有亲友在公司工作|亲友是否在本公司|是否有亲属在我行工作|是否有亲属在本行工作|是否有亲属在本单位工作|是否有亲属在我司工作|有无亲属在本单位工作',
    'Do you have any relatives or friends working at the company|Do you have relatives working here|Do you have family members employed by us|Relatives working at the company|Do you know anyone who works here|Any family or friends employed here|Do you have a personal relationship with an employee',
    '姓名|关系|说明|name|relationship|details|explain',
  ),
  'questions.relativesDetail': s(
    '亲友姓名及关系|亲属姓名及关系|亲友姓名|亲友关系说明|在职亲友姓名|亲友所在部门|如有亲友请说明',
    'Name and relationship of relatives working here|If yes, please provide their name and relationship|Relative name and relationship|Details of relatives employed here|Name of family member employed here',
  ),
  // Only the company itself: "Are you currently employed?" with no employer asks about any job.
  'questions.employedHereNow': s(
    '是否为本公司在职员工|是否在本公司在职|目前是否在我司工作|是否为我司在职员工',
    'Are you currently employed by the University|Are you currently employed by the Council|Are you currently employed by the Department|Are you currently employed by|Are you currently an employee of|Are you a current employee of|Currently employed by us|Are you currently working for us',
    'previously|before|former|ever|曾',
    'employed by|employee of|working for us|本公司|我司|本集团',
  ),
  'questions.workedHereBefore': s(
    '是否曾在本公司工作|是否在我司工作过|是否曾在本公司任职|是否曾就职于本公司|曾在本公司工作|是否为前员工|是否曾在我司实习|是否曾在本集团工作',
    'Have you previously worked for this company|Have you previously worked for us|Have you worked for us before|Have you worked for us|Have you worked here before|Have you been employed here before|Previously employed by us|Former employee|Are you a former employee|Have you ever worked for|Have you previously worked for or are you currently working for|previously worked for or are you currently working for|Have you previously been employed by|Have you ever been employed by|Have you been employed by',
  ),
  'questions.referrerName': s(
    '内推人姓名|内推人|内推员工姓名|内推员工|推荐员工姓名|内部推荐人',
    'Who referred you|Who referred you to this role|Referrer|Referrer name|Referred by|Name of the person who referred you|Employee referral name|Name of referring employee|If you were referred to this role',
    // A staff number or a code is not the name.
    '工号|编号|号码|推荐码|内推码|邮箱|电话|手机|部门|关系|id|number|code|email|phone|department|relationship',
  ),
  'questions.campusAmbassador': s(
    '是否愿意成为校园大使|是否愿意担任校园大使|校园大使|是否愿意成为校园推广大使|是否愿意担任校园推广人',
    'Campus ambassador|Would you like to be a campus ambassador|Student ambassador|Interested in becoming a campus ambassador|University ambassador',
  ),
  'questions.referralCode': s(
    '内推码|推荐码|内推编码|内部推荐码|内推邀请码|校招内推码|请输入内推码',
    'Referral code|Employee referral code|Referral ID code|Internal referral code',
    '短信|图形|验证|优惠|sms|verification|promo|discount',
  ),
  // Yes means there is one. A sentence that says there is none is another question.
  'questions.conflictOfInterest': s(
    '是否存在利益冲突|是否有利益冲突|有无利益冲突|是否与公司存在利益冲突|利益冲突',
    'Do you have any conflicts of interest|Do you have a conflict of interest|Conflict of interest|Any actual or potential conflicts of interest|Are you aware of any conflict of interest',
    '说明|详情|描述|不存在|没有|无利益|details|describe|explain|no conflict|not have|free of',
  ),
  'questions.graduateStatus': s(
    '应届/往届|应届往届|应届或往届|毕业生类型|应往届|届别类型|应届/非应届|考生身份|考生类别|毕业生身份|报考身份',
    'Graduate status|New or past graduate|Recent graduate status|Graduate type',
  ),
  'questions.furtherStudyPlan': s(
    '是否计划升学深造或考公/考编|是否计划升学深造或考公|是否计划升学|是否有考研计划|是否考公考编|是否计划读研|是否有深造计划|是否计划出国深造',
    'Do you plan further study|Plans for further study|Are you planning postgraduate study|Do you intend to pursue further education|Planning to continue studies',
  ),
  'questions.securityClearance': s(
    '安全审查级别|安全许可级别|安全审查|保密资格',
    'Security clearance|Do you currently hold a security clearance|What level is your security clearance|What level of security clearance do you currently hold|Current security clearance|Clearance level|Do you hold a security clearance|AGSVA clearance|Highest security clearance held',
  ),
  'questions.driversLicence': s(
    '是否持有驾驶证|是否有驾照|驾照|驾驶证|是否有驾驶证|有无驾照|是否持有驾照',
    "Do you hold a current driver licence|Do you have a current driver licence|Driver's licence|Driver's license|Drivers licence|Do you hold a driver's licence|Do you have a driver's licence|Do you hold a current driver's licence|Do you have a driver's license|Current driver licence|Valid driver's licence|Full driving licence",
    '号码|编号|有效期|类型|车型|等级|类别|number|expiry|class|type of',
  ),
  'questions.licenceClass': s(
    '驾照类型|驾驶证类型|准驾车型|驾照等级|驾驶证类别|驾照级别',
    "Licence class|License class|Driver's licence class|Class of licence|Class of driver's licence|What class of licence do you hold|Type of driver's licence",
    '号码|编号|有效期|安全|软件|number|expiry|software|security|gun|firearm|forklift',
  ),
  'questions.employmentState': s(
    '求职状态|在职状态|目前求职状态|当前求职状态|目前在职状态|当前在职状态|工作状态|就业状态|目前工作状态|当前工作状态|在职情况',
    'Current employment status|Employment status|Current situation|Current work status|What is your current employment status',
    '婚姻|父|母|配偶|家庭|项目|sought|visa|father|mother|spouse',
  ),
  'questions.studentNumber': s(
    '学号|学生证号|在校学号|本人学号',
    'Student number|Student ID|Student ID number|University student number|Your student number',
    '学籍|身份证|国际学生证|visa|national',
  ),
  'questions.studentLeader': s(
    '是否学生干部|是否为学生干部|是否担任学生干部|是否担任过学生干部|是否曾任学生干部|是否班干部|学生干部',
    'Have you been a student leader|Have you held a student leadership position|Student leadership position held',
    '职务|名称|经历|描述|时间|title|describe|details',
  ),
  'questions.gaokaoScore': s(
    '高考分数|高考成绩|高考总分|高考总成绩|高考得分',
    'Gaokao score|College entrance examination score|National college entrance exam score',
    '满分|科目|数学|语文|英语|外语|综合|排名|位次|省份|年份|证明|full marks|subject|rank|year',
  ),
  'questions.atar': s(
    '澳洲高考分数|ATAR分数|ATAR成绩',
    'ATAR|ATAR score|Your ATAR|What was your ATAR|Australian Tertiary Admission Rank|ATAR or equivalent',
  ),
  'questions.householdType': s(
    '户口性质|户籍性质|户口类型|户籍类型|户口类别|户籍类别|户口性质(农业/非农业)',
    'Household registration type|Hukou type|Type of household registration',
  ),
  'questions.onlyChild': s(
    '是否独生子女|是否为独生子女|独生子女|是否独生',
    'Only child|Are you an only child',
    '父|母|证号|编号|number',
  ),
  'questions.healthStatus': s(
    '健康状况|身体状况|健康情况|身体健康状况|健康状态',
    'Health status|State of health|Physical condition|Health condition',
    '父|母|家庭|病史|残疾|疾病|既往|心理|history|disability|disease|mental|family',
  ),
  'questions.bloodType': s('血型', 'Blood type|Blood group'),
  'questions.overseasExperience': s(
    '是否有海外经历|有无海外经历|是否有留学经历|有无留学经历|是否有海外留学经历|是否有海外学习经历|是否有海外学习或工作经历|是否留学生',
    'Do you have overseas experience|Have you studied abroad|Have you lived abroad|Have you studied or worked overseas|Overseas experience',
    '时长|国家|描述|详情|几年|how long|which|describe|details|years',
  ),
  'questions.englishWorkingLanguage': s(
    '英语是否可作为工作语言|英语能否作为工作语言|能否使用英语工作|是否能用英语工作|英文可否作为工作语言|是否可用英语办公',
    'English as a working language|Can you use English as your working language|Are you comfortable using English as your working language|Can you work in English|Is English your working language|Are you fluent in English|Fluent in English|Are you fluent in English (speaking, writing, reading)',
    // Asked of English and another language at once: a yes for English alone would answer for both.
    '普通话|粤语|日语|韩语|法语|德语|西班牙语|其他语言|mandarin|cantonese|chinese|japanese|korean|french|german|spanish|other language',
  ),
  'questions.yearsExperience': s(
    '工作年限|工作年数|工作经验年限|相关工作年限|从业年限|累计工作年限',
    'Years of experience|How many years of professional experience do you have|Years of professional experience|Total years of experience|Years of work experience|Years of relevant experience|How many years of experience do you have',
    // Whether the jobs were full-time ones is not said by their number of years.
    // Years in one trade or field: the resume counts years worked, not years in an industry.
    '全职|full-time|full time|团队|带队|管理|行业|领域|leading|lead|managing|manage|management|supervis|experience in|years in|do you have in|industry',
  ),
  'questions.yearsLeading': s(
    '带团队年限|带团队年数|管理团队年限|团队管理年限|管理经验年限|带团队经验|管理岗位年限',
    'Years leading teams|How many years of experience do you have leading teams|Years of people management|Years managing teams|Years of leadership experience|How many years have you managed people',
  ),
  'questions.background': s(
    '背景描述|您的背景|个人背景|专业背景描述|最符合您的背景|以下哪项最符合您的背景',
    'Which best describes your background|Background|Your background|Professional background|Which of the following best describes you|Describe your background',
    'cultural|ethnic|family|check|文化|民族|家庭|调查',
  ),

  'questions.publications': s(
    '论文专利|论文/专利|发表论文|论文发表|论文发表情况|发表论文情况|科研成果|学术成果|专利|专利情况|论文及专利|论文与专利',
    'Publications|List of publications|Publications and patents|Patents|Selected publications|Research publications',
    '毕业|是否|数量|几篇|题目|名称|链接|时间|编号|title|how many|number|link|date|do you have|name|姓名|署名',
  ),
  // Yes means there is one, so a sentence that says there is none is left to the applicant.
  'questions.criminalRecord': s(
    '是否有犯罪记录|有无犯罪记录|是否有违法犯罪记录|有无违法犯罪记录|是否受过刑事处罚|是否有刑事犯罪记录|是否曾受刑事处罚',
    'Do you have a criminal record|Do you have any criminal convictions|Have you ever been convicted of a crime|Have you been convicted of a criminal offence|Have you ever been convicted of a criminal offence|Any criminal convictions|Criminal record',
    '是否无|无犯罪记录证明|没有|未曾|证明|说明|详情|详细|愿意|同意|no criminal|not have|never|details|explain|describe|check|willing|consent|pending',
  ),
  'questions.disciplinaryRecord': s(
    '是否受过处分|有无处分|是否有处分记录|是否受过纪律处分|在校期间是否受过处分|有无违纪处分|是否有违纪记录|是否受过学校处分|是否有违规违纪记录',
    'Have you ever been subject to disciplinary action|Have you been the subject of disciplinary action|Disciplinary action|Have you ever been disciplined|Any disciplinary proceedings',
    '是否无|没有|未受|说明|详情|详细|no disciplinary|never|not been|details|explain|describe',
  ),
  'questions.nonCompete': s(
    '是否有竞业限制|是否存在竞业限制|是否签署竞业协议|是否签订竞业协议|是否受竞业限制|有无竞业限制|是否有竞业协议|是否签有竞业限制协议|是否与原单位签有竞业协议|是否与原单位签订竞业协议|是否与前雇主签有竞业协议|竞业限制|竞业协议',
    'Are you bound by a non-compete|Are you subject to a non-compete agreement|Do you have a non-compete agreement|Non-compete agreement|Are you subject to any restraint of trade|Are you bound by any restrictive covenants',
    '是否无|不存在|没有|说明|详情|期限|details|explain|describe|not subject|not bound|until',
  ),
  'questions.policeCheckHeld': s(
    '是否有无犯罪记录证明|是否持有无犯罪记录证明|能否提供无犯罪记录证明|是否已办理无犯罪记录证明',
    'Do you have a police check|Do you have a current police check|Do you hold a current police check|Do you have a national police check|Do you have a current national police check|Do you hold a current national police check|Do you have a valid police clearance|Do you hold a police clearance|Police check held|Do you have a police clearance certificate',
    'willing|prepared|undergo|expiry|number|date|obtain',
  ),
  'questions.policeCheck': s(
    '是否愿意接受无犯罪记录审查|是否接受背景调查|是否愿意接受背景调查|是否同意背景调查|能否接受背景调查|是否接受背调',
    'Are you willing to undergo a police check|Are you willing to undergo a background check|Are you willing to complete a national police check|Willing to undergo a police check|Are you willing to undergo a criminal history check|Would you be willing to undergo a police check|Are you prepared to undergo a police check',
    '不同意|do you have|do you hold|current|expiry|number',
  ),
  'questions.childrenCheck': s(
    '是否持有儿童工作许可|是否持有儿童工作检查证明',
    'Do you have a current Working with Children Check|Do you hold a valid Working with Children Check|Do you hold a Working with Children Check|Do you have a Working with Children Check|Do you hold a current Working with Children Check|Do you have a valid Working with Children Check|Do you hold a blue card|Current Working with Children Check|WWCC',
    'willing|obtain|number|expiry|state|date|apply',
  ),
  'questions.preMedical': s(
    '是否接受入职体检|是否愿意接受入职体检|能否接受入职体检|是否同意入职体检',
    'Are you willing to undergo a pre-employment medical|Are you willing to undergo a medical assessment|Willing to undergo a pre-employment medical|Are you willing to undertake a pre-employment medical and drug test|Are you willing to undergo a drug and alcohol test',
  ),
  'questions.firstAid': s(
    '是否持有急救证书|是否有急救证|有无急救证书|是否持有急救证',
    'Do you hold a first aid certificate|Do you have a current first aid certificate|Do you hold a current first aid certificate|Current first aid certificate|First aid certificate held',
    'willing|obtain|expiry|number|date|name',
  ),

  // Two certificates in one question: the answer is given to both together, as forms ask it.
  'questions.graduateOnTime': s(
    '能否按时毕业|是否能按时毕业|能否按期毕业|是否可以按时毕业|能否按时取得毕业证和学位证|是否能按期取得毕业证书和学位证书|能否如期毕业|毕业时能否取得双证|能否按期取得双证',
    'Will you graduate on time|Are you on track to graduate|Do you expect to graduate on time|Will you complete your degree on time',
    '不能|无法|原因|日期|时间为|date|reason|not graduate',
  ),
  'questions.failedCourses': s(
    '是否有挂科|是否挂过科|有没有挂过科|有无挂科|是否挂科|是否有不及格科目|有无不及格科目|在校期间是否有挂科|是否有挂科记录|是否有补考|有无补考|是否有重修',
    'Have you failed any subjects|Have you failed any courses|Have you ever failed a unit|Any failed subjects',
    '是否无|没有|门数|几门|说明|原因|科目名称|how many|explain|details|never',
  ),
  'questions.wonScholarship': s(
    '是否获得过奖学金|是否获得奖学金|有无奖学金|是否曾获奖学金|在校期间是否获得奖学金',
    'Have you received a scholarship|Have you ever been awarded a scholarship|Have you held a scholarship',
    '名称|级别|金额|次数|说明|name|amount|how many|details|which',
  ),
  'questions.startupExperience': s(
    '是否有创业经历|有无创业经历|是否创业过|是否有过创业经历|是否有创业经验',
    'Have you started a business|Have you ever founded a company|Do you have startup experience|Have you founded a startup',
    '描述|说明|详情|名称|describe|details|name|explain',
  ),
  'questions.jobRotation': s(
    '是否接受轮岗|能否接受轮岗|是否愿意轮岗|是否接受岗位轮换|是否接受基层锻炼|是否愿意到基层工作|能否接受基层轮岗|是否愿意从基层做起|是否接受一线轮岗|是否接受下车间',
    'Are you willing to rotate|Willing to rotate through different roles|Are you open to job rotation|Open to rotations',
    '轮班|城市|国家|shift|roster',
  ),
  'questions.overseasPosting': s(
    '是否接受海外派驻|能否接受海外派驻|是否接受驻外|能否接受驻外|是否愿意驻外|是否接受海外工作|是否愿意到海外工作|是否接受外派海外|是否愿意外派海外|是否接受长期驻外',
    'Are you willing to work overseas|Are you willing to be posted overseas|Willing to accept an overseas assignment|Open to international assignments|Willing to be based overseas',
    '国家|地区|城市|经历|which|country|preferred|experience',
    '海外|驻外|国外|境外|overseas|international|abroad',
  ),
  'questions.needsHousing': s(
    '是否需要住宿|是否需要公司提供住宿|是否需要提供住宿|是否需要宿舍|是否需要公司宿舍|是否申请宿舍|是否住宿|是否需要安排住宿',
    'Do you require accommodation|Do you need accommodation|Do you require staff housing|Will you need staff accommodation',
    '面试|笔试|补贴|地址|interview|assessment|allowance|reasonable|adjustment|disability',
  ),
  'questions.contactTime': s(
    '方便联系时间|方便联系的时间|方便接听电话时间|方便接听电话的时间|最佳联系时间|可联系时间|方便沟通时间',
    'Best time to contact you|Best time to call|Preferred contact time|Preferred time to be contacted|When is the best time to contact you|Best time to reach you',
    '紧急|证明人|referee|emergency',
  ),
  'questions.appliedBefore': s(
    '是否应聘过本公司|是否曾应聘过本公司|是否应聘过我司|是否曾应聘我司|是否投递过本公司|是否参加过本公司面试|是否曾参加过我司面试|是否面试过我司|是否曾投递过我司简历',
    'Have you previously applied to our graduate program|Have you previously applied to this program|Have you applied to our graduate program before|Have you applied to this program before|Have you previously applied to us|Have you applied to us before|Have you previously applied for a role with us|Have you applied for a position with us before|Have you previously applied to this company|Have you applied here before',
    '岗位名称|时间|结果|几次|when|which|details|outcome|result',
  ),
  // Yes means it happened, so a sentence that says it never did is left to the applicant.
  'questions.dismissedBefore': s(
    '是否曾被辞退|是否被辞退过|是否曾被解雇|是否曾被开除|是否曾被公司辞退|是否有被辞退经历|有无被辞退记录',
    'Have you ever been dismissed|Have you ever been dismissed from a job|Have you ever been terminated|Have you ever been fired|Have you ever had your employment terminated|Have you ever been terminated from employment',
    '是否无|没有|从未|说明|原因|never|not been|explain|details|reason|describe',
  ),
  'questions.heavyLifting': s(
    '能否搬运重物|是否能搬运重物|能否从事体力劳动|是否能够从事体力工作|能否适应体力劳动',
    'Are you able to lift heavy items|Are you able to perform manual handling|Able to perform manual handling tasks|Are you physically able to lift|Able to lift heavy objects|Can you lift heavy items|Are you comfortable with manual handling|Are you able to lift up to',
    '证书|培训|certificate|training|experience',
  ),
  'questions.whiteCard': s(
    '是否持有白卡|是否持有建筑白卡|是否有建筑白卡',
    'Do you hold a White Card|Do you have a White Card|Do you hold a current White Card|Do you have a construction induction card|Do you hold a construction white card|White Card held',
    'willing|obtain|number|expiry|state|date',
  ),
  'questions.rsaCertificate': s(
    '是否持有RSA证书|是否有RSA证书|是否持有RSA',
    'Do you hold an RSA|Do you have a valid RSA|Do you hold a valid RSA|Do you hold a current RSA certificate|Do you have an RSA|Do you have a current RSA certificate|Do you hold a current RSA|Do you hold a Responsible Service of Alcohol certificate|Do you have a Responsible Service of Alcohol certificate|Responsible Service of Alcohol certificate|RSA certificate',
    'willing|obtain|number|expiry|state|date|key|encryption',
  ),
  'questions.forkliftLicence': s(
    '是否持有叉车证|是否有叉车证|有无叉车证|是否持有叉车驾驶证',
    'Do you hold a forklift licence|Do you have a forklift licence|Do you hold a current forklift licence|Do you have a forklift license|Do you hold a valid forklift license|Forklift licence|Forklift license',
    'willing|obtain|number|expiry|class|date|experience',
  ),
  'questions.needsHousehold': s(
    '是否需要解决户口|是否需要落户|是否需要公司解决户口|是否有落户需求|是否需要办理落户|是否需要户口指标',
    'Do you need household registration support|Do you require hukou sponsorship',
    '',
    '户口|落户|household|hukou',
  ),
  'questions.paidSocialInsurance': s(
    '是否缴纳过社保|是否曾缴纳社保|是否有社保缴纳记录|是否缴过社保|毕业后是否缴纳过社保|是否交过社保|是否有社保记录',
    'Have you paid social insurance in China|Have you ever paid Chinese social insurance',
    '地点|所在地|城市|时间|起始|编号|where|when|number',
  ),
  'questions.archivePlace': s(
    '档案所在地|人事档案所在地|档案存放地|档案存放单位|档案所在单位|人事档案存放地|档案保管单位|档案存放地点',
    'Personnel file location|Location of personnel file|Where is your personnel file kept',
    '编号|号码|电话|联系人|number|phone',
  ),
  'questions.passportHeld': s(
    '是否持有护照|是否有护照|是否持有有效护照|是否有有效护照|是否持有因私护照|有无护照',
    'Do you hold a valid passport|Do you have a valid passport|Do you hold a current passport|Do you have a passport',
    '号码|有效期|签发|国家|哪国|澳大利亚|澳洲|number|expiry|issue|which|country|australian|new zealand|uk|us|eu',
  ),
  'questions.eyesight': s(
    '视力|视力情况|视力状况|裸眼视力|矫正视力|双眼视力|左右眼视力',
    'Eyesight|Vision|Visual acuity',
    '左眼|右眼|色盲|色弱|近视度数|是否|公司|mission|statement|colour|color|left|right|company|our',
  ),
  'questions.clothingSize': s(
    '衣服尺码|服装尺码|工服尺码|工作服尺码|上衣尺码|T恤尺码|衣服尺寸|服装号码|文化衫尺码',
    'Clothing size|Shirt size|T-shirt size|Uniform size|Top size',
    '裤|鞋|帽|pants|trouser|shoe|boot',
  ),
  'questions.shoeSize': s('鞋码|鞋子尺码|工鞋尺码|劳保鞋码|鞋号', 'Shoe size|Boot size|Safety boot size'),
  'questions.dietary': s(
    '饮食忌口|有无忌口|饮食禁忌|忌口|饮食要求|特殊饮食要求|饮食习惯|食物过敏或忌口',
    'Dietary requirements|Do you have any dietary requirements|Special dietary requirements|Dietary restrictions|Any dietary requirements|Dietary needs',
  ),

  // ------------------------------------------------------------ diversity
  'diversity.indigenous': s(
    '原住民|澳洲原住民|原住民身份|是否原住民|原住民或托雷斯海峡岛民',
    'Aboriginal or Torres Strait Islander|Aboriginal and/or Torres Strait Islander|Are you of Aboriginal or Torres Strait Islander origin|Do you identify as Aboriginal or Torres Strait Islander|Do you identify as Aboriginal and/or Torres Strait Islander|Indigenous|Indigenous status|Indigenous Australian|First Nations|First Nations status|Aboriginal|Torres Strait Islander',
  ),
  'diversity.disability': s(
    '残疾|残障|是否残疾|残疾状况|是否有残疾|残疾情况|残疾人',
    'Disability|Do you have a disability|Do you identify as a person with disability|Person with disability|Disability status|Do you identify as having a disability|Do you identify as having disability|Do you consider yourself to have a disability|Are you living with a disability|Disability or long-term health condition|Long-term health condition',
  ),
  'diversity.genderIdentity': s(
    '性别认同|性别身份|性少数|性别多元',
    'Gender identity|LGBTIQ|LGBTQ|LGBTQIA+|Gender diversity|Do you identify as LGBTIQ+|LGBT',
  ),
  'diversity.veteran': s(
    '退伍军人|是否退伍军人|是否退役军人|退役军人|军人身份|服役经历|是否当过兵|是否服过兵役|兵役情况|是否服役',
    'Veteran|Veteran status|Are you a veteran|Military service|Armed forces|Protected veteran|Defence force|Have you served in the Australian Defence Force',
  ),

  // ------------------------------------------------------------ free text + files
  'misc.selfIntroduction': s(
    '自我评价|自我鉴定|自我介绍|个人简介|个人介绍|自我描述|个人总结|个人陈述|个人特点|个人评价|自我PR|自己PR',
    'Tell us about yourself|About you|About me|Introduce yourself|Personal statement|Professional summary|Personal summary|Bio|Short bio|Describe yourself|Self introduction|Self-introduction|Self assessment',
    // "Tell us about your work rights" is about one thing, and not about the person.
    'your work rights|your working rights|your right|your visa|your project|your skills|your availability|your salary|your team|your portfolio',
  ),
  // Long-text answers: drafted from the resume, shown in the side panel, written only when the applicant says so.
  'answers.coverLetter': s(
    '求职信|自荐信|求职信内容|附信|致招聘方的信|求职自荐信',
    'Your message to us|Message to the hiring manager|Message to the hiring team|Your message to the employer|Cover letter|Covering letter|Cover note|Letter of application|Motivation letter|Motivational letter|Letter of motivation',
    '上传|附件|upload|attach|file',
  ),
  'answers.whyUs': s(
    '为什么选择我们|为什么选择本公司|为什么想加入我们|为什么加入我们|为何选择我们|为什么选择我司|为什么应聘该岗位|为什么申请这个职位|你为什么想加入|选择我们的理由|应聘动机|求职动机|申请动机|加入我们的原因|志望动机|志望動機|志愿动机|应聘理由|应聘原因',
    'Why are you interested in this program|Why are you interested in our graduate program|Why are you interested in our program|Why are you interested in our company|Why do you want to join our graduate program|Why do you want to work for us|Why do you want to work here|Why do you want to join us|What excites you about this role|What excites you about this opportunity|What excites you about working here|Why are you interested in this role|Why are you interested in this position|Why this role|Why us|Why do you want this job|Why are you applying|What attracted you to this role|What interests you about this role|Motivation for applying',
  ),
  'answers.strengths': s(
    '个人优势|你的优势|我的优势|核心优势|主要优势|个人亮点|优势特长|你的长处|个人长处|你有哪些优势',
    'What are your key strengths|What are your strengths|Key strengths|Your strengths|Strengths|Main strengths|What makes you a strong candidate|What sets you apart|Why should we hire you',
    '劣势|缺点|不足|weakness|weaknesses',
  ),
  'answers.experience': s(
    '相关经验|相关经历|与岗位相关的经历|与岗位相关的经验|与应聘岗位相关的经历|与应聘职位相关的经验|请描述相关工作经验|请简述您的相关经验|岗位匹配经历|你有哪些相关经验|你与该岗位匹配的经历',
    'Relevant experience|Describe your relevant experience|What relevant experience do you have|Tell us about your relevant experience|Summary of relevant experience|Please describe your relevant experience|What experience do you have that is relevant to this role|How does your experience relate to this role|Outline your relevant experience',
    '年|月数|时长|years|months|how many|how long|姓名|公司',
  ),
  'answers.proudProject': s(
    '最有成就感的项目|最满意的项目|最自豪的项目|印象最深的项目|请介绍一个你最满意的项目|介绍一个你做过的项目|请描述一个你做过的项目|介绍一个最能体现你能力的项目|你做过的最有挑战的项目',
    'Tell us about something you built that you are proud of|Tell us about something you have built|Describe something you built|Describe a project you are proud of|Tell us about a project you are proud of|Tell us about a project you have worked on|Describe a project you have worked on|What project are you most proud of|Describe your most challenging project|Tell us about your favourite project|Describe a technical project you have worked on',
    '名称|时间|链接|name|link|date',
  ),
  'answers.achievement': s(
    '最有成就感的一件事|你最大的成就|你最大的成就是什么|最自豪的事|印象最深刻的成就|请描述你最大的成就|个人主要成就|最突出的成绩|工作中最大的成就|你取得的最大成就',
    'What is your greatest achievement|Greatest achievement|What achievement are you most proud of|Describe your greatest achievement|Tell us about your greatest achievement|What accomplishment are you most proud of|Describe an achievement you are proud of|Biggest achievement|Most significant achievement|Proudest achievement',
    '时间|奖项|证书|缺点|弱点|不足|失败|遗憾|date|award|certificate|weakness|failure|mistake',
  ),
  'answers.careerPlan': s(
    '职业规划|职业发展规划|个人职业规划|未来规划|职业目标|未来五年规划|未来三到五年规划|职业生涯规划|发展规划|个人发展规划',
    'Where do you see yourself in five years|Where do you see yourself in 5 years|Career goals|Career plan|Career aspirations|Career objectives|Long-term goals|Future plans|Professional goals|Career development goals',
  ),
  'misc.hobbies': s(
    '兴趣爱好|爱好|兴趣|特长爱好|兴趣特长|业余爱好|个人爱好|爱好特长',
    'Hobbies|Interests|Hobbies and interests|Interests and hobbies|Personal interests|Outside interests|Hobbies & interests',
  ),
  'misc.resumeText': s(
    '粘贴简历|简历内容|简历正文|简历全文|文本简历|文字简历|粘贴简历内容|简历文本|请粘贴简历|纯文本简历',
    'Paste your resume|Paste resume|Paste your CV|Paste CV|Resume text|CV text|Text resume|Plain text resume|Copy and paste your resume|Copy and paste your CV|Resume content|Paste your resume here|Paste your resume text',
    '上传|附件|链接|upload|attach|file|link|url|cover letter',
  ),
  // In a text box: as a file it is attachments.resume, under the same words.
  'misc.timeline': s(
    '个人简历|本人简历|学习工作简历|学习及工作简历|学习工作经历|学习和工作经历|学习及工作经历|学习与工作经历|主要学习工作经历|个人学习工作经历|个人经历|主要经历|主要简历|简历（从高中填起）|个人简历（从高中填起）|本人学习工作简历',
    'Education and employment history|Education and work history|Chronological history|Employment and education history',
    '上传|附件|链接|粘贴|全文|正文|upload|attach|file|link|url|paste',
  ),
  'misc.awardsText': s(
    '竞赛经历|参赛经历|竞赛获奖情况|竞赛获奖经历|比赛经历|竞赛情况|奖惩情况|奖惩记录|奖惩信息|何时何地受过何种奖励|受过何种奖励|所获奖励|所受奖励|获奖及荣誉情况|获奖情况|获奖情况说明|主要奖项|主要荣誉及奖励|获得奖励情况',
    'List your awards|Awards received|Honours and awards received|Honors and awards received',
    '名称|时间|日期|级别|等级|单位|name|date|level|issuer',
  ),
  'misc.familyText': s(
    '家庭主要成员|家庭成员|家庭主要成员情况|家庭成员情况|家庭成员及社会关系|家庭成员及主要社会关系|家庭主要成员及社会关系|家庭主要成员及重要社会关系|主要家庭成员|主要社会关系',
    'Family members|Details of family members',
    '姓名|单位|职务|电话|人数|是否|name|number|phone|how many',
  ),
  'attachments.resume': s(
    '简历|上传简历|简历附件|附件简历|简历文件|个人简历|上传附件简历|电子简历|简历上传|上传您的简历',
    'Resume|Resume/CV|CV|Upload resume|Upload your resume|Upload CV|Attach resume|Attach your CV|Resume upload|CV upload|Curriculum vitae|Resume file',
    '照片|成绩单|封面|求职信|photo|transcript|cover|picture|portrait',
  ),
  'attachments.photo': s(
    '照片|证件照|个人照片|上传照片|头像|上传头像|免冠照片|一寸照片|一寸照|电子照片|相片',
    'Photo|Photo upload|Profile photo|Profile picture|Upload photo|Picture|Headshot|Passport photo|Your photo|Avatar',
  ),
  // A link on a text box is contact.portfolio, under the same words: the box's kind tells the two apart.
  'attachments.portfolio': s(
    '作品集|作品附件|作品集附件|上传作品集|作品集文件|作品文件|上传作品|个人作品集',
    'Portfolio|Portfolio upload|Upload portfolio|Upload your portfolio|Portfolio file|Work samples|Work sample|Design portfolio|Attach portfolio',
    // One box for both takes the resume.
    '简历|resume|cv',
  ),
  'attachments.transcript': s(
    '成绩单|上传成绩单|成绩单附件|学业成绩单|在校成绩单|成绩证明',
    'Transcript|Academic transcript|Academic record|Official transcript|Upload transcript|Transcript upload|Academic results|Record of results|Statement of results',
  ),
  // As text, a cover letter is answers.coverLetter: the box's kind tells the two apart.
  'attachments.coverLetter': s(
    '求职信|求职信附件|上传求职信|自荐信|自荐信附件',
    'Cover letter|Covering letter|Upload cover letter|Cover letter upload|Attach cover letter|Cover letter file|Upload your cover letter|Motivation letter',
    '简历|resume|cv',
  ),
  'attachments.diploma': s(
    '毕业证|学位证|毕业证书|学位证书|学历证书|学历证明|学位证明|毕业证学位证|毕业证/学位证|学历学位证书|学历证书附件|学位证书附件|上传毕业证|上传学位证|学信网学历证明|教育部学历证书电子注册备案表|学籍证明|学籍验证报告',
    'Degree certificate|Graduation certificate|Diploma|Diploma upload|Proof of degree|Proof of qualification|Testamur|Evidence of qualification|Academic certificate',
    '成绩单|编号|号码|时间|日期|number|date|transcript',
  ),
  'attachments.languageCert': s(
    '四六级证书|英语证书|外语证书|语言证书|四六级成绩单|英语成绩单|语言成绩证明|外语水平证书|英语等级证书|外语成绩证明|雅思成绩单|托福成绩单|四级证书|六级证书',
    'Language certificate|English test results|IELTS certificate|Language test report|Proof of English|English proficiency certificate|Test report form|TOEFL score report',
    '编号|号码|分数|时间|日期|number|score|date',
  ),
  'attachments.certificates': s(
    '证书附件|证书文件|上传证书|资格证书附件|获奖证书|获奖证书附件|荣誉证书|证书扫描件|相关证书|其他证书|职业资格证书附件|证书图片|获奖证明',
    'Certificates|Upload certificates|Certificate upload|Supporting certificates|Certificates and licences|Award certificates|Licence upload|Certificate file',
    '编号|号码|名称|时间|日期|number|name|date',
  ),
};
