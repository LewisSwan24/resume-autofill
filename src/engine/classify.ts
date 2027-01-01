// Classify: score every control against the field-key dictionary, then assign keys globally (assign.ts).
import { sameKind } from './labelKind';
import { toSimplified } from '../dictionary/normalize';
import { askedOfResume } from './askedOfResume';
import { certificateAsked, namesOneCertificate } from './certificateAsked';
import { GRADE_AND_SCALE, isOtherSchooling, isPresentJob, isPriorJob, isPriorSchooling, sectionLevel } from './whichOne';
import { settleDatesByNeighbours } from './neighbourDates';
import { settleKinWhoWorkHere } from './neighbourPeople';
import { settleRightsAndSponsorship } from './rightsAndSponsorship';
import { settlePlacesByNeighbours } from './neighbourPlaces';
import { datePartOf, type DatePart } from './datePart';
import { relativeAsked, whoseSection } from './relativeAsked';
import { APPLICANTS_OWN, FOR_A_CHILD, anotherParty, fitsAnotherParty, isEmployerPart } from './otherParty';
import {
  FIELD_SYNONYMS,
  askedFor,
  asksBothNames,
  plainLabelOf,
  isExactOnlySynonym,
  isExcluded,
  countryAskedAbout,
  isNeverFill,
  namesSpareAddressLine,
  isOtherPersonHeading,
  isResumeParser,
  matchSection,
  normalizeLabel,
  createNeighbours,
  normalizedSimilarity,
} from '../dictionary';
import { ABOUT_SOMEONE_ELSE } from '../dictionary/sections';
import { FIELD_KEYS, getFieldKeyDef, type FieldKeyDef } from '../schema/fieldKeys';
import { assign, scopeKey } from './assign';
import { canBeTheirOwn } from './ownPrefix';
import type { Classification, Control, FieldContext, FieldKey, SectionKey } from './types';

export const FILL_THRESHOLD = 0.75;
export const REVIEW_THRESHOLD = 0.5;

// ---- tuning constants -----------------------------------------------------------------------------------

/** Added to the score of a key that legitimately appears in the control's section. */
const IN_SECTION_BONUS = 0.05;
/** Extra bonus when the section is the key's own (first listed) section: family.name beats emergencyContact.name in 家庭成员. */
const PRIMARY_SECTION_BONUS = 0.03;
/** The bonus only lifts evidence that is already a plausible match. */
const BONUS_MIN_RAW = 0.4;
/** basics.* / contact.* keys may appear in any section. */
const GLOBAL_MODULE_FACTOR = 0.9;
/** Any other key outside its sections (kept as a weaker candidate so "About you" can still reach selfIntroduction). */
const OUT_OF_SECTION_FACTOR = 0.85;
/** Penalty when the control kind cannot hold the key's value type. */
const TYPE_MISMATCH_FACTOR = 0.5;
/** A name/id attribute equal to a multi-word synonym ("linkedin_url") is deliberate: weigh it more than a fuzzy guess. */
const NAME_ID_DISTINCT_WEIGHT = 0.8;
/** Candidates this close to the best are ambiguous: none may exceed AMBIGUOUS_CAP (→ needs review). */
const AMBIGUITY_MARGIN = 0.02;
export const AMBIGUOUS_CAP = 0.7;
const ONE_PAY: ReadonlySet<string> = new Set(['jobIntention.salaryMin', 'jobIntention.salaryRange']);
/** This many bare labels (name, email, phone...) under no heading read as one person's details. */
const MIN_BARE_LABELS_FOR_ONE_PERSON = 3;
/** Similarities below this are ignored. */
const MIN_SIMILARITY = 0.45;
const MIN_CANDIDATE = 0.3;
/** The whole of a question, word for word. */
const WORD_FOR_WORD = 0.98;
/** "Willing to relocate?", 是否接受加班: enough words to mean one thing under any heading. */
const saysItAll = (text: string): boolean => (/\p{Script=Han}/u.test(text) ? (text.match(/\p{Script=Han}/gu) ?? []).length >= 6 : text.trim().split(/\s+/).length >= 3);
const ASKED_ANYWHERE: ReadonlySet<string> = new Set(['questions', 'diversity', 'jobIntention']);
/** Inferred sections (no usable heading) are reported with a discount. */
const INFERRED_SECTION_FACTOR = 0.8;

const round3 = (n: number) => Math.round(n * 1000) / 1000;

// ---- synonym index --------------------------------------------------------------------------------------

interface Synonym {
  norm: string;
  exactOnly: boolean;
}
interface KeyEntry {
  def: FieldKeyDef;
  synonyms: Synonym[];
}

let keyEntries: KeyEntry[] | null = null;

function entries(): KeyEntry[] {
  if (!keyEntries) {
    keyEntries = FIELD_KEYS.map((def) => {
      const syn = FIELD_SYNONYMS[def.key];
      const all = syn ? [...syn.zh, ...syn.en] : [];
      const seen = new Set<string>();
      const synonyms: Synonym[] = [];
      for (const s of all) {
        const norm = normalizeLabel(s);
        if (!norm || seen.has(norm)) continue;
        seen.add(norm);
        synonyms.push({ norm, exactOnly: isExactOnlySynonym(s) });
      }
      return { def, synonyms };
    });
  }
  return keyEntries;
}

interface SimHit {
  key: FieldKey;
  sim: number;
  /** Exact equality with a multi-word synonym. */
  distinct: boolean;
}

/** A question that asks for X counts as the label X, a little below X said plainly. */
const ASKED_FACTOR = 0.95;
/**
 * "Your phone number" is the applicant's. Outside a section about someone else, a family member's or a referee's key
 * drops this far behind, so it no longer ties with the applicant's own.
 */
const YOURS_FACTOR = 0.9;

