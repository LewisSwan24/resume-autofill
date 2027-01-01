// 店铺电话, 物业地址, 宠物姓名: a word in front that is not about the applicant makes the name, number or address someone else's,
// or some place's. The words that can stand before the applicant's own are few; any other word leaves the box to the person. Pure.

/** 申请人, 应聘者, 考生, 学员: whoever fills the form in. People who are not are kept out by the dictionary. */
const WHO = '人|者|生|员|您|你|我|自己|用户|选手|客户|队长|教师|老师';
const HOW = '联系|联络|常用|有效|真实|正确|详细|具体|主要?|注册|绑定|登录|账[号户]|接收|简历|投递|目前|当前|现|新|最|国|境|海外|大陆|内地|当地|本地|澳洲|澳大利亚|澳门|香港|台湾|确认|再次|重复|输入|验证|校验|证件|身份证|护照|填写|预留|方便|第一|首选';

const OWN: readonly (readonly [RegExp, RegExp, RegExp])[] = [
  [/^basics\.(?:fullName|givenName)$/, /^(.+?)的?(?:姓名|名字|名称)$/, new RegExp(`${WHO}|真|中文|汉字|全|法定|常用|现用|证件|身份|护照|户籍|签名|签字|账[号户]|开户|简历|本|个人|英文|拼音|填|原`)],
  [/^contact\.phone$/, /^(.+?)的?(?:电话|手机|手机号|手机号码|电话号码|号码)$/, new RegExp(`${WHO}|${HOW}|手机|移动|固定|座机|住宅|家|宅|通讯|通信|日间|白天|晚|夜|短信|微信|备用|本|个人|可|\\d`)],
  [/^contact\.email$/, /^(.+?)的?(?:邮箱|邮箱地址|邮件|邮件地址|信箱)$/, new RegExp(`${WHO}|${HOW}|电子|qq|gmail|outlook|foxmail|网易|谷歌|通讯|通信|备用|本|个人|邮|\\d`, 'i')],
  [/^contact\.address(?:Full|Street|City|Province|District)$/, /^(.+?)的?(?:地址|住址)$/, new RegExp(`${WHO}|${HOW}|家|住|居|宅|通讯|通信|邮|收件|收货|寄|常|永久|固定|本|个人|所在|街道|门牌|户|^(?:省|市|区|县)|英文|中文`)],
];

const CORE_EN = /\s*\b(?:(?:tele)?phone|mobile|cell(?:phone)?|e-?mail|name|address|contact)(?:\s+(?:number|no\.?|address|id))?$/i;
/** "Departure country", "Branch postcode": the same for the parts of an address. */
const PLACE_EN = /\s*\b(?:country|state|province|city|suburb|town|post ?code|zip(?: code)?)$/i;
const OWN_WORDS = new Set(
  (
    'my your you applicant applicants candidate candidates student students participant participants volunteer volunteers member members employee employees user users account delegate attendee guest patient ' +
    'resident passenger traveller traveler driver player customer client registrant nominee crew artist author presenter speaker trainee intern apprentice worker contractor claimant claimants entrant ' +
    'contact primary main preferred best current present valid active working confirm confirmation verify repeat re enter retype again new existing usual regular ' +
    'telephone tel phone mobile cell cellular cellphone smartphone landline direct sms text whatsapp ' +
    'home house household residential residence residing permanent mailing postal mail post street physical local overseas international domestic foreign term time daytime day evening night after before hours am pm ' +
    'personal private work e email gmail number address full legal complete real actual official first given family last sur middle maiden birth passport display print printed typed signature sign certificate ' +
    'and or of for to a the in on at as it is if any different from with no not possible other than required optional line one two three 1 2 3 ' +
    'correspondence delivery shipping billing registered living where live currently what please provide include including area code country state city suburb postcode zip ' +
    'australia australian au uk british us usa american china chinese canada canadian zealand nz english native'
  ).split(' '),
);

/** Whether the word in front of 姓名, 电话, 邮箱 or 地址 can be about the applicant. */
export function canBeTheirOwn(fieldKey: string, label: string | null | undefined): boolean {
  const latin = (label ?? '').normalize('NFKC').replace(/\([^()]*\)/g, ' ').replace(/['’]s\b/g, '').replace(/[*:?.,/&-]+/g, ' ').trim();
  if (/^contact\.(?:address(?:Country|Province|City)|postcode)$/.test(fieldKey) && /^[a-z\d\s]+$/i.test(latin) && PLACE_EN.test(latin)) {
    const before = latin.replace(PLACE_EN, '').toLowerCase().split(/\s+/).filter(Boolean);
    return before.length > 3 || before.every((w) => OWN_WORDS.has(w) || w === 'province' || w === 'municipality');
  }
  if (/^(?:contact\.(?:phone|email|address)|basics\.fullName$)/.test(fieldKey) && /^[a-z\d\s]+$/i.test(latin)) {
    const before = latin.replace(CORE_EN, '').toLowerCase().split(/\s+/).filter(Boolean);
    // A longer label is a sentence, and the dictionary reads those.
    return before.length === 0 || before.length === latin.split(/\s+/).length || before.length > 3 || before.some((w) => /^(?:my|your|you)$/.test(w)) || before.every((w) => OWN_WORDS.has(w));
  }
  const text = (label ?? '').normalize('NFKC').replace(/\s*\([^()]*\)\s*/g, '').replace(/[\s*:]+/g, '');
  if (!/^[\p{Script=Han}a-z\d]+$/iu.test(text)) return true;
  for (const [key, shape, own] of OWN) {
    if (!key.test(fieldKey)) continue;
    const before = shape.exec(text)?.[1];
    return !before || own.test(before);
  }
  return true;
}
