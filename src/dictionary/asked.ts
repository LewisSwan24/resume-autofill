// A label written as a question to the applicant ("Can we get your first name, please?", "请输入您的手机号码") asks
// for one thing, named right after "your". That thing is what the label means. Questions that merely mention
// "your" (yes/no questions, "the country of origin of your passport") ask for nothing here.
import { toSimplified } from './normalize';

/** The ways of asking that go straight on to "your <thing>". */
const EN_ASK =
  /^(?:(?:can|could|may)\s+(?:we|i)\s+(?:get|have|grab|take|ask\s+for|know)|what(?:'s|’s|\s+is|\s+are)|(?:what|how)\s+about|(?:please\s+)?(?:enter|provide|give\s+us|share|list|type|add|tell\s+us|let\s+us\s+know))\s+your\s+(.+)$/i;

/** Where the thing asked for ends: punctuation, a request for courtesy, or a clause about why or how. */
const EN_END = /[,;:?!.(*]|\s+(?:please|here|below|so|in\s+case|to|for|that|which|if|as|we|when)\b/i;

/** Said to sound friendly, not part of what is asked: "your best contact number". */
const EN_FILLER = /^(?:best|full\s+legal(?=\s+name))\s+/i;

/** At most this many words: past it, a sentence goes on about something else. */
const MAX_WORDS = 5;

const ZH_ASK =
  /^(?:请问)?(?:请)?(?:输入|填写|填入|提供|留下|告诉我们)?(?:一下)?(?:您|你)的(.+?)(?:是(?:什么|多少|哪里|哪个)?)?[？?。！!]?$/;

/** Where the applicant is now, asked about them rather than about "your" anything. Not where they would like to work. */
const EN_WHERE_YOU_ARE = /^(?:where\s+(?:are|do)\s+you|(?:what|which)\s+(city|town|suburb)\s+(?:are|do)\s+you)\s+(?:currently\s+|now\s+)?(?:based|located|live|living|reside)\b/i;

/** What the applicant holds or has, asked about them: "What visa type do you currently hold?", "Which visa are you on?". */
const EN_WHAT_YOU_HOLD =
  /^(?:what|which)\s+(?!of\b)(.+?)\s+(?:do\s+you\s+(?:currently\s+|now\s+)?(?:hold|have)|are\s+you\s+(?:currently\s+|now\s+)?on)[?.!\s]*$/i;

function englishAsk(text: string): string | null {
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    const where = EN_WHERE_YOU_ARE.exec(sentence.trim());
    if (where) return where[1] ? 'current city' : 'current location';
    const held = EN_WHAT_YOU_HOLD.exec(sentence.trim().replace(/\s*\*+$/, ''));
    if (held && held[1]!.split(/\s+/).length <= MAX_WORDS) return held[1]!;
    const hit = EN_ASK.exec(sentence.trim());
    if (!hit) continue;
    const rest = hit[1]!;
    const end = EN_END.exec(rest);
    const thing = (end ? rest.slice(0, end.index) : rest).replace(EN_FILLER, '').trim();
    const words = thing.split(/\s+/).filter(Boolean);
    if (words.length > 0 && words.length <= MAX_WORDS) return thing;
  }
  return null;
}

/** The number a questionnaire gives its question: "1. 你的名字", "Q3) …". */
const A_NUMBER = /^[\s*＊]*(?:Q\s*)?\d{1,2}\s*[.、．)）:：]\s*(?!\d)/i;

/** 候选人手机, 应聘者邮箱: the one whose resume it is. */
const ZH_APPLICANT = /^(?:候选人|应聘者|求职者|申请人|报名人)的?(.{2,10}?)[:：]?$/;

function chineseAsk(text: string): string | null {
  const plain = toSimplified(text).replace(/[\s*＊]+/g, '');
  const hit = ZH_ASK.exec(plain) ?? ZH_APPLICANT.exec(plain);
  const thing = hit?.[1];
  return thing && thing.length <= 10 ? thing : null;
}

/** What a question to the applicant asks for (Chinese in simplified characters); null when the label is not such a question. */
export function askedFor(label: string): string | null {
  const text = label.replace(/\s+/g, ' ').replace(A_NUMBER, '').trim();
  if (!text) return null;
  return /\p{Script=Han}/u.test(text) ? chineseAsk(text) : englishAsk(text);
}

// ---- questions worded freely ----------------------------------------------------------------------------------------

/** Questions with no "your <thing>" in them, and the plain label each one stands for. The whole question has to fit. */
const ZH_QUESTIONS: readonly (readonly [RegExp, string])[] = [
  [/^(?:目前|现在)?(?:最快|最早)?(?:什么时候|何时|多久|多长时间)(?:可以|能够?|内?可)?(?:入职|到岗|上班|开始工作)$/, '最早入职时间'],
  [/^(?:是)?(?:从|通过)(?:哪里|哪儿|何处|哪个渠道|什么渠道|哪种渠道|什么途径|何种渠道)(?:看到|得知|了解到?|知道|获知|获取|关注到?)(?:到)?(?:了)?(?:我们|我司|本次|该|此|这个|这份)?(?:的)?(?:公司|职位|岗位|招聘|招聘信息|职位信息|岗位信息|校招信息)?(?:的)?$/, '招聘信息来源'],
  [/^(?:为什么|为何)(?:会)?(?:想要?)?(?:选择|加入|应聘|申请)(?:我们|我司|本|贵|该|这个|这份)(?:公司|岗位|职位)?$/, '为什么选择我们'],
  [/^(?:最大的?|主要的?|核心的?|有哪些|有什么)(?:个人)?(?:优势|长处)(?:是什么|有哪些)?$/, '个人优势'],
  [/^(?:请)?(?:先)?(?:做|写|用.{1,6}做)?(?:一个|一段|一份|个)?(?:简单|简短|简要)?(?:的)?(?:自我介绍|介绍一下自己)$/, '自我介绍'],
  [/^每周(?:可以|可|能够?|最多可?)?(?:实习|到岗|出勤|上班|来|工作|来上班|来公司|到公司)(?:几天|多少天)$/, '每周可实习天数'],
  [/^(?:可以|可|能够?|预计)?(?:连续|持续)?(?:可以|可|能够?)?实习(?:几个月|多久|多长时间|多少个月)$/, '可实习时长'],
  [/^(?:预计)?(?:什么时候|何时|哪年|哪一年)(?:可以|能)?毕业$/, '预计毕业时间'],
  [/^(?:目前|现在|现)?(?:住|居住|生活|常住)在(?:哪里|哪儿|哪个城市|什么城市|什么地方)$/, '现居住城市'],
  [/^(?:叫什么(?:名字)?|怎么称呼|如何称呼)$/, '姓名'],
  [/^(?:目前|现在|现)?(?:在)?(?:读|上|是)?(?:大学|本科|研究生)?几年级(?:了)?$/, '年级'],
  [/^(?:会|能|熟悉|擅长|掌握)(?:使用|用|了)?(?:哪些|什么)(?:常用|办公|专业)?(?:软件|工具|技能)(?:[和或、与](?:软件|工具|技能))?$/, '专业技能'],
  [/^(?:以前|之前|过去|曾经)?(?:是否|有没有)(?:曾经?)?在(?:本|我|贵|该)(?:公司|司|集团|单位)(?:工作|任职|就职)过?$/, '是否曾在本公司工作'],
  [/^是?(?:如何|怎么|怎样)(?:得知|知道|了解|听说)(?:到)?(?:我们|我司|该职位|这个职位|此职位|本次招聘|这个岗位)(?:公司)?的?$/, '如何得知我们'],
  [/^(?:目前|现在)?在(?:哪个|哪所|什么)(?:学校|大学|院校)(?:就读|读书|上学)$/, '就读学校'],
  [/^(?:目前|现在)?(?:所?学|就读|读)(?:的)?(?:是)?(?:什么|哪个)专业$/, '所学专业'],
  // 您所学的专业, 您意向的城市: the thing itself, with what the applicant does to it in front.
  [/^(?:目前|现在)?(?:所学|所读|就读)的?专业$/, '所学专业'],
  [/^(?:目前|现在)?(?:所在|就读)的?(?:学校|大学|院校|高校)$/, '就读学校'],
  [/^(?:目前|现在|当前)(?:所在|居住)?的?城市$/, '现居住城市'],
  [/^(?:目前|现在|当前)在(?:哪个|什么|哪座)城市$/, '现居住城市'],
  [/^(?:意向|期望|希望)的?(?:工作)?(?:城市|地点)$/, '意向城市'],
  [/^(?:一周|一星期|每周|每星期)(?:可以|可|能够?|最多可?)?(?:实习|到岗|出勤|上班|来|工作)(?:几|多少)天$/, '每周可实习天数'],
  [/^(?:是)?(?:哪一?|几)届(?:的)?(?:应届)?(?:毕业生|学生)?$/, '届别'],
  [/^(?:家乡|老家)(?:是|在)?(?:哪里|哪儿|什么地方)?$/, '籍贯'],
  // Which schooling is looked at where the answer is given.
  [/^(?:大学)?(?:本科|硕士|研究生|博士|大专)(?:阶段|期间|时)?(?:所|就)?(?:读|学)?的?(?:学校|院校|大学)$/, '就读学校'],
  [/^(?:大学)?(?:本科|硕士|研究生|博士|大专)(?:阶段|期间|时)?(?:所|就)?(?:读|学)?的?专业$/, '所学专业'],
  [/^(?:意向|期望|应聘|申请)的?(?:岗位|职位)$/, '意向岗位'],
];
const ZH_HOW = /(?:如何|怎么样|怎样)$/;
/** 您是否愿意加班: the label is all of it but the 您. */
const ZH_YES_NO = /^(?:目前|现在)?(?:是否|有无|能否|可否)/;
const ZH_PLEASE = /^请(?:您)?(?:如实|准确|正确)?(?:输入|填写|填入|提供|上传|选择)(?:一下)?(?:您|你|本人)?的?(.+)$/;

const LIVE = '(?:live|reside)';
const EN_QUESTIONS: readonly (readonly [RegExp, string])[] = [
  // The country is named or not; whether the resume's rights are for it is looked at when the answer is given.
  [/^(?:do|are|can|will) you (?:be )?(?:currently |presently |now |already )?(?:(?:have|hold|possess) (?:the |a |an |any )?(?:(?:valid|current|full|legal|unrestricted|unlimited|necessary|existing|ongoing|appropriate|permanent) )*(?:right|rights|authori[sz]ation|eligibility|entitlement|permission|work rights|working rights|work authori[sz]ation)|(?:legally |lawfully )?(?:entitled|eligible|permitted|allowed|authori[sz]ed)|(?:legally |lawfully )able)(?: to (?:legally |lawfully )?work)?(?: (?:in|within) (?:the )?[a-z. ]{2,40})?(?: without (?:any )?(?:restrictions?|limitations?))?$/, 'Do you have the right to work'],
  [/^(?:which|what)(?: one)? of the (?:following|below)(?: statements| options)? best (?:describes|reflects|matches) your (?:current )?(?:right|rights|eligibility|entitlement|authori[sz]ation|work rights|working rights|visa status|work status|residency status)\b.{0,60}$/, 'Work rights status'],
  [/^(?:please )?(?:tell us about|describe|outline|confirm|state|indicate) your (?:current )?(?:work(?:ing)? rights|right to work|visa status|residency status)\b.{0,40}$/, 'Work rights status'],
  [/^when (?:did|do|will|are|were) you (?:or (?:will|do|did) you )?(?:(?:expect|expected|due|scheduled|plan|anticipate) (?:to )?)?(?:complete|completing|completed|finish|finishing|finished|graduate|graduating|graduated)(?: (?:from )?(?:your |the )?(?:current |undergraduate |university )?(?:degree|studies|study|course|university|qualification|program|programme))?$/, 'Graduation date'],
  [/^can you (?:(?:legally|lawfully) work|work (?:legally|lawfully))(?: (?:in|within) (?:the )?[a-z. ]{2,40})?$/, 'Do you have the right to work'],
  [/^(?:will|would|do|does|are) you (?:now or in the future |now, or in the future, |currently |ever )*(?:require|need|requiring)(?: or (?:in the future )?(?:require|need))? (?:employer |company |visa |immigration |work visa |our |any )*sponsorship\b.{0,120}$/, 'Do you require sponsorship'],
  [/^(?:which|what) (?:university|college|school|institution)(?: or (?:university|college|school|institution))? (?:do|did|are|have) you (?:currently )?(?:attend|attending|attended|go to|study at|studying at|enrolled at|enrolled in)$/, 'University'],
  [/^where (?:do|are) you (?:currently )?(?:study|studying)$/, 'University'],
  [/^(?:the )?(?:best|preferred) (?:phone |mobile |contact )?number to (?:reach|contact|call) you(?: on| at)?$/, 'Phone number'],
  [/^(?:the )?(?:best|preferred) e-?mail(?: address)? to (?:reach|contact) you(?: on| at)?$/, 'Email'],
  [/^how many days (?:a|per|each) week are you (?:free|available)(?: to work)?$/, 'How many days a week can you work'],
  [/^do you have (?:a|your own) car$/, 'Do you own a car'],
  [/^what (?:are|were|did|do) you (?:currently )?(?:study|studying)(?: at (?:university|college|school))?$/, 'Major'],
  [/^what (?:is|was) your (?:university |college )?(?:major|degree major|field of study)$/, 'Major'],
  [/^(?:when|what date) (?:do|will|did|are) you (?:expect(?:ed|ing)? to )?(?:be )?(?:graduate|graduating|complete|completing|finish|finishing)(?: (?:your|this) (?:degree|studies|study|course|university degree|qualification))?$/, 'Expected graduation date'],
  [/^(?:what|which) year (?:do|will|did|are) you (?:expect(?:ed|ing)? to )?(?:graduate|graduating|complete your degree|finish your degree)$/, 'Graduation year'],
  [/^(?:when|what date) (?:does|will|is) your (?:current )?visa (?:expire|due to expire|expiry)$/, 'Visa expiry date'],
  [new RegExp(`^(?:which|what) (?:australian )?(?:state|state or territory|state/territory) (?:do you|are you) (?:currently )?(?:${LIVE}|living|based|located)(?: in)?$`), 'State'],
  [new RegExp(`^(?:which|what) country (?:do you|are you) (?:currently )?(?:${LIVE}|living|based|located|residing)(?: in)?$`), 'Country of residence'],
  [/^(?:how|where) (?:did you )(?:first )?(?:hear|find out|learn)(?: about)? (?:this|the|our) (?:job|role|position|opportunity|opening|vacancy)$/, 'How did you hear about this job'],
];
const EN_ATTACH = /^please (?:attach|upload|provide|submit) (?:a copy of )?your (?:most recent |latest |current |official |unofficial )?(.+)$/;

const OUT_OF = /^(?:your |current |cumulative |overall |final )*(?:gpa|grade point average)\s*[-–:]?\s*[(（]?\s*(?:out of|on a|\/)\s*(?:a )?(?:scale of )?\d{1,3}(?:\.\d+)?(?:[- ]?point scale)?\s*[)）]?$/i;

const SAYS_HOW = /^(.{2,40}?)\s*[(（]\s*(?:(?:exactly )?as (?:in|on|per|shown|it appears|stated|written)\b[^)）]*|(?:must |should )?match(?:es|ing)?\b[^)）]*|(?:须|需|请)?(?:与|同|按)[^)）]{0,12}(?:一致|相同|填写)|(?:请)?(?:如实|准确)填写|年\s*[-/.、]?\s*月(?:\s*[-/.、]?\s*日)?|(?:actual|expected|anticipated|estimated)(?: (?:or|\/) (?:actual|expected|anticipated|estimated))?)\s*[)）]$/i;

