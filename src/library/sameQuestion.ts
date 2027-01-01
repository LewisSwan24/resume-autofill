// Whether two forms ask one thing in other words: 能否接受倒班 and 是否愿意轮班, "Can you work weekends?" and "Are you available
// to work weekends?". Told from lists kept here, on the device. What it finds is shown to the applicant with the words of the
// earlier question, never written by itself, and in doubt two questions are two. Pure.
import { normalizeLabel } from '../dictionary/normalize';
import { askKey } from './askKey';

/** One subject under its several names. A name that says more than another stands before it. */
const SUBJECTS: readonly (readonly [string, RegExp])[] = [
  ['night', /夜班|晚班|大夜|\bnight ?shifts?\b|\bnights\b/g],
  ['shift', /倒班|轮班|翻班|轮岗值班|三班倒|两班倒|四班三倒|\b(?:rotating |rotational |shift )(?:shifts?|rosters?|work)\b|\bshifts\b|\brotating roster\b/g],
  ['weekend', /周末|周六日|周六周日|双休日|星期六日|\bweekends?\b|\bsaturdays? (?:and|or|\/) sundays?\b/g],
  ['holiday', /节假日|法定假日|\bpublic holidays?\b/g],
  ['overtime', /加班|超时|\bovertime\b|\bextra hours\b/g],
  ['travel', /出差|\b(?:business |work )?travel(?:ling|ing)?\b|\bbusiness trips?\b/g],
  ['posting', /外派|派驻|驻外|\bpostings?\b|\bsecond(?:ed|ment)s?\b/g],
  ['relocate', /搬迁|迁居|搬家|\brelocat(?:e|ing|ion)\b/g],
  ['clientsite', /驻场|客户现场|\bclient sites?\b/g],
  ['commute', /通勤|上下班路程|单程路程|\bcommut(?:e|es|ing)\b|\btravel time to work\b/g],
  ['heights', /高空作业|高空|登高|\b(?:at )?heights\b/g],
  ['lifting', /搬运重物|搬运|搬重物|\b(?:heavy |manual )?lifting\b|\blift heavy (?:items|objects|loads)\b/g],
  ['outdoors', /户外|室外|\boutdoors?\b/g],
  ['standing', /久站|长时间站立|站立|\bstand(?:ing)? (?:for )?long (?:periods|hours)\b|\bprolonged standing\b/g],
  ['cold', /冷库|低温环境|\bcold (?:rooms?|storage|environments?)\b/g],
  ['smoke', /吸烟|抽烟|\bsmok(?:e|er|ing)\b/g],
  ['tattoo', /纹身|刺青|\btattoos?\b/g],
  ['vaccine', /疫苗|接种|\bvaccin(?:e|es|ated|ation|ations)\b/g],
  ['allergy', /过敏|\ballerg(?:y|ies|ic)\b/g],
  ['diet', /忌口|饮食禁忌|饮食要求|\bdietary (?:requirements?|restrictions?|needs)\b/g],
  ['uniform', /工服尺码|工装尺码|制服尺码|衣服尺码|\b(?:uniform|shirt) size\b/g],
  ['shoe', /鞋码|鞋号|\bshoe size\b/g],
  ['laptop', /(?:自带|自备|个人)(?:笔记本)?(?:电脑|笔记本)|\bown (?:laptop|computer|device)\b/g],
  ['lodging', /住宿|宿舍|\baccommodation\b/g],
  ['probation', /试用期|\bprobation(?:ary)?(?: period)?\b/g],
  ['groupwork', /小组面试|无领导小组|\bgroup interview\b/g],
  ['camera', /开(?:启)?摄像头|\b(?:web)?cam(?:era)? on\b/g],
  ['remote', /远程|居家办公|在家办公|\bremote(?:ly)?\b|\bfrom home\b|\bwfh\b/g],
  ['cantonese', /粤语|广东话|\bcantonese\b/g],
  ['mandarin', /普通话|国语|\bmandarin\b/g],
  ['earliest', /最快|最早|\bearliest\b|\bsoonest\b/g],
  ['start', /到岗|入职|上岗|\bstart(?:ing)?(?: date| work)?\b|\bcommence(?:ment)?(?: date)?\b/g],
  ['week', /每周|一周|每星期|每个星期|\b(?:per|a|each|every) week\b|\bweekly\b/g],
  ['howmanydays', /几天|多少天|天数|\bhow many days\b|\bnumber of days\b/g],
  ['howmanyhours', /几个?小时|多少个?小时|小时数|\bhow many hours\b|\bnumber of hours\b/g],
  ['howlong', /多久|多长时间|时长|\bhow long\b|\bduration\b/g],
  ['howfar', /多远|\bhow far\b/g],
  ['howoften', /频率|多频繁|\bhow often\b|\bfrequency\b/g],
  ['howmuch', /比例|占比|\bwhat (?:percentage|proportion)\b|\bpercentage\b/g],
  ['intern', /实习|\binternships?\b|\bintern\b/g],
];

