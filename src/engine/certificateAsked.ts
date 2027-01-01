// 教师资格证编号, 执业医师资格证种类: a box that names the certificate it is about. Answered from the one certificate of
// that name on the resume, and left empty when there is none or more than one.
import type { Resume } from '../schema/resume';

type Part = 'name' | 'number' | 'date' | 'issuer' | 'expiryDate';

const PARTS: readonly [RegExp, Part][] = [
  [/(?:证书)?(?:编号|号码|证号|号)$/, 'number'],
  [/(?:获得|取得|发证|颁发|获取|领证)(?:时间|日期|年月)$/, 'date'],
  [/(?:发证|颁发|颁证)(?:机关|机构|单位)$/, 'issuer'],
  [/有效期(?:至|限)?$/, 'expiryDate'],
  [/(?:名称|种类|类别|类型|等级|级别)?$/, 'name'],
];
/** Papers that are no certificate on a resume, and words that name none in particular. */
const NOT_ONE = /签证|护照|英语|日语|法语|德语|韩语|四级|六级|毕业|学位|学历|身份|党员|学生|工作证|驾驶|驾照|结婚|离婚|健康|体检|居住|暂住|获奖|荣誉|无犯罪|离职|社保|军官|退伍|语言|外语|成绩|普通话|护照|准考|报到|是否|有无/;
const GENERAL = /^(?:持有|获得|取得|所持|相关|其他|主要|已获|所获|现有|专业|技能|职业|执业|从业|岗位|资格|技术|等级|行业|职称|国家|最高)*$/;

export interface CertificateAsked {
  /** The certificate without 证 or 证书: 教师资格. */
  stem: string;
  part: Part;
}

export function certificateAsked(label: string): CertificateAsked | null {
  const text = label.normalize('NFKC').replace(/[*:：\s]+/g, '').replace(/\([^()]*\)$/, '');
  if (text.length > 20 || NOT_ONE.test(text)) return null;
  for (const [re, part] of PARTS) {
    const at = text.search(re);
    if (at < 0) continue;
    const m = /^(\p{Script=Han}{2,12}?)(?:证书|证)$/u.exec(text.slice(0, at));
    return m && !GENERAL.test(m[1]!) ? { stem: m[1]!, part } : null;
  }
  return null;
}

/** 执业医师资格证书, "Teaching licence": one paper by its name, which the first one on the resume need not be. */
export function namesOneCertificate(label: string): boolean {
  const text = label.normalize('NFKC').replace(/[*:：]+\s*$/, '').trim();
  const zh = /^(\p{Script=Han}{2,12}?)(?:资格|执业|职业)?(?:证书|证)$/u.exec(text);
  if (zh) return !GENERAL.test(zh[1]!) && !/^(?:所获|获得|已获|持有|其他|其它|相关|主要|技能|资格|资质|职业|执业|专业|荣誉|语言|外语|从业)/.test(zh[1]!);
  return /^(?!(?:professional|other|additional|relevant|current|your|training|any|the|an?|type of|name of|occupational|industry|trade|skills?|vocational)\b)[\p{L}&/ -]{3,30} (?:certificate|certification|licen[cs]e)$/iu.test(text);
}

/** 执业医师资格 and 执业医师 are one thing: the word for the paper itself is left out of the comparison. */
const core = (name: string): string => name.normalize('NFKC').replace(/\s+/g, '').replace(/资格|执业|职业|证书|证/g, '');

export function certificateAnswer(asked: CertificateAsked, resume: Resume): { raw: string; source: string } | null {
  const wanted = core(asked.stem);
  if (wanted.length < 2) return null;
  const held = resume.certificates.flatMap((c, i) => (core(c.name).includes(wanted) ? [i] : []));
  if (held.length !== 1) return null;
  const raw = (resume.certificates[held[0]!]![asked.part] ?? '').trim();
  return raw ? { raw, source: `certificates[${held[0]}].${asked.part}` } : null;
}
