// 本科院校, 专业, 研究生院校, 专业 one under another: which schooling a box that names no level is about.
import type { FieldContext } from './types';
import { levelAsked, type LevelAsked } from './whichOne';

const SCHOOL_BOX = /(?:院校|学校|大学|高校)(?:名称|全称)?\s*[*＊:：]?\s*$|\b(?:university|college|institution|school)(?: name)?\s*[*:]?\s*$/i;
const SCHOOL_YEARS = /^(?:what (?:is|was) )?(?:your |the )?highest (?:school(?:ing)? (?:level|year|grade)|(?:year|grade)(?: level)?(?: of school(?:ing)?| at school)?(?: completed| attained)?\s*[*:]?\s*$|level of school)/i;
const OTHER_SCHOOL = /\b(?:nursing|trade|technical|vocational|business|law|medical|beauty|flight|language) school\b/i;
const POSTGRADUATE = /^(?:post)?graduate (?:school|degree|program|university|study|studies|institution|subject|qualification)|^PG\s/i;

const JOB = '(?:employer|company|organi[sz]ation|job|role|position|title|post)';
const JOB_NOW = new RegExp(`^(?:your )?(?:current|present|most recent|latest)\\b.{0,30}\\b${JOB}\\b|^(?:现|目前|当前|最近)(?:的|一份)?(?:单位|公司|工作|任职|职位|职务|雇主)`, 'i');
const JOB_LAST = new RegExp(`^(?:your )?last\\b.{0,20}\\b${JOB}\\b`, 'i');
const JOB_BEFORE = new RegExp(`^(?:your )?(?:previous|former|prior)\\b.{0,30}\\b${JOB}\\b|^(?:上一|前一|之前|以前)(?:的|家|份|个)?(?:单位|公司|工作|任职|职位|职务|岗位|雇主)|^(?:上|前)一?[家份段](?!.{0,10}(?:学校|院校|学历|教育|考试)).{1,10}$|^(?:您|你)?曾(?:经)?(?:任职?|就职|供职|工作|从业)?(?:的)?(?:单位|公司|职位|职务|岗位|雇主)|^(?:上家|上份|前|原)(?:工作|任职|就职)?(?:单位|公司|职位|职务|岗位|雇主)`, 'i');

const PLAIN_JOB = /^[\s*＊]*(?:(?:工作|任职|就职)?(?:单位|公司)(?:名称)?|(?:employer|company|organi[sz]ation)(?: name)?)[\s*＊:：]*$/i;

// "Have you worked in retail before?", 是否曾在本公司工作: the boxes after it are about that job, which no resume names as such.
const JOB_OF_A_KIND = /\b(?:have|did) you (?:ever |previously )*work(?:ed)? (?:in|as|for|at|with)\b|\b(?:have|do) you (?:have |had )?(?:any )?(?:previous |prior )?(?!work\b|job\b|paid\b)[a-z]+ experience\?|^(?:any )?(?:previous|prior) (?!work\b|job\b|paid\b|relevant\b|other\b)[a-z]+ (?:work|experience|jobs?)\?|是否(?:曾经?|有过)?在(?:本|我|贵|该)(?:公司|单位|行|院|校|集团|店)(?:工作|任职|实习)|(?:是否|有无)(?!(?:有|从事|具有|具备)?过?(?:工作|实习|全职|社会|任何|相关|其他|其它|留学|海外|境外|学习|教育|项目))[^，,？?年]{3,12}(?:经验|经历)/i;

/** Current employer, Current role, Previous employer, Previous role, Dates: the dates are the previous job's. */
export function withJobs(contexts: readonly FieldContext[]): FieldContext[] {
  let now = false;
  let before: boolean | 'ended' = false;
  let ofAKind = false;
  let part: string | null = null;
  let plain = false;
  return contexts.map((c) => {
    if (c.sectionTitle !== part) plain = false;
    if (c.group || c.sectionTitle !== part) now = before = ofAKind = false;
    part = c.sectionTitle;
    if (c.group) return c;
    const said = c.evidence[0]?.text ?? '';
    if (JOB_OF_A_KIND.test(said)) {
      ofAKind = true;
      return c;
    }
    if (JOB_NOW.test(said)) {
      now = true;
      before = ofAKind = false;
    } else if (now && JOB_LAST.test(said)) {
      // "Last employer" is the present one, until a form has asked for that first.
      before = true;
      ofAKind = false;
    } else if (JOB_BEFORE.test(said)) {
      // 原单位 alone may be the one being left now, and is for the person to say.
      before = now || plain || (/^\s*原/.test(said) ? false : 'ended');
      ofAKind = false;
    }
    else if (PLAIN_JOB.test(said)) plain = true;
    if (ofAKind) return { ...c, jobOfAKind: true };
    return before ? { ...c, jobBefore: before } : c;
  });
}

/**
 * A box that names no level is about the schooling named above it in the same part, until a box asks for another school.
 * 第一学历 names a level and no school, so the first 毕业院校 after it is still that schooling's. "College" on a form that
 * asks about graduate school too is the first degree.
 */
