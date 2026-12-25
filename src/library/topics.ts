// What a written question is about, whatever words it uses. Two questions on one topic can share an answer: 说说你的缺点
// and "Describe a weakness" both ask for the same thing.

export const TOPICS = [
  'introduction', 'whyUs', 'whyRole', 'strengths', 'weakness', 'careerPlan', 'achievement', 'failure', 'challenge', 'teamwork',
  'conflict', 'leadership', 'pressure', 'innovation', 'learning', 'whyLeaving', 'project', 'values', 'hobbies', 'extra', 'questions',
] as const;
export type Topic = (typeof TOPICS)[number];

/** Tried in order: 你最大的缺点 is asked before 优缺点 can claim it, and a narrower topic before a wider one. */
const RULES: readonly [Topic, RegExp][] = [
  ['weakness', /缺点|不足之处|短板|需要(?:改进|提升)的|\bweakness|\barea(?:s)? (?:for|of) (?:improvement|development)\b/i],
  ['conflict', /冲突|分歧|意见不(?:一致|合)|矛盾|\bconflict|\bdisagree|\bdifficult (?:person|colleague|customer|client|stakeholder)/i],
  ['failure', /失败|挫折|犯(?:过|了)?的?错|\bfail(?:ed|ure)?\b|\bmistake|\bset-?back/i],
  ['pressure', /压力|抗压|紧(?:急|迫)的?(?:情况|任务|期限)|\bpressure\b|\btight deadline|\bstress/i],
  ['challenge', /挑战|困难|难题|\bchalleng|\bdifficult|\bobstacle|\bproblem you\b/i],
  ['leadership', /领导|带领|带队|组织过|管理过|\bleadership\b|\bled a\b|\blead (?:a|others)\b|\bmanag(?:e|ed|ing) (?:a team|people|others)/i],
  ['teamwork', /团队|合作|协作|\bteam ?work\b|\bin a team\b|\bcollaborat|\bwork(?:ing|ed)? with others\b/i],
  ['innovation', /创新|创意|改进过|优化过|\binnovat|\bcreative|\bnew idea|\bimproved? a process/i],
  ['learning', /学习(?:能力|过|新)|自学|快速掌握|\blearn(?:ed|t|ing)? (?:a new|something new|quickly)|\bnew skill/i],
  ['whyLeaving', /离职(?:原因|理由)|为什么(?:离开|换工作)|跳槽|\bwhy (?:are you|did you) leav|\breason for leaving/i],
  ['whyUs', /(?:为什么|为何)(?:选择|加入|想来|应聘|投递|报考)(?:我们|我司|本公司|贵司|贵公司|.{0,12}公司|.{0,12}集团)|对(?:我们|我司|本公司|公司).{0,6}(?:了解|认识|看法)|\bwhy (?:do you want to (?:work|join)|are you interested in (?:us|working|joining)|us\b|join\b|our\b)|\bwhat (?:attracts|interests|do you know about) .{0,30}(?:us|company|organi[sz]ation|firm)\b|\bmotivation for (?:applying|joining)/i],
  ['whyRole', /(?:为什么|为何)(?:选择|应聘|申请|想做|适合)|应聘(?:理由|动机)|求职动机|岗位.{0,6}(?:理解|认识|匹配|胜任)|胜任|\bwhy (?:this|the|are you (?:applying|suitable|a good fit|interested))|\bgood fit\b|\bsuit(?:able|ed) for\b|\binterested in this (?:role|position|job|internship)|\bcover letter\b/i],
  ['careerPlan', /职业(?:规划|目标|发展)|未来.{0,4}(?:规划|计划|打算)|[三五35]年(?:内|后)?.{0,6}(?:规划|目标|计划)|\bcareer (?:goal|plan|aspiration|objective)|\b(?:three|five|3|5) years?\b.{0,30}(?:see|time|from now)|\bsee yourself\b|\blong[- ]term goal/i],
  ['achievement', /成就|最(?:自豪|骄傲|成功|满意)|业绩|\bachievement|\bproud|\baccomplish|\bsuccess(?:ful)? (?:project|story)/i],
  ['strengths', /优势|优点|长处|特长|亮点|优缺点|核心竞争力|自我评价|\bstrength|\bwhat makes you\b|\bstand out\b|\bunique\b/i],
  ['project', /项目(?:经历|经验|介绍)?|\bproject\b/i],
  ['values', /价值观|文化|多元|包容|\bvalues?\b|\bdiversity\b|\binclusi/i],
  ['hobbies', /兴趣|爱好|业余|\bhobb|\binterests? outside|\bspare time/i],
  ['introduction', /自我介绍|介绍(?:一下)?(?:你|您)?自己|个人(?:简介|陈述|总结)|\btell us (?:a (?:little|bit) )?about yourself|\bintroduce yourself|\bpersonal (?:statement|summary)|\babout (?:you|me)\b/i],
  ['questions', /(?:想|有).{0,6}(?:问|了解).{0,6}(?:我们|面试官)|\bquestions? (?:for|to ask) (?:us|the interviewer)/i],
  ['extra', /补充|其他(?:说明|信息|需要)|备注|\banything else\b|\badditional (?:information|comments)|\bfurther information/i],
];

export function topicOf(question: string): Topic | null {
  const q = question.normalize('NFKC').replace(/\s+/g, ' ').trim();
  if (!q) return null;
  return RULES.find(([, re]) => re.test(q))?.[0] ?? null;
}