/** 期望薪资(元/月), "Expected salary (AUD)": the unit is read where the figure is written, and names no other field. */
const MONEY_UNIT = /^(.{2,30}?)\s*[(（[]\s*(?:单位\s*[:：]\s*)?(?:税前|税后|人民币|RMB|CNY|AUD|USD|A\$|US\$|\$|¥|￥)?[\s,，]*(?:元|万元?|千元?|K|k)?\s*(?:(?:[/／每]|per)\s*(?:年|月|天|日|小时|year|annum|month|day|hour))?\s*[)）\]]$/;

/** "Legal Name (First Last)", "First and last name": the whole of it, in the order it is written. */
const FIRST_AND_LAST = 'first(?: name)?(?:\\s*[,/&+]\\s*|\\s+and\\s+|\\s+)(?:middle(?: name| initial)?(?:\\s*[,/&+]\\s*|\\s+and\\s+|\\s+))?(?:last|family)(?: name)?';
const BOTH_NAMES = new RegExp(`^(?:(?:your|full|legal|complete) )*name\\s*[-–:(（]\\s*(?:please )?(?:enter |include )?(?:your )?(?:both )?${FIRST_AND_LAST}\\s*[)）]?$|^(?:your |legal )*${FIRST_AND_LAST}$`, 'i');

