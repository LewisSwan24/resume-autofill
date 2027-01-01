// What in a job's own words should make the applicant stop and look: money to pay first, an account to lend, pay that needs
// no work, work without pay. Each is shown with the sentence it stands in. It never says that an ad is a fraud, only what
// it says and what to check, and saying nothing does not mean an ad is safe. Pure.
import { sentenceAt } from './sentenceAt';

export type WarningId = 'payFirst' | 'trainingLoan' | 'account' | 'tooEasy' | 'abroad' | 'paidOffer' | 'papersFirst' | 'offSite' | 'unpaid' | 'noBase' | 'contractor';

export interface JobWarning {
  id: WarningId;
  said: string;
  /** Grave ones first: money, accounts and being taken abroad. */
  grave: boolean;
}

/** 本公司不收取任何费用, "we never ask for payment": the same words said the other way round. */
const SAID_AGAINST = /不(?:会|得|向|收|需|用|要)|(?:无需|无须)(?!经验|学历|任何经验|基础|技能)|免(?:费|收|押金)|谨防|切勿|警惕|拒绝|严禁|均为(?:诈骗|虚假)|如遇|凡是?(?:要求|以)|\b(?:never|not|no (?:fee|cost|deposit|payment)|beware|scam|fraud)/i;

const RULES: readonly (readonly [WarningId, boolean, RegExp])[] = [
  ['payFirst', true, /(?:交纳?|缴纳?|收取?|支付|预付|付)[^。\n，,]{0,10}(?:押金|保证金|培训费|服装费|工装费|资料费|报名费|建档费|中介费|体检费|会员费)|(?:押金|保证金|培训费|服装费|报名费|建档费)[^。\n，,]{0,8}(?:元|自理|入职时|入职前)|\b(?:pay|payment of|cover)\b[^.\n]{0,30}\b(?:training fee|registration fee|deposit|starter (?:kit|pack)|admin(?:istration)? fee|background check fee)\b|\b(?:upfront|up-front|refundable) (?:fee|payment|deposit)\b/gi],
  ['trainingLoan', true, /培训贷|先(?:培训|学习)后(?:上岗|就业|付费)|(?:分期|贷款)[^。\n]{0,8}(?:学费|培训)|(?:学费|培训费)[^。\n]{0,8}(?:分期|贷款)|岗前培训[^。\n]{0,10}(?:收费|费用\s*\d)/g],
  ['account', true, /刷单|刷信誉|跑分(?:平台|兼职|赚)|(?:出租|出借|借用|提供)[^。\n]{0,6}(?:银行卡|银行账户|对公账户|支付宝|收款码|手机卡)|代收(?:款|货款)|垫付|拉人头|(?:银行卡|支付宝|网银|微信支付)[^。\n]{0,4}(?:密码|验证码)|\b(?:online |internet )?banking (?:password|log-?in|details)\b|\b(?:receive|transfer|forward)\b[^.\n]{0,40}\b(?:funds|payments|money|parcels|packages)\b[^.\n]{0,40}\b(?:your (?:own |personal )?(?:bank )?account|from home|your (?:home )?address)\b|\bmystery shopper\b|\bgift cards?\b/gi],
  ['tooEasy', true, /日赚\s*\d|日入\s*(?:过)?\s*[\d千万]|(?:轻松|稳定)?月入\s*(?:过|破)\s*[\d万]|躺赚|轻松赚|动动手指|(?:足不出户|在家|宝妈)[^。\n]{0,12}(?:赚|日结|兼职)|\bearn (?:up to )?(?:A?\$|USD|AUD)\s?\d[\d,]*\+? (?:a|per|every) (?:day|week)\b[^.\n]{0,40}(?:home|online|phone)|\b(?:unlimited earning|easy money|quick cash|be your own boss)\b/gi],
  ['abroad', true, /(?:缅甸|缅北|柬埔寨|老挝|西港|金边|妙瓦底)[^。\n]{0,40}(?:高薪|包机票|包吃住|包签证|客服|打字|推广)|(?:高薪|包机票|包签证)[^。\n]{0,40}(?:缅甸|缅北|柬埔寨|老挝|西港|金边|妙瓦底)/g],
  ['paidOffer', true, /付费(?:内推|实习)|(?:内推|名额|代投|保录|保\s*offer|包过)[^。\n]{0,8}(?:费|元|收费)|保\s*(?:录|过|offer)|\b(?:pay|fee|charge)\b[^.\n]{0,30}\b(?:for )?(?:visa )?sponsorship\b|\bguaranteed (?:job|placement|visa)\b/gi],
  ['papersFirst', false, /(?:面试前|投递时|报名时|先)[^。\n]{0,10}(?:提供|发送|上传)[^。\n]{0,8}(?:身份证|银行卡)(?:正反面|照片|号)|\b(?:send|provide|attach|include)\b[^.\n]{0,30}\b(?:bank (?:account )?details|credit card|passport (?:copy|number)|tax file number|TFN|licen[cs]e number)\b/gi],
  ['offSite', false, /(?:加|添加|联系)\s*(?:我|我们|客服|HR|人事)?\s*(?:的)?\s*(?:微信|薇信|威信|[vV][xX]|QQ群|纸飞机|飞机|[Tt]elegram)|\b(?:contact|message|text|add|reach) (?:me|us)?\s*(?:only )?(?:on|via|through) (?:whatsapp|telegram|wechat|signal)\b/gi],
  ['unpaid', false, /无薪|(?:试岗|试工|试用)[^。\n]{0,12}(?:不(?:发|计|算|给)\s*(?:工资|薪资|薪酬|钱)|无\s*工资)|(?:没有|无)\s*(?:实习)?(?:工资|薪酬|薪资|补贴)(?!限|上限)|\bunpaid\b(?! leave| break| overtime is not| carer| parental)|\bwithout pay\b|\bvoluntary (?:role|position|internship)\b/gi],
  ['noBase', false, /无底薪|没有底薪|纯提成|\bcommission[- ]only\b|\b100% commission\b/gi],
  ['contractor', false, /\b(?:must (?:have|hold|provide)|need|require[sd]?|with) (?:your own |an? |a valid |current )*ABN\b|\bABN (?:is )?(?:required|essential|holders? only|only)\b|(?:签|签订)\s*(?:劳务|合作|承揽)(?:协议|合同)/gi],
];

export function warningsOf(text: string): JobWarning[] {
  const own = text.slice(0, 40_000);
  const plain = own.normalize('NFKC');
  const shown = own.length === plain.length ? own : plain;
  const out: JobWarning[] = [];
  for (const [id, grave, re] of RULES) {
    for (const m of plain.matchAll(re)) {
      const said = sentenceAt(shown, m.index);
      if (id !== 'unpaid' && id !== 'noBase' && SAID_AGAINST.test(said)) continue;
      out.push({ id, grave, said });
      break;
    }
  }
  return out;
}