/** The frame of a question, which says nothing of what it asks. */
const FRAME_ZH = /请问|您|你|本人|是否|能否|可否|能不能|可不可以|愿不愿意|是不是|有没有|有无|愿意|接受|适应|能够|可以|可|能|会|吗|呢|么|的|有|对|进行|从事|参加|目前|现在|大概|大约|安排|工作|上班/g;
const FRAME_EN = new Set(
  'a an the any some of to for in on at with and be is are am do does did can could would will you your yourself i my able willing happy comfortable open prepared available availability have has work working it this that role position currently approximately roughly about please if needed when as part'.split(' '),
);
const TURNED = /不|没|无|未|非|拒绝|除|\b(?:not|no|never|without|unable|unwilling|cannot|except|excluding|refuse)\b|n['’]t\b/g;
/** 能不能, 是否有无: a no that is only half of the asking. */
const NO_TURN = /能不能|可不可以|愿不愿意|是不是|有没有|有无|会不会|要不要/g;

/** Asks what they would do or could do, not what is so: 是否接受住宿 is not 是否有住宿. */
const WOULD = /愿|接受|适应|(?<![技功才智])能(?!力)|(?<![许认])可(?!疑)|\b(?:willing|able|happy|comfortable|open|prepared|available|availability|can|could|would)\b/;

interface Gist {
  would: boolean;
  subjects: string;
  rest: string;
  turned: number;
  numbers: string;
}

const gists = new Map<string, Gist>();

function gistOf(label: string): Gist {
  const known = gists.get(label);
  if (known) return known;
  let text = normalizeLabel(label).replace(/[（）()【】\[\]"“”'’,，.。、;；/]/g, (c) => (c === "'" || c === '’' ? c : ' '));
  const subjects = new Set<string>();
  const would = WOULD.test(text);
  text = text.replace(NO_TURN, ' ');
  for (const [name, re] of SUBJECTS) text = text.replace(re, () => (subjects.add(name), ' '));
  const turned = text.match(TURNED)?.length ?? 0;
  const numbers = (text.match(/\d+(?:\.\d+)?/g) ?? []).join(' ');
  const zh = text.replace(/[^\u3400-\u9fff]+/g, ' ').replace(FRAME_ZH, '').replace(/\s+/g, '');
  const en = (text.match(/[a-z][a-z'’]*/g) ?? []).filter((w) => !FRAME_EN.has(w)).sort();
  const gist = { would, subjects: [...subjects].sort().join(' '), rest: `${zh}|${[...new Set(en)].join(' ')}`, turned, numbers };
  if (gists.size > 2000) gists.clear();
  gists.set(label, gist);
  return gist;
}

/** `same`: word for word. `close`: the same thing asked another way. Null: another question, or not sure. */
export function alike(a: string, b: string): 'same' | 'close' | null {
  const [ka, kb] = [askKey(a), askKey(b)];
  if (!ka || !kb) return null;
  if (ka === kb) return 'same';
  const [x, y] = [gistOf(a), gistOf(b)];
  if (x.would !== y.would || x.turned !== y.turned || x.numbers !== y.numbers || x.subjects !== y.subjects || x.rest !== y.rest) return null;
  // Nothing but the frame left on both sides: there is no telling what either asks.
  return x.subjects || x.rest.length > 2 ? 'close' : null;
}

/** It asks about something on the list above: shifts, travel, days a week. */
export const hasSubject = (label: string): boolean => gistOf(label).subjects !== '';