/** 有无 and "or not" ask; 无犯罪记录 and "I do not require" state the opposite. */
const ONLY_ASKS = /有无|有没有|[是能可会]否|是不是|能不能|会不会|可不可以|未来|不同|不限|\bor not\b/gi;
const SAYS_NO = /[无没未不]|(?<![a-z])(?:no|not|never|without|unable|none)(?![a-z])|n['’]t(?![a-z])/i;
const saysNo = (text: string): boolean => SAYS_NO.test(text.replace(ONLY_ASKS, ' '));
/** A yes to 无犯罪记录 is a no to 是否有犯罪记录: a statement that turns the question round is shown, not answered. */
const TURNED_ROUND_CAP = 0.6;

/** 父母最高学历, "Highest qualification of your parents": theirs, and nothing of the applicant's answers it. */
const OF_A_RELATIVE = /父母|父亲|母亲|双亲|家长|监护人|配偶|爱人|子女|兄弟|姐妹|\b(?:parents?|guardians?|carers?|mother|father|spouse|husband|wife|siblings?|brothers?|sisters?|child(?:ren)?|dependants?|dependents?|household earner)\b/i;

let neighbourIndex: ((text: string) => ReadonlySet<string>) | null = null;
const neighbours = () => (neighbourIndex ??= createNeighbours(entries().flatMap(({ synonyms }) => synonyms.map((s) => s.norm)), MIN_SIMILARITY));

const simCache = new Map<string, SimHit[]>();
const MAX_SIM_CACHE = 4000;

/** Best similarity of one evidence text to every key (exclusion words and exact-only synonyms honoured). */
function similarityHits(text: string): SimHit[] {
  const norm = normalizeLabel(text);
  if (!norm) return [];
  if (GRADE_AND_SCALE.test(text)) return similarityHits('GPA');
  if (asksBothNames(text)) return similarityHits('Full name');
  // "Phone (H)", "Tel. (W)".
  const line = /^\s{0,9}(?:tele)?(?:phone|tel)\b\.?(?: no\.?| number)?\s{0,9}[(（-]\s{0,9}(h|home|w|work|bus|business|m|mob|mobile|cell)\.?\s{0,9}[)）]?\s{0,9}[*:]?\s{0,9}$/i.exec(text)?.[1]?.[0]?.toLowerCase();
  if (line) return similarityHits(line === 'h' ? 'Home phone' : line === 'w' || line === 'b' ? 'Work phone' : 'Mobile phone');
  const asked = plainLabelOf(text);
  const askedNorm = asked ? normalizeLabel(asked) : '';
  const viaAsk = askedNorm !== '' && askedNorm !== norm;
  const cacheKey = viaAsk ? JSON.stringify([norm, askedNorm]) : norm;
  const cached = simCache.get(cacheKey);
  if (cached) return cached;
  const hits: SimHit[] = [];
  const near = neighbours()(norm);
  const nearAsked = viaAsk ? neighbours()(askedNorm) : near;
  // "Telephone (day)", 毕业时间（年月）: what is in the brackets is no kind of its own.
  const bare = normalizeLabel(text.replace(/[(（][^()（）]*[)）]/g, ' ')) || norm;
  const theirs = OF_A_RELATIVE.test(text);
  const denies = saysNo(text.split(/[?？。;；(（]/)[0]!);
  for (const { def, synonyms } of entries()) {
    let best = 0;
    let distinct = false;
    let closest = '';
    for (const s of synonyms) {
      let sim: number;
      let against = norm;
      if (s.exactOnly) sim = s.norm === norm ? 1 : 0;
      else sim = near.has(s.norm) ? normalizedSimilarity(norm, s.norm, MIN_SIMILARITY) : 0;
      if (viaAsk) {
        const askedSim = ASKED_FACTOR * (s.exactOnly ? (s.norm === askedNorm ? 1 : 0) : nearAsked.has(s.norm) ? normalizedSimilarity(askedNorm, s.norm, MIN_SIMILARITY) : 0);
        if (askedSim > sim) {
          sim = askedSim;
          against = askedNorm;
        }
      }
      // Only like a label that is known: it has to ask for the same kind of thing.
      if (sim > best && sim >= MIN_SIMILARITY && against !== s.norm && !sameKind(against, s.norm) && !(against === norm && sameKind(bare, s.norm))) continue;
      if (sim > best) {
        best = sim;
        distinct = sim === 1 && s.norm.includes(' ');
        closest = s.norm;
      }
    }
    if (def.type === 'bool' && best > TURNED_ROUND_CAP && denies !== saysNo(closest)) {
      best = TURNED_ROUND_CAP;
      distinct = false;
    }
    if (best < MIN_SIMILARITY) continue;
    if (isExcluded(def.key, text)) continue;
    if (theirs && !OF_A_RELATIVE.test(closest) && !(def.sections.length > 0 && def.sections.every((s) => ABOUT_SOMEONE_ELSE.has(s)))) continue;
    hits.push({ key: def.key, sim: best, distinct });
  }
  if (simCache.size >= MAX_SIM_CACHE) simCache.clear();
  simCache.set(cacheKey, hits);
  return hits;
}

// ---- type compatibility ---------------------------------------------------------------------------------

function isSingleCheckbox(c: Control): boolean {
  return c.kind === 'checkbox' && !c.options;
}

/** 1 when a control of this kind can hold the key's value, else TYPE_MISMATCH_FACTOR. `part`: the piece of a date it takes. */
export function typeFactor(def: FieldKeyDef, control: Control, part: DatePart | null = null): number {
  const t = def.type;
  const kind = control.kind;
  // No words ever go into a box for a file: "Employment reference" there is a paper, not who wrote it.
  if (kind === 'file') return t === 'file' ? 1 : 0;
  if (t === 'file') return TYPE_MISMATCH_FACTOR;
  if (isSingleCheckbox(control)) return t === 'bool' ? 1 : TYPE_MISMATCH_FACTOR;
  if (kind === 'date') return t === 'date' || t === 'period' ? 1 : TYPE_MISMATCH_FACTOR;
  const text = kind === 'text' || kind === 'textarea' || kind === 'richtext';
  switch (t) {
    case 'bool':
      return text || kind === 'cascader' ? TYPE_MISMATCH_FACTOR : 1;
    case 'longtext':
      // The whole resume as text goes into no single line.
      if (def.key === 'misc.resumeText' && kind === 'text') return TYPE_MISMATCH_FACTOR;
      return kind === 'textarea' || kind === 'richtext' || kind === 'text' ? 1 : TYPE_MISMATCH_FACTOR;
    case 'date':
      return kind === 'text' || part ? 1 : TYPE_MISMATCH_FACTOR;
    case 'period':
      return text ? 1 : TYPE_MISMATCH_FACTOR;
    default:
      return 1;
  }
}

// ---- scoring --------------------------------------------------------------------------------------------

export interface ScoredCandidate {
  fieldKey: FieldKey;
  confidence: number;
  /** Weight of the strongest evidence behind this candidate (assignment tie-break). */
  weight: number;
  /** Confidence before the cap at 1: keeps strong candidates ordered (bonuses can lift several above 1). */
  score: number;
  /** A key of another part of the form than the one the control is in (a school's city under 基本信息). */
  elsewhere?: true;
}

export interface FieldScores {
  /** Captcha / password / consent control: never fill. */
  neverFill: boolean;
  /** Sorted by confidence desc. */
  candidates: ScoredCandidate[];
}

/** A question that names its country and only that: clear enough to fill, on a list with the answers on it. */
const ASKED_COUNTRY_CONFIDENCE = 0.85;
const RELATIVE_CONFIDENCE = 0.95;
/** Where a question about a place is about where the applicant is, not a job, a school or a project. */
const ABOUT_THE_APPLICANT = new Set<SectionKey>(['basics', 'contact', 'jobIntention', 'workRights', 'diversity', 'selfIntro', 'other']);

const ASKED_WITH_THE_NAME = new Set<FieldKey>(['education.degree', 'education.endDate', 'education.school', 'education.major']);

const WHOSE_IS_UNSAID = /^联系人(?:信息)?$/;
const BARE_COUNTRY = /^(?:所在)?国家(?:\s*[/／和或]?\s*地区)?\s*[*：:]?$|^country(?:\s*(?:\/|or)\s*region)?\s*[*:]?$/i;
const BARE_PLACE = /^所在地点?$/;

/** A key of a part of the form other than `section`, that no word in a label could bring here. */
function belongsElsewhere(def: FieldKeyDef, section: SectionKey | null): boolean {
  if (!section || def.sections.length === 0 || def.sections.includes(section)) return false;
  if ((section === 'basics' || section === 'jobIntention') && ASKED_WITH_THE_NAME.has(def.key)) return false;
  const module = def.key.split('.')[0];
  return module !== 'basics' && module !== 'contact';
}

/**
 * Modules whose words are shared with fields asked anywhere (作品附件 is the portfolio file on its own): their keys
 * count only inside their own section, and anywhere else, a page with no heading included, stand back.
 */
const SECTION_BOUND_MODULES: ReadonlySet<string> = new Set(['works', 'papers', 'training']);
/** Keys of other modules with words that mean the applicant, or the job sought, anywhere outside their own section. */
const SECTION_BOUND_KEYS: ReadonlySet<string> = new Set([
  'work.kind', 'work.companyIndustry', 'work.companySize', 'work.salary', 'work.reportsTo', 'work.teamSize', 'work.referenceName', 'work.referencePhone', 'work.mayContact',
  'projects.company', 'projects.teamSize', 'projects.tools', 'certificates.expiryDate', 'skills.years',
  'family.birthDate', 'family.age', 'family.education', 'family.address',
]);
/** 时间, "Date": of what, only a heading says. */
const BARE_DATE = /^(?:时间|日期|年份|年月|date|year|year\(s\)|when)$/i;
/** 是否最高学历, 有无职称: a yes or no, which the name of a degree does not answer. */
const ASKS_WHETHER = /^(?:\s*\d{1,2}\s*[.、)])?\s*(?:请问)?(?:您|你)?(?:目前|现在|当前|本人)?(?:是否|有无|是不是|有没有)/;
/** "Legal work experience", 临床工作经历: jobs of one trade, and the resume does not say which of its jobs are. */
const ONE_TRADE = /^\W*(?:(?:step|part|section)\s*\d+\W*)?(?:legal|law|clinical|nursing|medical|teaching|military|hospitality|retail|research|academic|accounting|engineering|international|overseas|supervised)\s+(?:(?:work|employment|professional|job)\s+)?(?:experience|employment|history|placements?)|(?:法律|临床|护理|教学|军队|部队|海外|境外|国外|科研|基层|审计|金融|银行|教师)(?:相关)?(?:工作|从业|实习|实践|任职)?(?:经历|经验)/i;
const isSectionBound = (key: string): boolean => SECTION_BOUND_MODULES.has(key.split('.')[0]!) || SECTION_BOUND_KEYS.has(key);

/** Parts of a form with one entry per job, where a referee (证明人) and how to reach them may be asked. */
/** Parts of a form that have places of their own: State under Secondary education, Address of a referee. */
const ELSEWHERE: ReadonlySet<SectionKey> = new Set<SectionKey>(['education', 'referees', 'certificates', 'awards', 'projects', 'training']);
/** 保育员证书编号, 社工证号: a paper with a name of its own. 资格证书编号 has none. */
const NAMED_PAPER = /^\s*(?!(?:职业|执业|专业|技能|相关|所持|所获|获得|该|本|资格|职业资格|专业技术|其他|其它|持有)+(?:资格)?证)\p{Script=Han}{2,10}?证书?(?:的)?(?:编号|号码|号|取得时间|取得日期|发证日期|发证机关|有效期)/u;
const ANOTHER_ONE = /^\W*(?:队员|组员|队友|团队成员|小组成员|同行人|同行人员|搭档|共同申请人|(?:other )?team ?(?:mate|member)s?|(?:group|crew) members?|co-?applicant|(?:second|joint|other) applicant|travel(?:l?ing)? companions?)(?:信息|资料|details|information)?[\s#]*(?:\d{1,2}|[一二三四五六]|one|two|three)?\W*$/i;
const SOMEONE_ELSES = /\breferences?\b|\breferees?\b|\blicen[cs]e?s?\b|\blicensure\b|\bcredentials?\b|\bcertifications?\b|\bregistrations?\b|\baccreditations?\b|\bemployers?\b|\bschools?\b|推荐人|证明人|证书|执照/i;
const ABOUT_THE_VACANCY = /^\s*(?:(?:job |work |placement )?(?:assignment|offer)(?: details| information)?|(?:录用|入职|定岗|派遣|实习安排|岗位安排)(?:信息|情况|安排)?|proposed (?:study|studies|research|project|course|programme|program|degree)|(?:course|programme|program)(?: details| information| choice| applied for)?|(?:the )?(?:vacancy|vacancies|role|post)(?: details| information)?|(?:job|position|post) (?:details|information|applied for)|(?:岗位|职位|招聘|报考)信息|(?:申请|留学|报读|升学)(?:意向|志愿|计划|目标|专业|院校|学校|项目)(?:信息)?|报考(?:志愿|意向|单位|专业))\s*$/i;
const FORMER_JOB = /employ|work (?:history|experience)|工作(?:经历|经验|履历)|任职/i;
const SOMEONE_ELSES_NAMED = /refer|supervisor|manager|contact|推荐|证明|主管|联系人/i;
const AMONG_PAPERS = /论文|著作|专利|科研(?:成果|情况)|学术成果|获奖|publications?|patents?/i;
const ONLY_FURTHER = /^\s*(?:其他|主要|重要)?社会关系\s*$/;
const SAYS_HOME = /\b(?:home|residential|current|permanent|mailing|postal|my|your)\b|家庭|现住|现居|居住|通讯|通信|邮寄|本人/i;
const REFEREE_ENTRY_SECTIONS: ReadonlySet<SectionKey> = new Set<SectionKey>(['work', 'internship']);
/** Phones that are never a referee's. */
const NOT_A_REFEREES_PHONE: ReadonlySet<string> = new Set(['contact.phone', 'family.phone', 'emergencyContact.phone']);

function sectionAdjust(def: FieldKeyDef, raw: number, section: SectionKey | null): number {
  if (!section) return isSectionBound(def.key) ? raw * OUT_OF_SECTION_FACTOR : raw;
  if (def.sections.includes(section)) {
    if (raw < BONUS_MIN_RAW) return raw;
    return raw + IN_SECTION_BONUS + (def.sections[0] === section ? PRIMARY_SECTION_BONUS : 0);
  }
  const module = def.key.split('.')[0];
  // "联系方式" under a referee is how to reach the referee, whatever else it could mean.
  // No word in the label can make it about the applicant there: at most, the applicant gets to look at it.
  if (ABOUT_SOMEONE_ELSE.has(section)) return Math.min(raw * OUT_OF_SECTION_FACTOR, AMBIGUOUS_CAP);
  // The applicant's own phone, a family member's or an emergency contact's never sits in an entry about a job:
  // 联系方式 on a Moka internship card is the referee's, next to 证明人. At most, the applicant gets to look at it.
  // An email or a phone after a school entry with no heading of its own is still the applicant's.
  if (NOT_A_REFEREES_PHONE.has(def.key) && REFEREE_ENTRY_SECTIONS.has(section)) return Math.min(raw * GLOBAL_MODULE_FACTOR, AMBIGUOUS_CAP);
  // "Address" among the boxes about an employer is the employer's.
  if (def.key.startsWith('contact.address') && REFEREE_ENTRY_SECTIONS.has(section)) return Math.min(raw * GLOBAL_MODULE_FACTOR, AMBIGUOUS_CAP);
  // 最高学历 and 毕业院校 sit with the name on many Chinese forms, about the latest schooling.
  if (section === 'basics' && ASKED_WITH_THE_NAME.has(def.key)) return raw;
  // Gender is asked with the voluntary questions as often as with the name.
  if (section === 'diversity' && def.key === 'basics.gender') return raw;
  // 投递信息 and 应聘信息 often head a whole short form, name and school included.
  if (section === 'jobIntention' && (module === 'basics' || module === 'contact' || ASKED_WITH_THE_NAME.has(def.key))) return raw;
  return raw * (module === 'basics' || module === 'contact' ? GLOBAL_MODULE_FACTOR : OUT_OF_SECTION_FACTOR);
}

/** A heading that is one other person, and nothing else. */
const OTHER_PERSON_TITLE = /^(?:担保人|保证人|介绍人|内推人|内部推荐人|引荐人|推荐老师|导师|指导老师|指导教师|辅导员|班主任|直属上级|直接上级|上级|部门负责人|室友|同行人|经办人|代理人|受益人|(?:猎头|职业|求职|招聘|课程|留学|签约)?顾问|经纪人|猎头|推荐人事|对接人|(?:recruitment |placement |course )?(?:consultant|coordinator)|recruiter|referrer|referred by|employee referral|supervisor|manager|line manager|current manager|guarantor|academic advisor|advisor|mentor|teacher|principal|representative|agent|beneficiary)(?:的)?(?:信息|情况|资料|基本信息|(?:'s)? ?(?:details|information|info|contact details))?$/i;

/** 顾问电话, 店长姓名, 房东手机: someone the applicant deals with, never the applicant. */
const OF_SOMEONE_DEALT_WITH = /^[\s*＊]*(?:您的?|你的?|所属|直属|直接|对应|负责|原|现|前|所在)?(?:部门|门店|公司|单位|学校|车间|班组|项目|招聘|人力|职业|猎头|求职|课程|留学|销售|高级)?(?:顾问|教练|店长|客户|甲方|医生|大夫|房东|中介|人事|hr|经理|主管|领导|老板|上级|同事|室友|舍友|班长|班主任|辅导员|导师|带教|师傅|经纪人|经办人|对接人|负责人|联系老师|指导老师|任课老师|内推人|代理人|代办人|队长|组长|园长|校长|院长|主任|秘书|律师|患者|病人|业主|租客|车主|投保人|受益人|收件人|户主|法人|法定代表人|股东|评委|店主|老师|考官|面试官|证人|见证人)(?:老师|人员|同事)?的?(?:的)?(?:中文|联系)?(?:姓名|名字|名称|姓氏|全名|电话|手机|座机|号码|方式|邮箱|邮件|微信|qq|地址|住址|身份证|证件|性别|年龄|生日|出生)/i;

const OF_SOMEONE_DEALT_WITH_EN = /^\W*(?:your |the )?(?:hr|human resources|payroll|accounts?|landlord|agent|agency|doctor|gp|physician|dentist|lawyer|solicitor|accountant|bank|store|branch|site|line |reporting |hiring |project |school |course |placement |programme? )*(?:hr|human resources|payroll|landlord|agent|agency|doctor|gp|physician|dentist|lawyer|solicitor|accountant|manager|supervisor|coordinator|adviser|advisor|consultant|recruiter|interviewer|teacher|tutor|principal|coach|trainer|colleague|co-?worker|client|customer|housemate|roommate|neighbou?r|witness|interpreter|sponsor)(?:'?s)?(?: contact)? (?:full |first |last |phone|mobile|telephone|e-?mail|contact|name|number|address|title)/i;

/** Words in a label that say it is about a relative, a referee or a person to call. */
const NAMES_SOMEONE_ELSE = /紧急|应急|家人|relative|relation to|member name|推荐人|证明人|介绍人|家属|家庭|家长|监护|亲属|成员|父|母|配偶|爱人|子女|关系|emergency|refer(?:ee|ence)|next of kin|family|parent|guardian|father|mother|spouse|partner|sibling|relationship/i;

/** Candidates for one control within `section` (null = unknown section: no bonus / penalty). */
const RANGE_CONFIDENCE = 0.9;

/**
 * A range picker holds a span and nothing else, so its part of the file says which one, whatever its label calls it.
 * With no part of the file to go by, only a label about a span or one of its ends can say.
 */
function rangeCandidates(candidates: ScoredCandidate[], section: SectionKey | null): ScoredCandidate[] {
  const own = section ? FIELD_KEYS.find((d) => d.type === 'period' && d.sections.includes(section)) : undefined;
  if (own) return [{ fieldKey: own.key, confidence: RANGE_CONFIDENCE, weight: 1, score: RANGE_CONFIDENCE }];
  if (section) return [];
  const spans = new Map<FieldKey, ScoredCandidate>();
  for (const c of candidates) {
    const key = c.fieldKey.replace(/\.(?:startDate|endDate)$/, '.period');
    if (getFieldKeyDef(key)?.type === 'period' && !spans.has(key)) spans.set(key, { ...c, fieldKey: key, confidence: Math.min(c.confidence, AMBIGUOUS_CAP) });
  }
  return [...spans.values()];
}

/**
 * "Supervisor and Phone", 专业及毕业年份, 紧急联系人/关系: two different things in one box. Either alone is half an answer, so
 * neither is taken. A stroke can also mean "or" (学校/单位), and counts only before 关系.
 */
function halfAsked(label: string): ReadonlySet<FieldKey> | null {
  if (label.length > 80) return null;
  const m = /^\s*([^/／]{1,30}?)\s*(?:及|和|与|以及|、|\s(?:and|&)\s)\s*([^/／]{1,30}?)\s*[*＊:：]?\s*$/i.exec(label) ?? /^\s*(.{1,30}?)\s*[/／]\s*((?:与本人)?关系|relationship|(?:联系)?电话|phone)\s*[*＊:：]?\s*$/i.exec(label);
  if (!m) return null;
  const exact = (t: string): FieldKey[] => similarityHits(t).filter((h) => h.sim >= WORD_FOR_WORD).map((h) => h.key);
  const [a, b] = [exact(m[1]!), exact(m[2]!)];
  // "Visa type and expiry": of what, stands before it.
  if (a.length > 0 && !a.some((k) => b.includes(k)) && /^(?:expiry|expiration|(?:expiry )?date|year|number|no|when|(?:取得|评定|聘任|有效)?(?:时间|日期)|编号|级别|等级)\.?$/i.test(m[2]!)) return new Set(similarityHits(label).map((h) => h.key));
  if (a.length === 0 || b.length === 0 || a.some((k) => b.includes(k))) return null;
  return new Set([...a, ...b]);
}

export function scoreField(ctx: FieldContext, section: SectionKey | null): FieldScores {
  if (ctx.evidence.some((e) => e.source === 'fine-print' || isNeverFill(e.text))) return { neverFill: true, candidates: [] };
  const el = ctx.control.el;
  if (namesSpareAddressLine(el.getAttribute('name')) || namesSpareAddressLine(el.id)) return { neverFill: true, candidates: [] };
  if (ctx.control.kind === 'file' && ctx.evidence.some((e) => isResumeParser(e.text))) return { neverFill: true, candidates: [] };
  // Worded differently every time, and the name of the country is the point. The plan works out the answer.
  if ((ctx.control.kind === 'select' || ctx.control.kind === 'radio') && (!section || ABOUT_THE_APPLICANT.has(section)) && countryAskedAbout(ctx.evidence[0]?.text ?? '')) {
    return { neverFill: false, candidates: [{ fieldKey: 'contact.inNamedCountry', confidence: ASKED_COUNTRY_CONFIDENCE, weight: 1, score: ASKED_COUNTRY_CONFIDENCE }] };
  }

  // Questions with a name in them: a tool, a language, a degree. Worked out from the resume in the plan.
  if (!ctx.group) {
    const asked = askedOfResume(ctx.evidence[0]?.text ?? '');
    const fits = asked && (asked.key === 'jobIntention.dayTime' ? ctx.control.kind === 'text' || ctx.control.kind === 'textarea' || ctx.control.kind === 'select' : asked.key === 'skills.askedYears' ? ctx.control.kind !== 'checkbox' && ctx.control.kind !== 'file' : ctx.control.kind === 'select' || ctx.control.kind === 'radio');
    if (asked && fits) return { neverFill: false, candidates: [{ fieldKey: asked.key, confidence: ASKED_COUNTRY_CONFIDENCE, weight: 1, score: ASKED_COUNTRY_CONFIDENCE }] };
  }

  // "Present employer: Name" is the company's.
  if (isEmployerPart(ctx.sectionTitle) && /^[\s*＊]*(?:name|full name|legal name|(?:business |trading )name|名称|全称|姓名)[\s*＊:：]*$/i.test(ctx.evidence[0]?.text ?? '')) {
    return { neverFill: false, candidates: [{ fieldKey: 'work.company', confidence: ASKED_COUNTRY_CONFIDENCE, weight: 1, score: ASKED_COUNTRY_CONFIDENCE }] };
  }

  // 教师资格证编号: the certificate is named, and which part of it is wanted.
  if (!ctx.group && (ctx.control.kind === 'text' || ctx.control.kind === 'textarea') && certificateAsked(ctx.evidence[0]?.text ?? '')) {
    return { neverFill: false, candidates: [{ fieldKey: 'certificates.named', confidence: ASKED_COUNTRY_CONFIDENCE, weight: 1, score: ASKED_COUNTRY_CONFIDENCE }] };
  }

  // 父亲姓名 is that relative's, on any part of the form and beside 母亲姓名.
  const relative = relativeAsked(ctx.evidence[0]?.text ?? '', ctx.sectionTitle);
  if (relative && ctx.control.kind !== 'file' && typeFactor(getFieldKeyDef(relative.key)!, ctx.control, datePartOf(ctx.control, ctx.evidence[0]?.text ?? '')) === 1) {
    return { neverFill: false, candidates: [{ fieldKey: relative.key, confidence: RELATIVE_CONFIDENCE, weight: 1, score: RELATIVE_CONFIDENCE }] };
  }

  // A legend / nearby heading that merely repeats the section title says nothing about the field itself
  // (unless it is all we have).
  const title = ctx.sectionTitle ? normalizeLabel(ctx.sectionTitle) : null;
  // A "title" that is a question ("Are you over 18 years?", "What's your email?") is the field's own question,
  // which a section never is.
  const titleAsks = ctx.sectionTitle !== undefined && ctx.sectionTitle !== null && (/[?？]\s*$/.test(ctx.sectionTitle) || askedFor(ctx.sectionTitle) !== null);
  const repeatsTitle = (e: FieldContext['evidence'][number]) =>
    title !== null && !titleAsks && (e.source === 'legend' || e.source === 'nearby-text') && normalizeLabel(e.text) === title;
  const usable = ctx.evidence.filter((e) => !repeatsTitle(e));
  const evidence = usable.length > 0 ? usable : ctx.evidence;

  // Asked of the applicant ("What's your email?", "请填写你的邮箱"), outside a section about someone else.
  const askedOfYou = (!section || !ABOUT_SOMEONE_ELSE.has(section)) && evidence.some((e) => askedFor(e.text) !== null);
  const whose = askedOfYou || whoseSection(ctx.sectionTitle) || (section && ABOUT_SOMEONE_ELSE.has(section) && !(section === 'emergencyContact' && !/紧急|应急|emergency|next of kin/i.test(ctx.sectionTitle ?? ''))) ? null : anotherParty(ctx.sectionTitle);
  const part = datePartOf(ctx.control, ctx.evidence[0]?.text ?? '');
  const parts = new Map<FieldKey, { miss: number; weight: number }>();
  const whole = new Set<FieldKey>();
  for (const e of evidence) {
    for (const hit of similarityHits(e.text)) {
      const def = getFieldKeyDef(hit.key);
      if (!def) continue;
      const weight = e.source === 'name-id' && hit.distinct ? NAME_ID_DISTINCT_WEIGHT : e.weight;
      const s = hit.sim * weight * typeFactor(def, ctx.control, part);
      const acc = parts.get(hit.key) ?? { miss: 1, weight: 0 };
      if (hit.sim >= WORD_FOR_WORD && s > 0 && typeFactor(def, ctx.control, part) === 1 && saysItAll(e.text)) whole.add(hit.key);
      acc.miss *= 1 - s; // noisy-OR
      acc.weight = Math.max(acc.weight, weight);
      parts.set(hit.key, acc);
    }
  }

  const halves = ctx.control.kind === 'text' || ctx.control.kind === 'textarea' ? halfAsked(ctx.evidence[0]?.text ?? '') : null;
  const candidates: ScoredCandidate[] = [];
  for (const [fieldKey, { miss, weight }] of parts) {
    const def = getFieldKeyDef(fieldKey)!;
    if (halves?.has(fieldKey) && !whole.has(fieldKey)) continue;
    // Under a project or an award the bare word is where that was, and the resume has no such place.
    if (fieldKey === 'basics.currentLocation' && section && !def.sections.includes(section) && evidence.some((e) => BARE_PLACE.test(normalizeLabel(e.text)))) continue;
    // 是否最高学历 with a line to type on: yes or no, and not which degree.
    if (def.type !== 'bool' && ctx.control.kind === 'text' && ASKS_WHETHER.test(ctx.evidence[0]?.text ?? '')) continue;
    // 工作性质 on the card of a past job is what that job was, not what is looked for now.
    if (fieldKey === 'jobIntention.employmentType' && (section === 'work' || section === 'internship')) continue;
    // 年级专业, 院系专业: two facts, and the major alone answers half.
    if (fieldKey === 'education.major' && /^\s*(?:(?:年级|班级|届别|院系|学院)[\s/、及和]*专业|专业[\s/、及和]*(?:年级|班级))\s*[*＊:：]?\s*$/.test(toSimplified(ctx.evidence[0]?.text ?? ''))) continue;
    // "Most recent support role" asks for one of a kind, which the last job may not be.
    if (fieldKey === 'work.position' && /\b(?:most recent|latest|last|current) (?!(?:job|work|paid|main|full|part|permanent|relevant|or|and|employment|professional|previous|position|held)\b)[a-z-]+ (?:role|position|job)\b/i.test(ctx.evidence[0]?.text ?? '')) continue;
    // "Highest childcare qualification" is no degree in something else.
    if (fieldKey === 'education.degree' && /\bhighest (?!(?:level|education(?:al)?|academic|formal|tertiary|university|school|completed|relevant|post-?secondary|degree)\b)[a-z-]+ (?:qualification|certificate)\b/i.test(ctx.evidence[0]?.text ?? '')) continue;
    if (fieldKey === 'certificates.name' && namesOneCertificate(ctx.evidence[0]?.text ?? '')) continue;
    // 学校名称 under 教学经历 is where someone taught.
    // The business of a contractor is their own, and no employer.
    if (fieldKey === 'work.company' && section !== 'work' && /^\s*(?:registered )?(?:business|trading) name\b/i.test(ctx.evidence[0]?.text ?? '')) continue;
    if (/^(?:basics|contact)\./.test(fieldKey) && (OF_SOMEONE_DEALT_WITH.test(ctx.evidence[0]?.text ?? '') || OF_SOMEONE_DEALT_WITH_EN.test(ctx.evidence[0]?.text ?? ''))) continue;
    // "Emergency contact (not a parent)", 父母除外: which of them the resume's one is, it may not say.
    if (fieldKey.startsWith('emergencyContact.') && /父母除外|除父母|非父母|非直系|不(?:与[^，,]{0,6})?同住|(?:not|other than|excluding|besides) (?:a |your |the )?(?:parents?|spouse|relatives?|family|living)/i.test((ctx.evidence[0]?.text ?? '') + ' ' + (ctx.sectionTitle ?? ''))) continue;
    // 实习开始时间 under 求职意向 is when the next one may begin.
    if (section === 'jobIntention' && /^work\.(?:startDate|endDate|period)$/.test(fieldKey)) continue;
    // Grandparents, uncles and aunts are on no list of the nearest family by name.
    if ((fieldKey.startsWith('family.') || (section !== 'emergencyContact' && fieldKey.startsWith('emergencyContact.'))) && /^[\s*＊]*(?:外?祖[父母]|爷爷|奶奶|外[公婆]|姥[姥爷]|[叔伯舅姑姨]|岳[父母]|公公|婆婆|grand|uncle|aunt|cousin)/i.test(ctx.evidence[0]?.text ?? '')) continue;
    // "Location" under awards or projects is where those were.
    if (fieldKey === 'basics.currentLocation' && section && /^(?:awards|projects|work|education|certificates|activities|referees|works)$/.test(section) && /^\s*(?:location|地点|城市|place)\s*[*:：]?\s*$/i.test(ctx.evidence[0]?.text ?? '')) continue;
    // "Previous families": the name, the dates and the phone there are of people worked for.
    if (/^\W*(?:previous|past|former|current|other) (?:families|clients|households|customers|tenants|landlords)\b|^\W*(?:以往|曾服务|服务过的?)(?:家庭|客户|雇主)/i.test(ctx.sectionTitle ?? '')) continue;
    if (whose && !fitsAnotherParty(whose, fieldKey, ctx.sectionTitle)) continue;
    // 近亲属在行工作情况: where the relative works.
    if (fieldKey.startsWith('work.') && /(?:亲属|家属|亲友|relatives?|family).{0,8}(?:在|工作|任职|employ|work)/i.test(ctx.sectionTitle ?? '')) continue;
    // 应聘城市, 报考地区: where the job is to be, never the home.
    if (fieldKey.startsWith('contact.address') && /^[\s*＊]*(?:应聘|报考|投递|申请|意向|期望|拟)/.test(ctx.evidence[0]?.text ?? '')) continue;
    // "Referee phone" among the boxes of one job is of somebody there, not the first on the list of referees.
    if (section === 'work' && fieldKey.startsWith('referees.')) continue;
    // "Employment in health": of that trade, which the last job may not be of.
    if (fieldKey.startsWith('work.') && /^\W*(?:employment|experience|work|jobs?|roles?|positions?) (?:(?:history|experience) )?in (?!(?:the|this|last|past|your|our|australia|new zealand|china|uk|us|usa|canada|date|reverse|order|chronological|detail)\b)[a-z]/i.test(ctx.sectionTitle ?? '')) continue;
    // "Class or grade", and "Class" alone, is a mark (or a vehicle's class), and no year of leaving.
    if (fieldKey === 'education.classYear' && /grade|mark|result|成绩|^\W*class\W*$/i.test(ctx.evidence[0]?.text ?? '')) continue;
    // "Master's course applied for", 申请就读的专业: not the schooling done.
    if (fieldKey.startsWith('education.') && /\b(?:applied|applying) (?:for|to)\b|\bproposed\b|\bintended\b|\btransfer(?:ring)? to\b|\b(?:destination|receiving|host) (?:school|university|college|institution)\b|^\s*(?:转入|拟转|接收|目标)(?:学校|院校|高校|专业)?/i.test(ctx.sectionTitle ?? '')) continue;
    // 获得证书 away from the languages is any certificate, and not the one in English.
    if (fieldKey === 'languages.certificate' && section !== 'languages' && /^[\s*＊]*(?:已?(?:获得?|取得|持有)的?|所[获持]|相关)证书[\s*＊:：]*$/.test(ctx.evidence[0]?.text ?? '')) continue;
    // "Referee 1 contact" is how to reach them, once their name has been asked.
    if (fieldKey === 'referees.name' && /\bcontact(?: details?| number)?\s*[*:]?\s*$|联系方式/i.test(ctx.evidence[0]?.text ?? '')) continue;
    // "Student teaching": the school, the grade and the subject taught there.
    if (fieldKey.startsWith('education.') && /^\W*(?:student|practice|supervised) teaching\b|^\W*(?:教育|教学)实习/i.test(ctx.sectionTitle ?? '')) continue;
    // "Scaffolding licence class", 焊工证等级: no class of a driver's licence.
    if (/^questions\.(?:licenceClass|driversLicence)$/.test(fieldKey) && /scaffold|truck|heavy|\bbus\b|motor ?(?:cycle|bike)|high[- ]risk|fork ?lift|trade|electric|plumb|gas|security|firearm|weapon|boat|marine|pilot|aircraft|dogging|rigging|crane|builder|contractor|real estate|liquor|gaming|焊|电工|叉车|船|飞行|无人机|起重/i.test(ctx.evidence[0]?.text ?? '')) continue;
    // 规培专业, 进修专业: the training of a doctor, and no degree.
    if (fieldKey.startsWith('education.') && /^[\s*＊]*(?:规培|住培|专培|进修|规范化培训)/.test(ctx.evidence[0]?.text ?? '')) continue;
    // "Present appointment: School": where a teacher works, not where they studied.
    if (fieldKey.startsWith('education.') && /\b(?:present|current|previous|past|teaching) (?:appointments?|posts?)\b/i.test(ctx.sectionTitle ?? '')) continue;
    // 英语成绩 among the marks of the high school is that of the entrance exam, not CET-6.
    if (fieldKey.startsWith('languages.') && /高中|高考|中学/.test(ctx.sectionTitle ?? '')) continue;
    // 编辑经历, 销售经历: jobs of that trade, as with "Employment in health".
    if (fieldKey.startsWith('work.') && /^\s*(?!.*(?:工作|实习|实践|职业|从业|任职|就业|岗位|职场|社会|主要|以往|过往|过去|曾经|历史|项目|全职|兼职|单位|公司|企业|个人|相关|其他|最近|上一|前一))\p{Script=Han}{2,6}(?:经历|经验|履历)\s*$/u.test(ctx.sectionTitle ?? '')) continue;
    // "Research proposal": the faculty and the field of what is to be done.
    if (fieldKey.startsWith('education.') && /\bproposals?\b|研究计划|开题/i.test(ctx.sectionTitle ?? '')) continue;
    // 亲属从业情况: where a relative works.
    if (/^(?:work|education|basics|contact|certificates|languages)\./.test(fieldKey) && /^\s*(?:近|直系|主要)?(?:亲属|家属|亲友|亲戚)|\brelatives?['’]?s? (?:employment|details|information|working)\b/i.test(ctx.sectionTitle ?? '')) continue;
    // 学习工作单位: schools and jobs in one column, which the jobs alone do not answer.
    if (/^(?:work|education)\./.test(fieldKey) && /^[\s*＊]*(?:学习|就读)(?:或|\/|及|和|、|与)?(?:工作|任职)(?:单位|经历|地点)?[\s*＊:：]*$|^[\s*＊]*工作(?:或|\/|及|和|、|与)?学习(?:单位|经历)?[\s*＊:：]*$/.test(ctx.evidence[0]?.text ?? '')) continue;
    // "License: Expiration" is that licence's, and not the visa's.
    if (fieldKey === 'workRights.visaExpiry' && /licen[cs]|registration|certif|insurance|执照|驾照|证书/i.test(ctx.sectionTitle ?? '') && !/visa|签证|work(?:ing)? right|permit|居留|工签/i.test(`${ctx.evidence[0]?.text ?? ''} ${ctx.sectionTitle ?? ''}`)) continue;
    // "Most recent assignment: City": where that was, and not the home.
    if (/^contact\.address(?:City|Province|Country|District|Street|Full)$|^contact\.postcode$|^basics\.currentLocation$/.test(fieldKey) && /\b(?:assignments?|placements?|projects?|events?|venues?|facility|worksite|competitions?|exams?)\b(?!.*\b(?:contact|applicant|your|personal)\b)/i.test(ctx.sectionTitle ?? '')) continue;
    // 拟研究课题, 计划攻读专业: what is planned, not what was done.
    if (/^education\.(?!endDate|period)/.test(fieldKey) && /^[\s*＊]*(?:拟|计划)/.test(ctx.evidence[0]?.text ?? '')) continue;
    // Its address, telephone and email are not the applicant's either.
    if (/^(?:basics|contact)\./.test(fieldKey) && isEmployerPart(ctx.sectionTitle)) continue;
    // "Partner's employment": theirs.
    if (/^(?:basics|contact|work|jobIntention)\./.test(fieldKey) && /^\W*(?:your )?(?:partner|spouse|husband|wife|father|mother|parent|guardian)s?['’]?s? (?:\w+ )?(?:employment|employer|work|job|occupation|income)\b|^\s*(?:配偶|父亲|母亲|父母|家长)的?(?:工作|单位|职业)/i.test(ctx.sectionTitle ?? '')) continue;
    // 幼儿姓名: the child's, on a form a parent fills in.
    if (fieldKey.startsWith('basics.') && FOR_A_CHILD.test(ctx.evidence[0]?.text ?? '')) continue;
    // "Class" alone says nothing of a visa.
    if (fieldKey === 'workRights.visaType' && /^\W*class\W*$/i.test(ctx.evidence[0]?.text ?? '') && section !== 'workRights') continue;
    // "Duration" is a course's only among the schooling.
    if (fieldKey === 'education.studyYears' && section !== 'education' && /^\W*(?:duration|length)\W*$/i.test(ctx.evidence[0]?.text ?? '')) continue;
    // "Most recent production": the show, and no post.
    if (/^work\.(?:position|company|companyAndPosition)$/.test(fieldKey) && /\b(?:production|show|film|series|play|campaign|publication|exhibition|performance)\W*$/i.test(ctx.evidence[0]?.text ?? '')) continue;
    // "Second emergency contact", 备用紧急联系人: the resume knows one, and it is the first.
    if (fieldKey.startsWith('emergencyContact.') && /^\W*(?:second|secondary|2nd|alternat(?:e|ive)|additional|another|other|backup|back-up)\b|^\s*(?:第二|备用|其他|另一)/i.test(ctx.sectionTitle ?? '')) continue;
    // 目标城市, 派驻城市, 社保城市: a city that something else is said about. Only the words for living somewhere make it the home.
    if (/^contact\.address(?:City|Province|District|Country)$/.test(fieldKey) && /^[\s*＊]*\p{Script=Han}+?(?:国家|城市|省份|地区|区域|区县)[\s*＊:：]*$/u.test(ctx.evidence[0]?.text ?? '') && !/^[\s*＊]*(?:城市|省份|地区|区域|区县|省|市|国家)|现|目前|当前|(?<!单位|学校|院校|公司|项目)所在|居|住|常驻|常住|通讯|通信|联系|邮寄|收件|收货|家庭|本人|地址/.test(ctx.evidence[0]?.text ?? '')) continue;
    // 店铺电话, 宠物姓名: not the applicant's.
    if (!canBeTheirOwn(fieldKey, ctx.evidence[0]?.text)) continue;
    // 初中, "Short courses": the resume's degrees are no answer there.
    if (fieldKey.startsWith('education.') && isOtherSchooling(ctx.sectionTitle)) continue;
    // "AHPRA student number", 考生学号: a number given by somebody else than the university.
    if (fieldKey === 'questions.studentNumber' && /\b(?:ahpra|usi|registration|board|council|exam|candidate|ielts|gre|test|membership|union)\b/i.test(`${ctx.evidence[0]?.text ?? ''}`)) continue;
    // "Mob/Country": whose land somebody is of, and no state on a map.
    if (/^(?:contact|basics)\./.test(fieldKey) && /\b(?:mob|iwi|hap[uū]|clan|tribe|tribal|first nation|language group)\b/i.test(ctx.evidence[0]?.text ?? '')) continue;
    // "Subjects" on a teacher's form are the ones taught.
    if (fieldKey === 'education.major' && /^\W*(?:(?:teaching )?subjects?(?: (?:taught|offered|you can teach))?|任教(?:科目|学科)|teaching)\W*$/i.test(ctx.sectionTitle ?? '')) continue;
    // 岗位名称 is the job wanted under 应聘岗位, and a job held under 工作经历.
    if (section === 'jobIntention' ? fieldKey === 'work.position' && /^\s*(?:岗位|职位)(?:名称)?\s*[*＊:：]?\s*$/.test(ctx.evidence[0]?.text ?? '') : fieldKey === 'jobIntention.positions' && /^\s*(?:岗位|职位)名称\s*[*＊:：]?\s*$/.test(ctx.evidence[0]?.text ?? '')) continue;
    // 职业 under 个人信息 is the applicant's, whom no word there calls a relative.
    if (fieldKey.startsWith('family.') && section && section !== 'family' && section !== 'emergencyContact' && !NAMES_SOMEONE_ELSE.test((ctx.evidence[0]?.text ?? '') + (ctx.sectionTitle ?? ''))) continue;
    // An exchange was at another school, in another country, than the degree.
    if (/^education\.(?:country|city|startDate|endDate|period|major|department)$/.test(fieldKey) && /交换|交流|访学|\bexchange\b/i.test(ctx.evidence[0]?.text ?? '')) continue;
    // "Website" in a part about a school or a job is not the applicant's.
    if (fieldKey === 'contact.website' && (section === 'education' || section === 'work') && !/personal|个人|博客|blog/i.test(ctx.evidence[0]?.text ?? '')) continue;
    // 英语成绩 under 学历信息 is the mark of a test in English, not the average.
    if (/^education\.(?:gpa|ranking)$/.test(fieldKey) && /英语|外语|语文|数学|四级|六级|高考|中考|\b(?:english|maths?|language|entrance|sat|act)\b/i.test(ctx.evidence[0]?.text ?? '')) continue;
    // "Rank" of a brigade is no place in a class.
    if (fieldKey === 'education.ranking' && section !== 'education' && /^\s*rank\s*[*:]?\s*$/i.test(ctx.evidence[0]?.text ?? '')) continue;
    // "When did you finish?" under work experience is no graduation.
    if (section === 'work' && /^education\.(?:startDate|endDate|period)$/.test(fieldKey)) continue;
    if (ctx.jobOfAKind && /^(?:work\.|questions\.(?:yearsExperience|internshipMonths)|education\.(?:period|startDate|endDate|city|description))/.test(fieldKey)) continue;
    // "Class" under "Licence" is of vehicles.
    if (fieldKey === 'education.classYear' && /licen[cs]e|driv|vehicle|驾/i.test(ctx.sectionTitle ?? '')) continue;
    // 证明人/电话: who, and how to reach them; the number alone answers half.
    if (/^work\.reference(?:Phone|Name)$/.test(fieldKey) && /证明人\s*[/／及和、与]\s*(?:联系)?(?:电话|方式)/.test(ctx.evidence[0]?.text ?? '')) continue;
    // "School experience" on a teaching course is where someone watched and taught.
    if (fieldKey === 'education.school' && /教学|任教|从教|执教|\bteaching\b|\bschool (?:experience|placements?|observations?)\b/i.test(ctx.sectionTitle ?? '')) continue;
    // 父母所在单位: two people, and one box for either's.
    if (fieldKey.startsWith('family.') && /父母|双亲|\bparents\b/i.test(ctx.evidence[0]?.text ?? '')) continue;
    // Country in a row about a job is where that job was, and the resume has no such place.
    if (fieldKey.startsWith('contact.address') && !SAYS_HOME.test(ctx.evidence[0]?.text ?? '') && (section ? !def.sections.includes(section) && (ctx.group !== null || ELSEWHERE.has(section)) : SOMEONE_ELSES.test(ctx.sectionTitle ?? ''))) continue;
    // "Date" beside a qualification is one day, and "Dates" a stretch.
    if (fieldKey.endsWith('.period') && /^\s*date\s*[*:]?\s*$/i.test(ctx.evidence[0]?.text ?? '')) continue;
    // 现工作单位 asks for the employer alone: the pair only where the label names both.
    if (fieldKey === 'work.companyAndPosition' && !/职|岗位|部门|\b(?:role|position|title|job)\b/i.test(ctx.evidence.map((e) => e.text).join(' '))) continue;
    // 退伍时间 is no date of a prize, and "Telephone" is no kind of phone.
    // 授予单位 of a degree is the university, and no giver of a prize.
    if (/^awards\.(?:date|issuer|level)$/.test(fieldKey) && section !== 'awards' && !/奖|獎|荣誉|awards?|prizes?|hono(?:u)?rs?/i.test(ctx.evidence.map((e) => e.text).join(' ') + (ctx.sectionTitle ?? ''))) continue;
    if (fieldKey === 'contact.phoneType' && !/type|kind|device|类型|類型|种类/i.test(ctx.evidence.map((e) => e.text).join(' '))) continue;
    // "School Name and Location": the town alone is half of it.
    if (/\.city$/.test(fieldKey) && /\bname\b|名称/i.test(ctx.evidence[0]?.text ?? '')) continue;
    // 报考学院 is the one applied to.
    if (fieldKey.startsWith('education.') && /^\s*(?:报考|拟报|拟申请|申请|应聘|目标|意向|期望|计划)/.test(ctx.evidence[0]?.text ?? '')) continue;
    // 专业及毕业年份, 最高学历及学校: two things in one box, and a date or a name is half of it.
    if (/^education\.(?:startDate|endDate|major|school|degree)$/.test(fieldKey) && ctx.control.kind === 'text' && /(?:专业|学校|院校|学历|学位)\s*(?:及|和|与|、|\/)\s*(?:毕业|学校|院校|专业|入学)/.test(ctx.evidence[0]?.text ?? '')) continue;
    // 取得时间 under 计算机等级 is that paper's, and not the first one's on the list.
    if (fieldKey === 'certificates.date' && section !== 'certificates' && ctx.sectionTitle && !/证书|certif|licen[cs]e/i.test((ctx.evidence[0]?.text ?? '') + (ctx.sectionTitle ?? ''))) continue;
    // 姓名及电话 on its own is the applicant's.
    if (fieldKey === 'emergencyContact.nameAndPhone' && !/紧急|应急|联系人|emergency|next of kin/i.test((ctx.evidence[0]?.text ?? '') + (ctx.sectionTitle ?? ''))) continue;
    // 证书 under 英语水平 is a language paper.
    if (fieldKey === 'certificates.name' && (section === 'languages' || /英语|外语|语言|language|english/i.test(ctx.sectionTitle ?? '')) && parts.has('languages.certificate')) continue;
    // "Position title" of the job applied for is no referee's: only what names a referee is about one. A bare Phone or
    // Email stays in question, for it could be anyone's.
    if (fieldKey.startsWith('referees.') && !/^referees\.(?:name|phone|email)$/.test(fieldKey) && section !== 'referees' && !/refer|推荐|证明人|担保/i.test(ctx.evidence.map((e) => e.text).join(' ') + (ctx.sectionTitle ?? ''))) continue;
    // "Children at home", 同住人员: whoever lives with the applicant, even on a form that names nobody else.
    if (/^(?:basics|contact|education)\./.test(fieldKey) && /^\W*(?:your |other |any )?(?:children|dependants?|dependents?|household members?|(?:other )?(?:adults|people|members) (?:in|of|living)|partner|spouse|housemates?)\b|^\s*(?:同住|共同居住|子女|孩子|配偶|家庭成员|未成年子女)/i.test(ctx.sectionTitle ?? '')) continue;
    // 地址 among the details of a team-mate is no link to a project.
    if (/^(?:projects|works)\.link$/.test(fieldKey) && /^[\s*＊]*地址[\s*＊:：]*$/.test(ctx.evidence[0]?.text ?? '') && section !== 'projects' && section !== 'works') continue;
    // 研究兴趣, "Research interests": what somebody studies, not what they do at the weekend.
    if (fieldKey === 'misc.hobbies' && /研究|学术|科研|专业|业务|research|academic|clinical|teaching|professional|career/i.test(ctx.evidence[0]?.text ?? '')) continue;
    // "Applicant organisation": the organisation applies, and its name and website are its own.
    if (/^(?:basics|work|contact|education|projects|works)\./.test(fieldKey) && /^\W*(?:applicant|applying|lead|host|your|about (?:your|the)|the) (?:organi[sz]ation|charity|business|company)(?:'?s)?(?: details| information)?\W*$|^\s*(?:申请|申报|参赛|报名)(?:单位|机构|企业)/i.test(ctx.sectionTitle ?? '')) continue;
    // "Accommodation needed?" is a place to live; help at an interview is asked for in the plural or by name.
    if (fieldKey === 'questions.interviewAdjustments' && /\baccommodation\b/i.test(ctx.evidence[0]?.text ?? '') && !/adjust|reasonable|disab|interview|medical|workplace|religio/i.test(`${ctx.evidence[0]?.text ?? ''} ${ctx.sectionTitle ?? ''}`)) continue;
    // 用人单位, and any 单位 under 应聘岗位: whoever is hiring.
    if (fieldKey === 'work.company' && section !== 'work' && (/^[\s*＊]*(?:用人|招聘|应聘|报考|意向)(?:单位|公司|部门)/.test(ctx.evidence[0]?.text ?? '') || /^[\s*＊]*(?:单位|公司)(?:名称)?[\s*＊:：]*$/.test(ctx.evidence[0]?.text ?? '') && /^\s*(?:应聘|报考|招聘|申报|意向|申请|用人)(?:岗位|职位|单位|公司|部门|信息)/.test(ctx.sectionTitle ?? ''))) continue;
    // "Family name" under "Most recent family": the people somebody worked for.
    if (fieldKey.startsWith('basics.familyName') && /\bfamil(?:y|ies)\b/i.test(ctx.sectionTitle ?? '') && !/family name|surname/i.test(ctx.sectionTitle ?? '')) continue;
    // "School experience: School" on a teaching form: where lessons were watched.
    if (fieldKey.startsWith('education.') && /\b(?:school|classroom|teaching) (?:experience|placements?|practice|observations?)\b/i.test(ctx.sectionTitle ?? '')) continue;
    // 法考成绩, 从业考试成绩: the mark of one exam, and no average of a degree.
    if (fieldKey === 'education.gpa' && /考|[初复面笔测]试/.test(ctx.evidence[0]?.text ?? '') && !/平均|绩点|gpa/i.test(ctx.evidence[0]?.text ?? '')) continue;
    // 执业医师考试成绩: the mark of another test than one in a language.
    if (fieldKey === 'languages.score' && section !== 'languages' && !/英语|外语|语言|[日德法韩俄]语|[四六八46]级|专[四八]|雅思|托福|language|english|\b(?:CET|TEM|IELTS|TOEFL|PTE|TOEIC|overall|band|test)\b/i.test(`${ctx.evidence[0]?.text ?? ''} ${ctx.sectionTitle ?? ''}`)) continue;
    // "Post title" is no Mr or Ms, and "Post reference" names nobody.
    if (fieldKey === 'basics.salutation' && !/^\W*(?:(?:your|preferred|courtesy|personal|name|social)\s)?(?:title|salutation|prefix|honorific)\b|称呼|称谓|稱謂|稱呼|尊称|\bMrs?\b/i.test(ctx.evidence[0]?.text ?? '')) continue;
    // A landlord or a bank is no referee the resume has.
    if (fieldKey.startsWith('referees.') && /\b(?:accommodation|clients?|customers?|landlord|rental|tenancy|credit|bank(?:er)?'?s?)\b/i.test(ctx.sectionTitle ?? '')) continue;
    // "Employer referee name" is the referee's name, not the employer's.
    if (fieldKey === 'referees.name' && /\bemployers?\b/i.test(ctx.evidence[0]?.text ?? '') && !/\bemployer(?:'s)? (?:referee|reference)(?:'s)? (?:full )?name\b/i.test(ctx.evidence[0]?.text ?? '')) continue;
    if (fieldKey === 'referees.company' && /\b(?:employer|company|work|employment)(?:'s)? (?:referee|reference)(?:'s)? (?!company|employer|organi[sz]ation|institution)\w/i.test(ctx.evidence[0]?.text ?? '')) continue;
    if (fieldKey.startsWith('referees.') && /\b(?:job|post|position|vacancy|role|advert(?:isement)?|application|requisition|posting)\.? (?:ref|reference)\b/i.test(ctx.evidence[0]?.text ?? '')) continue;
    // 保育员证书编号: the number of that paper, and not of the first one on the list.
    if (/^certificates\.(?:number|date|issuer|expiryDate)$/.test(fieldKey) && NAMED_PAPER.test(ctx.evidence[0]?.text ?? '')) continue;
    // "Previous service name" is no maiden name.
    if (fieldKey === 'questions.formerName' && /service|employer|company|organi[sz]ation|school|centre|center|business|job|product|单位|公司|学校/i.test(ctx.evidence[0]?.text ?? '')) continue;
    // 考生编号 is no number of a certificate.
    if (fieldKey === 'certificates.number' && section !== 'certificates' && !/证|證|cert|licen[cs]e|regist/i.test((ctx.evidence[0]?.text ?? '') + (ctx.sectionTitle ?? ''))) continue;
    // 项目 under 翻译经历 is a job of translating.
    if (fieldKey.startsWith('projects.') && !section && /经历|经验|experience/i.test(ctx.sectionTitle ?? '') && !/项目|实践|project/i.test(ctx.sectionTitle ?? '')) continue;
    // "Second qualification" is not the first one again.
    if (fieldKey.startsWith('education.') && !ctx.group && /^\s*(?:second|third|2nd|3rd|another|additional|further)\s(?:qualification|degree|institution|university|college|school|course)/i.test(ctx.evidence[0]?.text ?? '')) continue;
    // Referee in a row about a former employer is that employer's.
    if (fieldKey.startsWith('referees.') && ctx.group && FORMER_JOB.test(ctx.sectionTitle ?? '') && !/refer|推荐|证明/i.test(ctx.sectionTitle ?? '')) continue;
    // 队员二, "Team member 2", "Co-applicant": somebody else, all of it.
    if (ANOTHER_ONE.test(ctx.sectionTitle ?? '') && /^(?:basics|contact|education|work|jobIntention|languages)\./.test(fieldKey)) continue;
    // "RSA state", "State issued": where a paper is from.
    if (/^contact\.address(?:Province|City|Country)$/.test(fieldKey) && /\b(?:licen[cs]e|issued?|issuing|registration|registered|certificate|visa|passport)\b|^\s*(?!(?:HOME|CITY|TOWN|ZIP)\b)[A-Z]{3,5}\s+(?:state|country|province)\b/.test(ctx.evidence[0]?.text ?? '')) continue;
    // 主要语言 under 技术栈 is one for programs.
    if (fieldKey.startsWith('languages.') && /技术|编程|开发|软件|\btech(?:nical|nology)?\b|programming|software|coding/i.test(ctx.sectionTitle ?? '')) continue;
    // "Subject taught" by a referee.
    if (fieldKey.startsWith('education.') && /\btaught\b|\bteach(?:es|ing)?\b|任教|所教|授课|执教/i.test(ctx.evidence[0]?.text ?? '')) continue;
    // 行业 beside 公司全称 is the employer's, and not the one wished for.
    if (fieldKey === 'jobIntention.industry' && !/期望|意向|目标|求职|应聘|想|desired|preferred|target|interest/i.test(ctx.evidence[0]?.text ?? '') && (section === 'work' || section === 'internship' || /任职|在职|就职|employ/i.test(ctx.sectionTitle ?? ''))) continue;
    // 所属公司 of a person is no company of a project.
    if (fieldKey === 'projects.company' && section !== 'projects' && !/项目|project/i.test((ctx.evidence[0]?.text ?? '') + (ctx.sectionTitle ?? ''))) continue;
    // 授课区域, "Preferred area": where the work is to be, and not where home is.
    if (fieldKey === 'contact.addressDistrict' && /授课|服务|意向|期望|负责|工作|preferred|service|sales/i.test(ctx.evidence[0]?.text ?? '')) continue;
    // "Age range" of a class taught.
    if (fieldKey === 'basics.age' && (section === 'work' || section === 'internship' || section === 'projects' || ((ctx.group || ctx.control.kind === 'text') && /range|group|段|范围|区间/i.test(ctx.evidence[0]?.text ?? '')))) continue;
    // School and Closing date under Vacancy are the job's.
    if (/^(?:education|work|referees)\./.test(fieldKey) && ABOUT_THE_VACANCY.test(ctx.sectionTitle ?? '')) continue;
    // 论文题目 beside 期刊名称 is a paper that came out, and not the thesis of a degree.
    if (fieldKey === 'education.thesis' && (section === 'papers' || AMONG_PAPERS.test(ctx.sectionTitle ?? '')) && !/毕业|学位|thesis|dissertation/i.test(ctx.evidence[0]?.text ?? '')) continue;
    // Phone in a box about a former employer is the employer's, and no referee's.
    if (/^referees\.(?:phone|email|address)/.test(fieldKey) && (section === 'work' || section === 'internship' || (section !== 'referees' && FORMER_JOB.test(ctx.sectionTitle ?? ''))) && !SOMEONE_ELSES_NAMED.test(ctx.evidence[0]?.text ?? '')) continue;
    // 名次 of a contest is no place in a class.
    // 排名 beside a paper or a prize is the place there: which author, which team.
    if ((section === 'awards' || section === 'papers' || section === 'projects' || AMONG_PAPERS.test(ctx.sectionTitle ?? '')) && (fieldKey === 'education.ranking' || fieldKey === 'education.rankTotal')) continue;
    // 导师 under an internship, a project or a club is the mentor there, not anyone from school.
    // Among someone's own details it is the one from school.
    if (fieldKey === 'education.supervisor' && section !== 'education' && section !== 'basics') continue;
    // 英语水平 outside a card of languages asks for the whole of it: every test with its score. Boxes to tick are ticked test by test.
    if (section !== 'languages' && parts.has('languages.english') && fieldKey === (ctx.control.multiple ? 'languages.english' : 'languages.certificate') && parts.has('languages.certificate')) continue;
    // 姓名（中文） beside 姓名拼音 or 英文名: the name in Chinese, and no other.
    if (/^basics\.(?:fullName|givenName|familyName)$/.test(fieldKey) && parts.has('basics.chineseName') && evidence.some((e) => /^(?:姓名|名字|name)\s*[(（]?\s*(?:中文|chinese)\s*[)）]?$/i.test(e.text.trim()))) continue;
    // A country with no heading above it is where the applicant lives, not where a school is.
    if (fieldKey === 'education.country' && !section && parts.has('contact.addressCountry') && evidence.some((e) => BARE_COUNTRY.test(e.text.trim()))) continue;
    const someoneElses = def.sections.length > 0 && def.sections.every((s) => ABOUT_SOMEONE_ELSE.has(s));
    // A yes or no asked in full means the same under Eligibility, Availability or a heading of the site's own.
    const raw = Math.min(1, 1 - miss);
    const anywhere = whole.has(fieldKey) && ASKED_ANYWHERE.has(fieldKey.split('.')[0]!) && !isSectionBound(fieldKey) && (!section || !ABOUT_SOMEONE_ELSE.has(section));
    const adjusted = round3((anywhere ? Math.max(raw, sectionAdjust(def, raw, section)) : sectionAdjust(def, raw, section)) * (askedOfYou && someoneElses ? YOURS_FACTOR : 1));
    // Where neither a heading nor the label speaks of anyone else, a relative's job or a referee's phone is only a guess.
    // It still ties with the applicant's own: a bare 姓名 may be anyone's.
    const guess = someoneElses && !section && !evidence.some((e) => NAMES_SOMEONE_ELSE.test(e.text));
    const score = adjusted;
    const unsaid = ((!section || !def.sections.includes(section)) && def.type === 'date' && evidence.every((e) => BARE_DATE.test(normalizeLabel(e.text)))) || (fieldKey.startsWith('work.') && title !== null && ONE_TRADE.test(ctx.sectionTitle ?? ''));
    if (score >= MIN_CANDIDATE) candidates.push({ fieldKey, confidence: guess || unsaid ? Math.min(score, AMBIGUOUS_CAP) : Math.min(1, score), weight, score, ...(belongsElsewhere(def, section) ? { elsewhere: true as const } : {}) });
  }
  candidates.sort((a, b) => b.score - a.score || b.weight - a.weight);
  if (ctx.control.dateRange) return { neverFill: false, candidates: rangeCandidates(candidates, section) };
  // 联系人 could be the applicant being reached or someone else to reach. Whoever is looking can tell; the page does not say.
  // 担保人, 内推人信息, 导师信息: a name and a phone there are that person's.
  if (title && (WHOSE_IS_UNSAID.test(title) || (OTHER_PERSON_TITLE.test(title) && !section))) {
    for (const c of candidates) c.confidence = Math.min(c.confidence, AMBIGUOUS_CAP);
  }
  // A span with no part of the file around it does not say whose.
  if (!section) {
    for (const c of candidates) if (getFieldKeyDef(c.fieldKey)?.type === 'period') c.confidence = Math.min(c.confidence, AMBIGUOUS_CAP);
  }

  // Several keys tie for the top: the label does not say which one it is.
  const top = candidates[0];
  if (top && top.confidence > AMBIGUOUS_CAP) {
    // "Expected salary" over a box the page itself calls salary_expectations: one figure or the span, the box asks the same.
    const samePay = (key: string): boolean => top.fieldKey !== key && ctx.control.kind === 'text' && ONE_PAY.has(top.fieldKey) && ONE_PAY.has(key);
    const close = candidates.filter((c) => top.score - c.score < AMBIGUITY_MARGIN && !samePay(c.fieldKey));
    // All of them: a key below the tie must not outrank it by having been left uncapped.
    if (close.length > 1) for (const c of candidates) c.confidence = Math.min(c.confidence, AMBIGUOUS_CAP);
  }
  return { neverFill: false, candidates };
}

// ---- sections -------------------------------------------------------------------------------------------

export interface SectionResult {
  section: SectionKey | null;
  confidence: number;
  /** True when guessed from the field itself rather than read from a heading. */
  inferred?: boolean;
}

/** "Mandatory training", 家庭状况: a heading no list holds, with one word in it that says whose or what the part is about. */
const SAID_SECTION = 0.8;
const SAYINGS: readonly (readonly [SectionKey, RegExp])[] = [
  ['emergencyContact', /紧急联[系络]|\bemergency\b|\bnext of kin\b/i],
  ['referees', /推荐(?:人|专家|老师|教师|导师)|证明人|\breferees?\b|\breferences?\b(?! (?:number|no|code|id)\b)/i],
  ['family', /(?:家庭|家属|亲属|亲人)(?:状况|情况|背景|资料|信息|成员|人员|关系)|\bfamily (?:members?|details|background)\b|\bdependants?\b/i],
  ['training', /培训|\btraining\b|\bcourses attended\b/i],
  ['awards', /奖惩|获奖|奖励|\b(?:awards|prizes|scholarships)\b/i],
];
function sectionBySaying(title: string): SectionKey | null {
  const t = title.trim();
  if (t.length > 40 || /[?？。]/.test(t) || /教育|学历|工作|实习|education|employment|experience/i.test(t)) return null;
  const hits = SAYINGS.filter(([, re]) => re.test(t));
  return hits.length === 1 ? hits[0]![0] : null;
}

/**
 * Section of a control: its heading via `matchSection`; without a usable heading, the primary section
 * of the best field match (discounted).
 */
export function classifySection(ctx: FieldContext): SectionResult {
  if (ctx.sectionTitle) {
    if (whoseSection(ctx.sectionTitle)) return { section: 'family', confidence: 1 };
    const m = matchSection(ctx.sectionTitle) ?? (sectionLevel(ctx.sectionTitle) || isPriorSchooling(ctx.sectionTitle) ? { section: 'education' as const, confidence: 1 } : isPresentJob(ctx.sectionTitle) || isPriorJob(ctx.sectionTitle) ? { section: 'work' as const, confidence: 1 } : null);
    if (m) return { section: m.section, confidence: m.confidence };
    const said = sectionBySaying(ctx.sectionTitle);
    if (said) return { section: said, confidence: SAID_SECTION };
  }
  const best = scoreField(ctx, null).candidates[0];
  const def = best ? getFieldKeyDef(best.fieldKey) : undefined;
  if (!best || !def || best.confidence < REVIEW_THRESHOLD) return { section: null, confidence: 0 };
  return { section: def.sections[0] ?? null, confidence: round3(best.confidence * INFERRED_SECTION_FACTOR), inferred: true };
}

// ---- entry point ----------------------------------------------------------------------------------------

const isApplicantKey = (key: FieldKey): boolean => {
  const module = key.split('.')[0];
  return module === 'basics' || module === 'contact';
};

/** The one applicant key among the candidates tied for the top, if the control has such a tie. */
function tiedApplicantCandidate(scores: FieldScores): ScoredCandidate | null {
  const top = scores.candidates[0];
  if (!top) return null;
  const tied = scores.candidates.filter((c) => top.score - c.score < AMBIGUITY_MARGIN);
  if (tied.length < 2) return null;
  const own = tied.filter((c) => isApplicantKey(c.fieldKey));
  return own.length === 1 && own[0]!.score > AMBIGUOUS_CAP ? own[0]! : null;
}

/**
 * A bare "Email" under no heading may be anyone's, so alone it goes to review. On a page that is clearly
 * the applicant's own form it is the applicant's: some other field asks about the applicant outright,
 * or several bare labels together read as one person's details.
 */
function settleBareLabels(contexts: FieldContext[], scores: FieldScores[], sections: SectionResult[]): void {
  const bare = scores.flatMap((_, i) => {
    if (sections[i]!.section && !sections[i]!.inferred) return [];
    // Most headings on a flat form are the job title or "Apply". "Who referred you?" is about someone else.
    const title = contexts[i]!.sectionTitle;
    return title && isOtherPersonHeading(title) ? [] : [i];
  });
  const ties = bare.flatMap((i) => {
    const cand = tiedApplicantCandidate(scores[i]!);
    return cand ? [{ i, cand }] : [];
  });
  const outright = bare.some((i) => {
    const top = scores[i]!.candidates[0];
    if (!top || top.confidence < FILL_THRESHOLD) return false;
    return isApplicantKey(top.fieldKey) || top.fieldKey === 'attachments.resume';
  });
  if (!outright && ties.length < MIN_BARE_LABELS_FOR_ONE_PERSON) return;
  for (const { i, cand } of ties) {
    const s = scores[i]!;
    cand.confidence = Math.min(1, cand.score);
    s.candidates = [cand, ...s.candidates.filter((c) => c !== cand)];
    const def = getFieldKeyDef(cand.fieldKey);
    sections[i] = { section: def?.sections[0] ?? null, confidence: round3(cand.confidence * INFERRED_SECTION_FACTOR), inferred: true };
  }
}

/**
 * The resume keeps one rank, the one in the major. An entry that asks for 专业排名 as well as 班级排名 or 年级排名 gets it
 * there, whichever comes first; the others are left to the applicant.
 */
function settleRanks(contexts: FieldContext[], scores: FieldScores[], sections: SectionResult[]): void {
  const label = (i: number) => contexts[i]!.evidence[0]?.text ?? '';
  const ranks = contexts.flatMap((ctx, i) => (scores[i]!.candidates[0]?.fieldKey === 'education.ranking' ? [{ i, scope: scopeKey(ctx, sections[i]!.section) }] : []));
  const inMajor = new Set(ranks.filter(({ i }) => /专业/.test(label(i))).map((r) => r.scope));
  for (const { i, scope } of ranks) {
    if (inMajor.has(scope) && !/专业/.test(label(i))) scores[i]!.candidates = scores[i]!.candidates.filter((c) => c.fieldKey !== 'education.ranking');
  }
}

/**
 * What the boxes beside it make of a label. 英文名字 beside 英文姓氏 is the given name and not the whole of it; 课程 on an
 * entry for a school that asks for no subject is the course that was taken, as forms in Hong Kong put it.
 */
function settleBesides(contexts: FieldContext[], scores: FieldScores[], sections: SectionResult[]): void {
  const top = (i: number) => scores[i]!.candidates[0]?.fieldKey;
  const swap = (i: number, from: FieldKey, to: FieldKey): void => {
    scores[i]!.candidates = scores[i]!.candidates.filter((c) => c.fieldKey !== to).map((c) => (c.fieldKey === from ? { ...c, fieldKey: to } : c));
  };
  const asksSurname = scores.some((_, i) => top(i) === 'basics.familyNamePinyin');
  // Post applied for, School, Closing date: a part about the vacancy, whatever its title.
  const vacancies = new Set(contexts.flatMap((c, i) => (c.sectionTitle && /applied for|closing date|\bvacancy\b|\b(?:department|team|area|division|programme?)s? of interest\b|(?:job|post|position|posting|requisition) (?:reference|number|id)|应聘(?:单位|公司)|报考(?:单位|岗位)|招聘单位/i.test(c.evidence[0]?.text ?? '') && !top(i)?.startsWith('education.') ? [c.sectionRoot] : [])));
  contexts.forEach((c, i) => {
    if (top(i)?.startsWith('basics.') || /^work\.(?:company|companyAndPosition)$/.test(top(i) ?? '')) vacancies.delete(c.sectionRoot);
  });
  // 总分, 听力, 阅读, 写作: marks of one test, and no word for how well it is spoken.
  const marks = new Set(contexts.flatMap((c) => (/^\s*(?:总分|听力|阅读|overall(?: score| band)?|listening|reading)(?:成绩|分数| score| band)?\s*[*＊:：]?\s*$/i.test(c.evidence[0]?.text ?? '') ? [c.sectionRoot] : [])));
  contexts.forEach((c, i) => {
    if (c.control.kind === 'text' && marks.has(c.sectionRoot) && /^languages\.(?:readingWriting|listeningSpeaking)$/.test(top(i) ?? '') && /^\s*(?:写作|口语|听力|阅读|writing|speaking|listening|reading)\b|^\s*(?:写作|口语|听力|阅读)/i.test(c.evidence[0]?.text ?? '')) scores[i]!.candidates = [];
  });
  // A table of people or of jobs: nobody has a row of telephones of their own.
  const cards = new Map<string, Set<number>>();
  for (const c of contexts) if (c.group) cards.set(c.group.key, (cards.get(c.group.key) ?? new Set<number>()).add(c.group.index));
  contexts.forEach((c, i) => {
    if (c.group && cards.get(c.group.key)!.size > 1 && sections[i]!.section !== 'basics' && /^(?:contact\.(?:phone|email)|basics\.)/.test(top(i) ?? '')) scores[i]!.candidates = scores[i]!.candidates.filter((x) => !/^(?:contact|basics)\./.test(x.fieldKey));
  });
  // Company name, Title, City, State in a part with no name of its own: the job's, whatever the part is called.
  const partOf = (c: FieldContext): unknown => c.group ? `${c.group.key}#${c.group.index}` : (c.sectionRoot ?? '');
  const outside = new Set(contexts.flatMap((c) => (/^\s*(?:(?:company|employer|organi[sz]ation|school|college|university|institution)(?: name)?|name of (?:company|employer|school|college|university|institution)|(?:公司|单位|学校|院校)(?:名称)?)\s*[*＊:：]?\s*$/i.test(c.evidence[0]?.text ?? '') ? [partOf(c)] : [])));
  contexts.forEach((c, i) => {
    if (/^(?:basics\.(?!salutation)|contact\.(?:email|phone$))/.test(top(i) ?? '')) outside.delete(partOf(c));
  });
  contexts.forEach((c, i) => {
    if (outside.has(partOf(c)) && /^(?:basics\.salutation|contact\.(?:address|postcode))/.test(top(i) ?? '') && !SAYS_HOME.test(c.evidence[0]?.text ?? '')) scores[i]!.candidates = scores[i]!.candidates.filter((x) => !/^(?:basics|contact)\./.test(x.fieldKey));
  });
  // A supervisor is the one at a job only among boxes about that job.
  const aJob = new Set(contexts.flatMap((c, i) => (/^work\.(?:company|position|companyAndPosition|period|startDate)$/.test(top(i) ?? '') ? [partOf(c)] : [])));
  contexts.forEach((c, i) => {
    if (top(i) === 'work.reportsTo' && !aJob.has(partOf(c)) && (sections[i]!.inferred || !['work', 'internship'].includes(sections[i]!.section ?? '')) && !/line manager|direct manager|直属|上级|汇报/i.test(c.evidence[0]?.text ?? '')) scores[i]!.candidates = [];
  });
  // Subject, Grade, Year in rows with no school named: the subjects of one school, and no degrees.
  const inTable = new Map<string, number[]>();
  contexts.forEach((c, i) => {
    if (c.group) inTable.set(c.group.key, [...(inTable.get(c.group.key) ?? []), i]);
  });
  for (const cells of inTable.values()) {
    const says = (re: RegExp): boolean => cells.some((i) => re.test(contexts[i]!.evidence[0]?.text ?? ''));
    if (!says(/^\s*(?:subjects?|科目|学科)\b|^\s*(?:科目|学科)/i) || !says(/grade|result|mark|成绩|分数|等级/i) || says(/school|college|university|institution|place of study|qualification|degree|course|level|学校|院校|学历|学位/i)) continue;
    const title = contexts[cells[0]!]!.sectionTitle;
    contexts.forEach((c, i) => {
      if ((cells.includes(i) || (title && c.sectionTitle === title)) && top(i)?.startsWith('education.')) scores[i]!.candidates = [];
    });
  }
  // 关系, 姓名, 出生年月 in rows with no title: the applicant stands in no list of people twice, and beside 关系 not once.
  for (const cells of inTable.values()) {
    const about = cells.filter((i) => /^(?:basics|contact)\./.test(top(i) ?? ''));
    const asked = about.map((i) => normalizeLabel(contexts[i]!.evidence[0]?.text ?? ''));
    const others = cells.some((i) => /^\s*(?:与本人)?(?:关系|称谓)\s*$|^\s*relationship(?: to (?:you|applicant))?\s*$/i.test(contexts[i]!.evidence[0]?.text ?? ''));
    about.forEach((i, n) => {
      if (others || (asked[n] && asked.indexOf(asked[n]!) !== asked.lastIndexOf(asked[n]!))) scores[i]!.candidates = [];
    });
  }
  // "Licence class" under a security licence, where "Driver licence class" has a box of its own.
  const drives = (i: number): boolean => /driv|驾/i.test(contexts[i]!.evidence[0]?.text ?? '');
  const classes = scores.flatMap((_, i) => (top(i) === 'questions.licenceClass' ? [i] : []));
  if (classes.some(drives)) for (const i of classes) if (!drives(i)) scores[i]!.candidates = [];
  // "Reason for leaving" after a landlord and a rent is about a home.
  contexts.forEach((_, i) => {
    if (top(i) === 'work.reasonForLeaving' && contexts.slice(Math.max(0, i - 4), i).some((b) => /\b(?:landlord|rent|lease|tenancy|real estate agent)\b|房东|租金|租约/i.test(b.evidence[0]?.text ?? ''))) scores[i]!.candidates = [];
    // "Purpose of check", "Position title": the post the check is for.
    if (top(i) === 'work.position' && contexts.slice(Math.max(0, i - 2), i + 3).some((b) => /\bpurpose of (?:the |this )?(?:check|request)\b|\brequesting organi[sz]ation\b|\borgani[sz]ation requesting\b/i.test(b.evidence[0]?.text ?? ''))) scores[i]!.candidates = [];
  });
  // 学号 asked for each school: which one the resume's is of, nothing here says.
  const numbers = scores.flatMap((_, i) => (top(i) === 'questions.studentNumber' ? [i] : []));
  if (numbers.length > 1) for (const i of numbers) scores[i]!.candidates = [];
  // "Are you currently employed by Council?", Department, Employee ID: about this employer, and not the one now.
  const here = new Set(contexts.flatMap((c) => (/\bemployed (?:by|at|with) (?!.*\b(?:other|another|any)\b)|\b(?:current|existing) (?:council|company|staff|internal) (?:employee|member)|是否(?:为)?(?:本公司|我司|本单位|内部)(?:在职)?员工|^\s*(?:工号|员工编?号|(?:employee|staff) (?:id|number|no)\.?|签约(?:时间|日期|单位))\s*[*＊:：]?\s*$/i.test(c.evidence[0]?.text ?? '') ? [c.sectionRoot] : [])));
  contexts.forEach((c, i) => {
    if (/^work\.(?:company|companyAndPosition)$/.test(top(i) ?? '') && !/就业单位|签约|上家|上一家|前(?:单位|公司|雇主)|原(?:单位|公司)|\b(?:previous|former|last)\b/i.test(c.evidence[0]?.text ?? '')) here.delete(c.sectionRoot);
  });
  contexts.forEach((c, i) => {
    if (c.sectionTitle && here.has(c.sectionRoot) && top(i)?.startsWith('work.')) scores[i]!.candidates = [];
  });
  // 员工入职登记表, "New starter form": 部门 and 入职日期 are those of the job about to begin, though 上一家单位 is asked for further down.
  const pageTitle = contexts[0]?.control.el.ownerDocument.title ?? '';
  const firstDay = [pageTitle, ...contexts.map((c) => c.sectionTitle ?? '')].some((said) => /入职(?:登记|信息|申请|手续|资料|人员)|新员工|\bon-?boarding\b|\bnew (?:starter|hire|employee|joiner)\b/i.test(said));
  const ofAChild = contexts.some((c) => FOR_A_CHILD.test(c.evidence[0]?.text ?? '')) && !contexts.some((_, i) => /^basics\.(?:fullName|givenName)$/.test(top(i) ?? ''));
  const asked = contexts.findIndex((_, i) => /^basics\.(?:fullName|givenName|familyName)$/.test(top(i) ?? ''));
  contexts.forEach((c, i) => {
    const beside = (test: (k: number) => boolean): boolean => contexts.some((d, k) => k !== i && d.sectionRoot === c.sectionRoot && test(k));
    // 保育员证 有/无, then 证书编号: the number of that one. Only a box for the name says it is the résumé's.
    if (/^certificates\.(?:number|date|issuer|expiryDate)$/.test(top(i) ?? '') && (sections[i]!.section !== 'certificates' || (beside((k) => k < i && k >= i - 3 && top(k) !== 'certificates.name' && /证(?:书)?(?:的)?(?:等级|级别|类别|类型|编号|号码?)?\s*[*＊:：]*$|(?:师|员|工|手|技能|职业)(?:等级|级别)|资格|certificat|licen[cs]e/i.test(contexts[k]!.evidence[0]?.text ?? '')))) && !c.group && !beside((k) => top(k) === 'certificates.name')) scores[i]!.candidates = [];
    // "Class", "End date", 入职时间 among the personal details, with no school or employer beside them: nothing says of what.
    if (sections[i]!.section === 'basics' && ((top(i) === 'education.classYear' && !/届|year|of\b/i.test(c.evidence[0]?.text ?? '')) || (/^(?:education|work)\.(?:startDate|endDate|period)$/.test(top(i) ?? '') && !/毕业|graduat|complet/i.test(c.evidence[0]?.text ?? '') && !beside((k) => /^(?:education\.(?:school|major|degree)|work\.(?:company|position))/.test(top(k) ?? ''))))) scores[i]!.candidates = [];
    // The form knows the applicant's name by now, and a later part with a "Name" of its own is about someone else, whatever it is called.
    if (
      c.sectionTitle && i > asked && asked >= 0 && c.sectionRoot !== contexts[asked]!.sectionRoot && (!sections[i]!.section || sections[i]!.inferred || sections[i]!.section !== 'basics' && /^(?:basics|contact)\./.test(top(i) ?? '') || sections[i]!.section !== 'work' && top(i) === 'work.company') &&
      (APPLICANTS_OWN.test(top(i) ?? '') || top(i) === 'work.company' || (top(i)?.startsWith('emergencyContact.') && !/紧急|应急|emergency|kin\b/i.test((c.evidence[0]?.text ?? '') + c.sectionTitle))) &&
      !/护照|签证|身份|passport|visa|identi|applicant|candidate|student|申请人|应聘|本人|考生|学生/i.test(c.sectionTitle) &&
      contexts.some((d) => {
        if (d.sectionRoot !== c.sectionRoot) return false;
        const said = normalizeLabel(d.evidence[0]?.text ?? '');
        if (/^(?:name|contact name|contact person|姓名|联系人|联系人姓名)$/i.test(said)) return true;
        // "First name" for a second time, unless the part could still be about the applicant.
        return /^(?:(?:first|given|last|family|full) names?(?: ?\(s\))?|forenames?|surname|姓|名|姓氏|名字)$/i.test(said) && !/\b(?:you|your|yourself|my|personal|contact (?:details|info|information)|basic|profile|account|register|registration|sign(?:ed|ature)?|declaration|consent|legal|preferred|certificate|address|general)\b|个人|基本|联系方式|账号|账户|注册|签名|签字|声明|拼音|英文|证件/i.test(c.sectionTitle!);
      })
    ) scores[i]!.candidates = [];
    // 导师信息, 顾问信息: that person's, unless the part is where the form asks who the applicant is.
    if (APPLICANTS_OWN.test(top(i) ?? '') && OTHER_PERSON_TITLE.test((c.sectionTitle ?? '').trim()) && (contexts.some((d, k) => d.sectionRoot !== c.sectionRoot && /^basics\.(?:fullName|givenName|familyName)$/.test(top(k) ?? '')) || !contexts.some((d) => d.sectionRoot === c.sectionRoot && /身份证|护照|出生|date of birth|passport/i.test(d.evidence[0]?.text ?? '')))) scores[i]!.candidates = [];
    // "Class of licence" on an estate agent's form: driving has to be named somewhere near it.
    if (top(i) === 'questions.licenceClass' && !/driv|\bcar\b|vehicle|驾|车/i.test(`${c.evidence[0]?.text ?? ''} ${c.sectionTitle ?? ''}`) && !contexts.some((k) => /driv|\bcar\b|vehicle|驾|准驾/i.test(`${k.evidence[0]?.text ?? ''} ${k.sectionTitle ?? ''}`))) scores[i]!.candidates = [];
    // 起止时间 beside 学习工作单位: schools and jobs in one table, so the jobs' dates alone are not the answer.
    if (/^(?:work|education)\.(?:period|startDate|endDate)$/.test(top(i) ?? '') && beside((k) => /学习.{0,3}工作|工作.{0,3}学习/.test(contexts[k]!.evidence[0]?.text ?? '')) && !beside((k) => /^(?:work\.company|education\.school)$/.test(top(k) ?? ''))) scores[i]!.candidates = [];
    // 部门, 入职日期 on the sheet for a first day: of the new job, unless a job of before is asked for beside them.
    if (/^work\.(?:department|startDate|endDate)$/.test(top(i) ?? '') && !/任职|就职|现|目前|当前|原|上一|current|present|last|previous/i.test(c.evidence[0]?.text ?? '') && !c.group && (sections[i]!.section !== 'work' || sections[i]!.inferred) && !beside((k) => (/^work\.(?:company|companyAndPosition)$/.test(top(k) ?? '') && (!firstDay || (k < i && k >= i - 3))) || (!firstDay && top(k) === 'work.position'))) scores[i]!.candidates = [];
    // 学习工作经历 with 单位 for a column: the same as 学习工作单位.
    if (top(i)?.startsWith('work.') && /学习.{0,2}工作|工作.{0,2}学习/.test(c.sectionTitle ?? '') && !beside((k) => top(k) === 'education.school')) scores[i]!.candidates = [];
    // Phone and Zip among the jobs or schools, on a form that has asked for the applicant's own: the employer's or the school's.
    if (
      /^contact\.(?:phone|altPhone|email|address|postcode)/.test(top(i) ?? '') && !c.group && /^(?:work|education)$/.test(sections[i]!.section ?? '') && !sections[i]!.inferred && !/\b(?:my|your|personal|home)\b|本人|你的|您的|个人|家庭/i.test(c.evidence[0]?.text ?? '') &&
      contexts.some((d, k) => k < i && d.sectionRoot !== c.sectionRoot && !/^(?:work|education)$/.test(sections[k]!.section ?? '') && /^(?:contact\.(?:phone|email)|basics\.(?:fullName|givenName|familyName))/.test(top(k) ?? '')) && beside((k) => k < i && /^(?:work\.|education\.)/.test(top(k) ?? ''))
    ) scores[i]!.candidates = [];
    // "Company name", then "Company number" or 注册号: a company that the form is about, not where somebody works.
    if (top(i) === 'work.company' && /compan|business|企业|公司/i.test(c.evidence[0]?.text ?? '') && !beside((k) => /^work\./.test(top(k) ?? '')) && beside((k) => Math.abs(k - i) <= 2 && /^\W*(?:(?:company|business) (?:registration )?(?:number|no\.?)|registration number|ABN|ACN|CRN|EIN)\W*$|统一社会信用代码|注册号|营业执照/i.test(contexts[k]!.evidence[0]?.text ?? ''))) scores[i]!.candidates = [];
    // "Company name", then "ABN": the firm a contractor bills from, or one that the form is about.
    if (top(i) === 'work.company' && !c.group && beside((k) => Math.abs(k - i) <= 2 && /^\W*(?:ABN|ACN|VAT(?: (?:number|no\.?))?|EIN|GSTIN?)\W*$|统一社会信用代码|纳税人识别号|营业执照|注册资本|法定代表人/i.test(contexts[k]!.evidence[0]?.text ?? ''))) scores[i]!.candidates = [];
    // 实习起止时间 on a 实习申请表: the internship asked for, not the last one.
    if (/^work\.(?:period|startDate|endDate)$/.test(top(i) ?? '') && !c.group && [c.sectionTitle ?? '', sections[i]!.section === 'work' || sections[i]!.section === 'internship' ? '' : pageTitle].some((said) => /实习.{0,3}(?:申请|报名|备案|审批|协议)/.test(said))) scores[i]!.candidates = [];
    // The father and mother on a child's form are the child's.
    if (top(i)?.startsWith('family.') && ofAChild) scores[i]!.candidates = [];
    // "Title" straight after "Employer": the post there, and not Mr or Ms.
    if (top(i) === 'basics.salutation' && /^\W*title\W*$/i.test(c.evidence[0]?.text ?? '') && i > 0 && contexts[i - 1]!.sectionRoot === c.sectionRoot && /\b(?:employer|company|organi[sz]ation|firm|workplace|business name|department|institution)(?: name)?\W*$/i.test(contexts[i - 1]!.evidence[0]?.text ?? '')) scores[i]!.candidates = scores[i]!.candidates.filter((k) => k.fieldKey !== 'basics.salutation');
    // "Region" after "Last winery": the home's only among the other parts of an address.
    if (top(i) === 'contact.addressDistrict' && /^\W*(?:region|area|district)\W*$/i.test(c.evidence[0]?.text ?? '') && !beside((k) => /^contact\.(?:address|postcode)/.test(top(k) ?? ''))) scores[i]!.candidates = [];
    // "Institution" straight after "Current position": where that post is.
    if (top(i) === 'education.school' && i > 0 && contexts[i - 1]!.sectionRoot === c.sectionRoot && /^\W*(?:institution|organi[sz]ation)\W*$/i.test(c.evidence[0]?.text ?? '') && /^\W*(?:current |present )?(?:position|post|role|job title|occupation|appointment)\W*$/i.test(contexts[i - 1]!.evidence[0]?.text ?? '')) scores[i]!.candidates = [];
    // "Relationship with candidate", then "Supervisor" and "Thesis title": the candidate's, on an examiner's form.
    if (/^(?:work|education)\./.test(top(i) ?? '') && contexts.some((d, k) => k < i && d.sectionRoot === c.sectionRoot && /\brelationship (?:with|to) (?:the )?(?:candidate|student|nominee)\b/i.test(d.evidence[0]?.text ?? ''))) scores[i]!.candidates = [];
    // 意向实习地点, then 实习起止时间: the time wanted.
    if (/^work\.(?:period|startDate|endDate)$/.test(top(i) ?? '') && !c.group && beside((k) => /^[\s*＊]*(?:意向|期望|可|最早|预计)/.test(contexts[k]!.evidence[0]?.text ?? '')) && !beside((k) => /^work\.(?:company|position|companyAndPosition)$/.test(top(k) ?? ''))) scores[i]!.candidates = [];
    // 备用联系人, then 备用联系电话: that person's.
    if (top(i) === 'contact.altPhone' && beside((k) => k === i - 1 && /^\s*[*＊]?\s*(?:备用|其他|第二)联系人(?:姓名)?[\s*＊:：]*$|^(?:alternat(?:e|ive)|second|other) contact(?: (?:person|name))?\W*$/i.test(contexts[k]!.evidence[0]?.text ?? ''))) scores[i]!.candidates = [];
    // Address, length of time there, "Reason for leaving": the home, with no job in that part.
    if (top(i) === 'work.reasonForLeaving' && sections[i]!.section !== 'work' && beside((k) => /address|landlord|\brent\b|住址|房东|租/i.test(contexts[k]!.evidence[0]?.text ?? '')) && !beside((k) => /^work\.(?:company|position)/.test(top(k) ?? ''))) scores[i]!.candidates = [];
    // "Emergency contact 2": somebody else than the one given above.
    if (top(i)?.startsWith('emergencyContact.') && ((c.group?.index ?? 0) > 0 || !c.group) && c.sectionTitle && ((c.group?.index ?? 0) > 0 || contexts.some((d, k) => k < i && d.sectionRoot !== c.sectionRoot && top(k) === top(i) && /紧急|应急|emergency|kin\b/i.test(d.sectionTitle ?? '')))) scores[i]!.candidates = [];
    // 申请年级, then 入学时间: when the course applied for begins.
    if (/^education\.(?:startDate|period)$/.test(top(i) ?? '') && beside((k) => k < i && /^\s*[*＊]?\s*(?:申请|报读|拟读|意向)(?:年级|学校|院校|专业|课程|班级)/.test(contexts[k]!.evidence[0]?.text ?? ''))) scores[i]!.candidates = [];
    // "Expiry date", "Status", "Code": of a visa or a postcode only where a box beside it says so.
    const bare = /^(?:expiry(?: date)?|expires?(?: on)?|valid (?:until|to)|status|category|type|code|number|有效期(?:至)?|到期(?:日|日期|时间)|状态|类别|类型)$/i;
    const said = normalizeLabel(c.evidence[0]?.text ?? '');
    if (bare.test(said) && top(i)?.startsWith('workRights.') && sections[i]!.section !== 'workRights' && !beside((k) => !!top(k)?.startsWith('workRights.') && !bare.test(normalizeLabel(contexts[k]!.evidence[0]?.text ?? '')))) scores[i]!.candidates = [];
    if (bare.test(said) && top(i) === 'contact.postcode' && !beside((k) => !!top(k)?.startsWith('contact.address'))) scores[i]!.candidates = [];
    // 学习及工作经历 with 学校/单位 in one column: a date alone would be a row without its school or employer.
    if (/^(?:work|education)\./.test(top(i) ?? '') && /(?:学习|教育|学历).{0,3}(?:工作|实践)|工作.{0,3}(?:学习|教育)|education.{1,5}(?:work|employment)|(?:work|employment).{1,5}education/i.test(c.sectionTitle ?? '') && beside((k) => /(?:学校|院校)\s*[/／或及、]\s*(?:工作)?(?:单位|公司)|(?:单位|公司)\s*[/／或及、]\s*(?:学校|院校)|school\s*(?:\/|or)\s*(?:employer|company)|(?:employer|company)\s*(?:\/|or)\s*school/i.test(contexts[k]!.evidence[0]?.text ?? ''))) scores[i]!.candidates = [];
    // "Position applied for", "Location": where the job is, not the applicant.
    if (top(i) === 'basics.currentLocation' && /^(?:job |work )?location$|^(?:工作)?地点$/i.test(normalizeLabel(c.evidence[0]?.text ?? '')) && beside((k) => /appl(?:ied|ying) for|应聘(?:岗位|职位)|报考/i.test(contexts[k]!.evidence[0]?.text ?? '')) && !beside((k) => /^(?:contact|basics)\./.test(top(k) ?? ''))) scores[i]!.candidates = [];
  });
  const asksSubject = scores.some((_, i) => sections[i]!.section === 'education' && top(i) === 'education.major');
  contexts.forEach((ctx, i) => {
    const label = normalizeLabel(ctx.evidence[0]?.text ?? '');
    if (ctx.sectionTitle && vacancies.has(ctx.sectionRoot) && /^(?:education|work)\./.test(top(i) ?? '') && (sections[i]!.inferred || /^\W*(?:internship|placement|traineeship|实习)\W*$/i.test(ctx.sectionTitle) || (sections[i]!.section !== 'education' && sections[i]!.section !== 'work'))) scores[i]!.candidates = [];
    // 社会关系 after 家庭成员 is for relatives and friends further away.
    if (ONLY_FURTHER.test(ctx.sectionTitle ?? '') && top(i)?.startsWith('family.') && contexts.some((c, k) => sections[k]!.section === 'family' && c.sectionRoot !== ctx.sectionRoot && !ONLY_FURTHER.test(c.sectionTitle ?? ''))) scores[i]!.candidates = [];
    // "Title" right before "Name" is Dr or Ms; after it, it may be the job.
    if (label === 'title' && top(i) === 'referees.title' && contexts[i + 1]?.sectionRoot === ctx.sectionRoot && /^(?:full |referee(?:'?s)? )?name$/i.test(normalizeLabel(contexts[i + 1]?.evidence[0]?.text ?? '')) && contexts[i - 1]?.sectionRoot !== ctx.sectionRoot) scores[i]!.candidates = [];
    // Title, Surname, First name, Job title of a referee: the first is Dr or Ms.
    if (label === 'title' && top(i) === 'referees.title' && contexts.some((c, k) => k !== i && c.sectionRoot === ctx.sectionRoot && ((top(k) === 'referees.title' && /job|position|role/i.test(c.evidence[0]?.text ?? '')) || /^(?:surname|last name|family name|first name|given names?|forenames?)$/i.test(normalizeLabel(c.evidence[0]?.text ?? ''))))) scores[i]!.candidates = [];
    if (asksSurname && top(i) === 'basics.englishName' && /^英文名字?$/.test(label)) swap(i, 'basics.englishName', 'basics.givenNamePinyin');
    if (!asksSubject && sections[i]!.section === 'education' && ctx.control.kind === 'text' && /^课程(?:名称)?$/.test(label) && top(i) === 'education.courses') swap(i, 'education.courses', 'education.major');
  });
}

/**
 * 紧急联系人, 与本人关系, 紧急联系人电话 among the applicant's own details: the relationship is that person's, as the boxes
 * on either side say.
 */
function settleRelationship(contexts: FieldContext[], scores: FieldScores[]): void {
  const about = (i: number): boolean => {
    const top = scores[i]?.candidates[0];
    return !!top && top.confidence >= FILL_THRESHOLD && top.fieldKey.startsWith('emergencyContact.') && contexts[i]!.sectionRoot === contexts[i - 1]?.sectionRoot;
  };
  contexts.forEach((ctx, i) => {
    const own = scores[i]!.candidates.find((c) => c.fieldKey === 'emergencyContact.relationship');
    if (!own || own.confidence > AMBIGUOUS_CAP || scores[i]!.candidates[0]!.score - own.score >= AMBIGUITY_MARGIN || i === 0) return;
    const before = scores[i - 1]!.candidates[0];
    const named = !!before && before.confidence >= FILL_THRESHOLD && before.fieldKey.startsWith('emergencyContact.') && contexts[i - 1]!.sectionRoot === ctx.sectionRoot;
    if (!named && !about(i + 1)) return;
    own.confidence = FILL_THRESHOLD + 0.05;
    scores[i]!.candidates = [own, ...scores[i]!.candidates.filter((c) => c !== own && c.fieldKey !== 'family.relationship')];
  });
}

const SOMEBODY = /^[\s*＊]*(?:紧急联[系络]人(?:姓名)?|(?:name of )?(?:emergency contact|next of kin)(?: \(?(?:full )?name\)?)?)[\s*＊:：]*$/i;
const THEIRS = /^[\s*＊]*(?:(?:与(?:本人|您|你|员工|应聘者)的?)?关系|(?:联系)?(?:电话|手机|方式|地址)|手机号码?|电话号码|联系人?(?:电话|手机)|住址|(?:contact )?(?:phone|mobile|telephone|tel)(?: (?:number|no\.?))?|(?:contact )?number|e-?mail(?: address)?|(?:home |residential )?address|relationship(?: to (?:you|applicant|employee))?)[\s*＊:：]*$/i;

/**
 * 紧急联系人, 与本人关系, 联系电话, or "Next of kin", "Phone", "Address": boxes that say nothing of their own go on about the
 * person just named, and never get the applicant's number or address.
 */
function settleContact(contexts: FieldContext[], scores: FieldScores[]): void {
  const said = (i: number): string => toSimplified(contexts[i]?.evidence[0]?.text ?? '');
  const top = (i: number): string => scores[i]?.candidates[0]?.fieldKey ?? '';
  const ownPhone = (i: number): boolean => contexts.some((_, k) => k !== i && top(k) === 'contact.phone' && !theirs(k));
  const theirs = (i: number): boolean => {
    let k = i;
    while (k >= 0 && contexts[k]!.sectionRoot === contexts[i]!.sectionRoot && THEIRS.test(said(k))) k -= 1;
    return k >= 0 && k < i && contexts[k]!.sectionRoot === contexts[i]!.sectionRoot && SOMEBODY.test(said(k));
  };
  contexts.forEach((ctx, i) => {
    const before = contexts[i - 1];
    if (!before || before.sectionRoot !== ctx.sectionRoot) return;
    // 实习单位联系人, then 联系人电话: the host's. "Contact person", then "Contact phone": of whoever that is.
    if (/^(?:contact|emergencyContact)\.phone$/.test(top(i)) && /^[\s*＊]*(?:联系人(?:的)?(?:联系)?(?:电话|手机|方式)|联系(?:电话|方式)|contact (?:phone|number|mobile)|phone(?: number)?)[\s*＊:：]*$/i.test(said(i)) && ([1, 2, 3].some((back) => contexts[i - back]?.sectionRoot === ctx.sectionRoot && /(?:单位|公司|企业|学校|项目|业务|客户|对方|基地|机构)(?:的)?联系人(?:姓名)?[\s*＊:：]*$/.test(said(i - back))) || /^[\s*＊]*(?:company |business |site |client |host )?contact person[\s*＊:：]*$/i.test(said(i - 1))) && !/紧急|应急|emergency|kin\b/i.test(ctx.sectionTitle ?? '')) scores[i]!.candidates = [];
  });
  // 毕业生姓名 or 姓名, and later 联系人 with 联系电话 after it: the form knows the applicant by then, and this is the other side.
  const knows = contexts.findIndex((_, i) => /^basics\.(?:fullName|givenName)$/.test(top(i)) || /^[\s*＊]*(?:本人|学生|毕业生|员工|应聘者|申请人)?姓\s*名[\s*＊:：]*$/.test(said(i)));
  contexts.forEach((ctx, i) => {
    if (knows < 0 || i <= knows + 1 || top(i) !== 'contact.phone' || !/^[\s*＊]*联系(?:人)?(?:电话|手机|方式)[\s*＊:：]*$/.test(said(i))) return;
    if (contexts[i - 1]!.sectionRoot === ctx.sectionRoot && /^[\s*＊]*联系人(?:姓名)?[\s*＊:：]*$/.test(said(i - 1)) && !top(i - 1).startsWith('basics.')) scores[i]!.candidates = [];
  });
  const about = contexts.map((_, i) => /^contact\./.test(top(i)) && theirs(i));
  contexts.forEach((_, i) => {
    if (!about[i]) return;
    const related = /关系|relationship/i.test(said(i - 1));
    const candidate = scores[i]!.candidates[0]!;
    // Right after the name and with the applicant's own asked for elsewhere, or after the relationship: that person's number.
    const isNumber = top(i) === 'contact.phone' && (related || (SOMEBODY.test(said(i - 1)) && ownPhone(i)));
    scores[i]!.candidates = isNumber ? [{ ...candidate, fieldKey: 'emergencyContact.phone', confidence: Math.max(candidate.confidence, FILL_THRESHOLD + 0.05) }] : [];
  });
}

/** The widget always takes the number with its code, and any other box that says so by example or in words. */
function takesDialCode(el: HTMLElement): boolean {
  if (el.closest('.PhoneInput')) return true;
  return (el.getAttribute('placeholder') ?? '').trim().startsWith('+') || /country code/i.test(el.getAttribute('aria-label') ?? '');
}

/** A list to pick from: a select, a radio group or a group of boxes. */
const listsChoices = (c: Control): boolean =>
  c.kind === 'select' || c.kind === 'radio' || (c.kind === 'checkbox' && (c.options?.length ?? 0) > 1);

/** Classification of every control: sections, scores, then one global assignment (see assign.ts). */
export function classifyAll(contexts: FieldContext[]): Classification[] {
  const sections = contexts.map(classifySection);
  // An inferred section is reported but never fed back into scoring (it would confirm its own guess).
  const scores = contexts.map((ctx, i) => scoreField(ctx, sections[i]!.inferred ? null : sections[i]!.section));
  settleBareLabels(contexts, scores, sections);
  settleBesides(contexts, scores, sections);
  settleRanks(contexts, scores, sections);
  settleRelationship(contexts, scores);
  settleContact(contexts, scores);
  settleDatesByNeighbours(contexts, scores, sections);
  settlePlacesByNeighbours(contexts, scores, sections);
  settleKinWhoWorkHere(contexts, scores);
  settleRightsAndSponsorship(contexts, scores);
  const assigned = assign(
    contexts,
    scores,
    sections.map((s) => s.section),
  );
  // Given a bare number, such a widget guesses the country. With a code box beside it, the code goes there.
  const hasCodeBox = assigned.some((cls) => cls.fieldKey === 'contact.phoneCountryCode');
  // "Visa type" over a list of kinds of visa (Student, Temporary Graduate…) is answered by the work-rights status,
  // unless another question on the page asks for that.
  const statusAsked = assigned.some((cls) => cls.fieldKey === 'workRights.status');
  // 项目成果 asks for the results only beside a box for the description. As a project's one long box it takes all of it.
  const scopes = contexts.map((ctx, i) => scopeKey(ctx, assigned[i]!.section));
  const described = new Set(scopes.filter((_, i) => assigned[i]!.fieldKey === 'projects.description'));
  return assigned.map((cls, i) => {
    const control = contexts[i]!.control;
    if (cls.fieldKey === 'projects.outcomes' && !described.has(scopes[i]!)) return { ...cls, fieldKey: 'projects.description' as const };
    if (cls.fieldKey === 'contact.phone' && !hasCodeBox && takesDialCode(control.el)) return { ...cls, fieldKey: 'contact.phoneFull' as const };
    if (cls.fieldKey === 'workRights.visaType' && !statusAsked && listsChoices(control)) return { ...cls, fieldKey: 'workRights.status' as const };
    return cls;
  });
}
