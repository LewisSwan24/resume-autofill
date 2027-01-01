// Where somebody can be called or found: phone numbers, chat accounts and addresses, the applicant's own or those of
// anyone named with them. What is kept of a form leaves these out unless the person asks for them. An e-mail address is
// not among them. A row too few in a copy is the smaller harm, so a label with such a word in it counts, and only a plain
// question about something else does not. Used in the page as well, so it brings nothing else along. Pure.

/** The resume's own names: contact.altPhone, emergencyContact.nameAndPhone, family.address. */
const BY_KEY = /phone|mobile|wechat|\.qq$|address|postcode|^basics\.(?:household|currentLocation)$/i;

const WORDS_ZH = /电话|手机|座机|固话|联系方式|联系号码|微信|(?<![a-z])qq(?![a-z])|whatsapp|住址|地址|通讯处|门牌|邮编|邮政编码|户籍所在|户口所在|家庭所在|现居|居住地|居住城市|常住/i;
const WORDS_EN =
  /\b(?:(?:tele|cell|smart)?phones?|mobiles?|landline|tel|fax|cell|wechat|contact (?:no|num|number|numbers|details|info|information)|address(?:es)?|post ?code|postal code|zip|street|suburb|residence|residential|(?:current|home) (?:city|location|town))\b/i;
/** 作品集地址 and an e-mail address lead to no door. Taken out first, so that "邮箱地址 / 手机" still counts. */
const ONLINE = /(?:邮箱|邮件|网站|网址|网页|作品集?|博客|主页|链接|代码|仓库|项目|github|gitee|领英|linkedin|ip|url)\s*的?\s*(?:链接)?\s*地址|\b(?:e-?mail|web|website|web ?site|ip|portfolio|url|site|github|linkedin) address(?:es)?\b/gi;

/** Asks for a story, an opinion or a yes. */
const A_QUESTION =
  /[?？]|请(?:描述|说明|介绍|谈|分享|举例|简述|阐述)|描述|谈谈|怎么看|如何|为什么|是否|能否|可否|有没有|经验|经历|应用|产品|运营|公众号|小程序|面试|品牌|市场|行业|\b(?:describe|tell us|explain|how|why|what|which|do you|did you|have you|are you|can you|would you|experience|interview|products?|apps?|marketing|campaigns?|industry)\b/i;
/** And yet asks for the number or the place itself: "What is your phone number?" */
const THE_THING_ITSELF =
  /号码|住址|多少|详细地址|(?:通讯|通信|家庭|居住|收件|邮寄|联系)地址|(?:联系|紧急|家庭|备用|本人|家长|推荐人|证明人)\S{0,6}(?:电话|手机|方式)|[你您]的\S{0,4}(?:电话|手机(?!应用|品牌|产品|游戏)|地址|微信(?!的|公众)|qq)|\b(?:phone|mobile|telephone|contact|cell) (?:no|num|numbers?)\b|\b(?:your|home|postal|mailing|residential|street|current|permanent) (?:\w+ )?(?:address|phone|mobile|post ?code|suburb)\b(?! (?:interview|app|product))/i;

/** Without the marks and the remark in brackets after it: "Address?", "微信号（是否同手机号）". */
const bare = (text: string): string => text.replace(/[([【][^)\]】]*[)\]】][\s*:.?。_-]*$/u, '').replace(/[\s*:.?。_-]+$/u, '');
const ENDS_ZH = new RegExp(`(?:${WORDS_ZH.source})(?:号码?|城市|地|方式|\\s*\\d+)?$`, 'i');
const ENDS_EN = new RegExp(`${WORDS_EN.source}(?: (?:no|num|numbers?|name|line))?(?: \\d+)?$`, 'i');

export const asksForReach = (label: string): boolean => {
  const text = label.normalize('NFKC').replace(ONLINE, ' ').replace(/[\s_]+/g, ' ');
  // "Phone1", "Address2": the number is no part of the word.
  const plain = text.replace(/([a-z])(\d)/gi, '$1 $2');
  if (!WORDS_ZH.test(plain) && !WORDS_EN.test(plain)) return false;
  // "How should we reach you by phone?" goes as well: a label that ends in the word is taken for the box itself.
  const end = bare(plain);
  return ENDS_ZH.test(end) || ENDS_EN.test(end) || !A_QUESTION.test(plain) || THE_THING_ITSELF.test(plain);
};

/** A mobile number in a short answer, alone or beside a name, whatever the question is called. */
const MOBILE = /(?<![\d.])(?:(?:\+|00)?86[ -]?)?1[3-9]\d[ -]?\d{4}[ -]?\d{4}(?!\d)|(?<![\d.])(?:(?:\+|00)?61[ -]?(?:\(0\) ?)?|0)4\d{2}[ -]?\d{3}[ -]?\d{3}(?!\d)/;
const SHORT = 80;
/** Nothing but a number, however it is grouped: (0412) 345.678, 138.1234.5678. */
const ONLY_A_NUMBER = /^[+\d\s().\-–/]{8,24}$/;
const MOBILE_DIGITS = /^(?:(?:00)?(?:86)?1[3-9]\d{9}|(?:(?:00)?610?|0)4\d{8})$/;
const holdsMobile = (value: string): boolean => {
  const text = value.normalize('NFKC').trim();
  return text.length <= SHORT && (MOBILE.test(text) || (ONLY_A_NUMBER.test(text) && MOBILE_DIGITS.test(text.replace(/\D/g, ''))));
};

export const isReachable = (f: { fieldKey?: string | null; label: string }, value = ''): boolean => (f.fieldKey ? BY_KEY.test(f.fieldKey) : asksForReach(f.label)) || holdsMobile(value);
