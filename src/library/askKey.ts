// A form's own question, compared word for word. Used in the page, so it brings nothing else along. Pure.

/** Labels the plan cuts end in this: two long questions may differ after it. */
const CUT = /…$/;

export const askKey = (label: string): string => label.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');

/** Means something only beside another question, or beside nothing at all. */
const LEANS_ON_ANOTHER =
  /^\s*[*＊]?\s*(?:if\b|please (?:specify|explain|provide|describe|give)|other\b|details?\b|comments?\b|reason\b|name\b|date\b|number\b|text\b|answer\b|select\b|description\b|若|如(?:是|有|果|选)|请(?:说明|注明|填写|选择|输入|描述|补充)|其他|其它|说明|备注|原因|详情|名称|姓名|时间|日期|编号|内容|标题)/i;
/** Never written down a second time: papers, accounts, passwords. */
const PRIVATE =
  /身份证|证件号|护照号|银行|卡号|账号|帐号|密码|验证码|社保号|passport n|licen[cs]e n|tax file|\btfn\b|\bssn\b|social security|\bbank|\bbsb\b|account n|password|passcode|medicare|credit card|national id|identity n|birth/i;
/** About this very employer, whoever that is. */
const ABOUT_THE_EMPLOYER = /我司|贵司|本公司|贵公司|本集团|本行|我行|贵行|本单位|贵单位|\b(?:us|our|here|this (?:company|organi[sz]ation|employer|firm|group))\b/i;

export const aboutTheEmployer = (label: string): boolean => ABOUT_THE_EMPLOYER.test(label);

/** A paper's number, an account or a password: nothing in a resume's words answers it. */
export const asksForSecret = (label: string): boolean => PRIVATE.test(label);

/** A question that stands by itself, and whose answer may be kept for the next form of the same employer. */
export function mayRemember(label: string): boolean {
  const n = [...askKey(label)].length;
  return n >= 4 && !CUT.test(label.trim()) && !LEANS_ON_ANOTHER.test(label) && !asksForSecret(label);
}