export const asksBothNames = (label: string): boolean => BOTH_NAMES.test(label.normalize('NFKC').replace(/\s+/g, ' ').replace(A_NUMBER, '').replace(/[\s*＊:：]+$/, '').trim());

/** The plain label a question in free wording stands for; for finding the field, never for reading a heading. */
export function plainLabelOf(label: string): string | null {
  const named = askedFor(label);
  // 您的期望月薪（税前）: what is left can still say how to write it.
  if (named) return plainLabelOf(named) ?? named;
  const text = label.normalize('NFKC').replace(/\s+/g, ' ').replace(A_NUMBER, '').replace(/[\s*＊:：]+$/, '').trim();
  if (!text) return null;
  // "Full name (as in passport)", 姓名（与身份证一致）: how to write it, and no other field.
  const noted = SAYS_HOW.exec(text)?.[1];
  if (noted) return noted;
  // 全日制教育学历, 在职教育毕业院校: which schooling is looked at where the answer is given.
  const ofMode = /^(?:全日制|在职)教育(?:的)?(.{2,12})$/.exec(text.trim())?.[1];
  if (ofMode) return ofMode;
  // "GPA (out of 7)": the scale is read where the grade is written.
  if (OUT_OF.test(text)) return 'GPA';
  const priced = MONEY_UNIT.exec(text)?.[1];
  if (priced && /薪|酬|待遇|收入|salary|pay|compensation|remuneration|rate/i.test(priced)) return priced.replace(/^(?:您|你)的/, '');
  if (/\p{Script=Han}/u.test(text)) {
    const bare = toSimplified(text).replace(/\s+/g, '').replace(/[?？。！!]+$/, '').replace(/(?:呢|吗|的呢)$/, '');
    const please = ZH_PLEASE.exec(bare)?.[1];
    if (please) return please.length <= 10 ? please : null;
    const own = bare.replace(/^请问/, '').replace(/^(?:您|你)的?/, '');
    const asked = own.replace(/^(?:您|你)/, '');
    const known = ZH_QUESTIONS.find(([re]) => re.test(asked) || re.test(bare));
    if (known) return known[1];
    if (own === bare) return null;
    if (ZH_YES_NO.test(asked) && asked.length <= 16) return asked;
    const how = asked.replace(ZH_HOW, '');
    return how !== asked && how.length >= 2 && how.length <= 8 ? how : null;
  }
  const lower = text.toLowerCase().replace(/[?.!]+$/, '').replace(/[‘’]/g, "'").trim();
  const known = EN_QUESTIONS.find(([re]) => re.test(lower));
  if (known) return known[1];
  const attached = EN_ATTACH.exec(lower)?.[1];
  return attached && attached.split(' ').length <= 4 ? attached : null;
}