export function withLevels(contexts: readonly FieldContext[]): FieldContext[] {
  const label = (c: FieldContext): string => c.evidence[0]?.text ?? '';
  const graduate = contexts.some((c) => POSTGRADUATE.test(label(c)));
  // "University education" beside "Postgraduate education", 大学阶段 beside 研究生阶段: the first degree.
  const graduatePart = contexts.some((c) => /^\W*(?:(?:education|qualifications?)\s*[:–—-]\s*)?(?:postgraduate|graduate (?:education|stud)|master'?s?\b|研究生|硕士)/i.test(c.sectionTitle ?? ''));
  const firstDegree = (c: FieldContext): boolean => graduatePart && /^\W*(?:education\s*[:–—-]\s*degree|(?:university|tertiary|college)(?: (?:education|study|studies|degree|details))?|大学(?:阶段|期间|教育|学习)?(?:经历|情况|信息)?)\W*$/i.test(c.sectionTitle ?? '');
  // "School name" on a form that goes on to GCSEs, and asks for no degree: school, not a university.
  const atSchool = contexts.some((c) => /\bgcses?\b|\bpredicted grade/i.test(`${label(c)} ${c.sectionTitle ?? ''}`)) && !contexts.some((c) => /universit|\bdegree|higher education|further education|college/i.test(`${label(c)} ${c.sectionTitle ?? ''}`));
  let above: LevelAsked | null = null;
  let schoolGiven = false;
  let part: string | null = null;
  return contexts.map((c) => {
    if (c.group || c.sectionTitle !== part) above = null;
    part = c.sectionTitle;
    if (c.group) return c;
    const said = label(c);
    const own = levelAsked(said);
    // "Cert IV in Veterinary Nursing", then Completion date: of that certificate, which a degree is not.
    if (/^\s*(?:cert(?:ificate)?\.? (?:I{1,3}|IV|[1-4])|(?:advanced |graduate )?diploma)\b.{0,3}\b(?:in|of)\b/i.test(said)) {
      above = 'elsewhere';
      schoolGiven = true;
      return { ...c, levelAbove: above };
    }
    // "Highest childcare qualification", then Institution: where that one was taken.
    if (/^(?:your )?highest (?!(?:completed|attained|academic|educational?|level|relevant|tertiary|formal|professional|school|secondary|university|year)\b)[a-z]+ (?:qualification|certificate|licen[cs]e)\b/i.test(said)) {
      above = 'elsewhere';
      schoolGiven = false;
      return { ...c, levelAbove: above };
    }
    // "Midwifery qualification", then University: the one the trade asks for, which nothing says the last degree is.
    if (/^\s*(?!(?:highest|academic|educational?|relevant|tertiary|formal|main|first|last|latest|current|recent|key|degree|university|college|school|post-school|undergraduate|postgraduate|graduate|completed|obtained|attained|awarded|final|your|the|any|entry|higher|level|type|other|name)\b)[a-z][a-z-]+ qualification\s*[*:]?\s*$/i.test(said) || /^\s*(?:law|nursing|teaching|medical|midwifery|pharmacy|social work|engineering|psychology|music|art|fine art|design|dance|drama|theology|divinity|accounting|finance|architecture|veterinary|dental|science|education|business) degree\s*[*:]?\s*$/i.test(said)) {
      above = 'elsewhere';
      schoolGiven = false;
      return { ...c, levelAbove: above };
    }
    // "Highest school level completed", then Year completed and Name of school: all about school.
    if (SCHOOL_YEARS.test(said) || /^(?:year|grade) (?:level )?(?:completed|attained|reached)\s*[*:]?\s*$/i.test(said) && /school/i.test(c.sectionTitle ?? '') || /\bhighest (?:completed |attained )?(?:secondary |high )?school (?:level|year|grade)\b/i.test(said)) {
      above = 'high_school';
      schoolGiven = false;
      return { ...c, levelAbove: above };
    }
    // High school, College, Other: what follows "Other" is about no schooling the rest of the form has not asked.
    if (above !== 'elsewhere' && schoolGiven && /^\s*(?:other|others|其他|其它)\s*[*＊:：]?\s*$/i.test(said)) {
      above = 'elsewhere';
      return { ...c, levelAbove: above };
    }
    if (atSchool && !own && (/^\s*(?:name of )?(?:your )?(?:current )?school(?: name)?\s*[*:]?\s*$/i.test(said) || /^\W*(?:your |current )?school\W*$/i.test(c.sectionTitle ?? ''))) {
      above = 'high_school';
      schoolGiven = true;
      return { ...c, levelAbove: above };
    }
    const school = SCHOOL_BOX.test(said);
    if (own) {
      above = own;
      schoolGiven = school;
      return c;
    }
    // "Nursing school name", "Trade school": what follows it is about that one, and no resume here says which it is.
    if (school && OTHER_SCHOOL.test(said)) {
      above = 'elsewhere';
      schoolGiven = true;
      return { ...c, levelAbove: above };
    }
    if (school && above === 'elsewhere' && !schoolGiven) {
      schoolGiven = true;
      return { ...c, levelAbove: above };
    }
    if (school && (schoolGiven || !above)) above = graduate && /^(?:college|university)\b/i.test(said) ? 'bachelor' : null;
    if (school) schoolGiven = true;
    if (!above && firstDegree(c)) return { ...c, levelAbove: 'bachelor' };
    return above ? { ...c, levelAbove: above } : c;
  });
}
