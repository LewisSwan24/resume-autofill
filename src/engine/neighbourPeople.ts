// 在本公司工作的亲友姓名, 工作部门及职位, 联系方式: the last two are about that friend, not about the applicant or the family
// in the resume, whose jobs would then be said to be with this employer. The resume does not know the friend. Pure.
import type { FieldScores } from './classify';
import type { FieldContext } from './types';

const KIN = '亲友|亲属|亲戚|家属|家人|朋友|熟人';
const HERE = '本公司|我公司|贵公司|我司|贵司|本集团|我行|本行|本单位|公司|集团';
/** The name box, or the question before it, that says the person works for this employer. */
const WORKS_HERE_ZH = new RegExp(`(?:${HERE})(?:内部?)?(?:工作|任职|就职|在职)?的?(?:${KIN})|(?:${KIN}).{0,4}(?:在|就职于|任职于)(?:${HERE})`);
const WORKS_HERE_EN = /\b(?:relatives?|friends?|family members?|acquaintances?)\b.{0,40}\b(?:work(?:s|ing)?|employed|employees?)\b/i;
const ASKS_NAME = /姓名|名字|\bnames?\b/i;

/** Says nothing of whom it asks about. */
const BARE_ZH = /^(?:其|对方)?(?:所在|工作|任职)?(?:部门|单位|职位|职务|岗位|姓名|关系|与本人关系|与您的?关系|电话|手机|手机号|手机号码|联系电话|联系方式|工号|部门(?:及|和|与|、|\/)(?:职位|职务|岗位))$/;
const BARE_EN = /^(?:their |his\/her )?(?:department|team|position|job title|title|role|relationship(?: to you)?|phone|phone number|contact(?: number| details)?|e-?mail|location|office)$/i;

const wordsOf = (ctx: FieldContext): string => (ctx.evidence[0]?.text ?? '').normalize('NFKC').replace(/[\s*:]+$/, '').replace(/^[\s*]+/, '').replace(/\s*[(][^()]*[)]\s*$/, '').trim();

/** A few boxes at most: further down the form is about the applicant again. */
const REACH = 4;

export function settleKinWhoWorkHere(contexts: readonly FieldContext[], scores: FieldScores[]): void {
  contexts.forEach((ctx, i) => {
    const label = wordsOf(ctx);
    if (!ASKS_NAME.test(label) || !(WORKS_HERE_ZH.test(label) || WORKS_HERE_EN.test(label))) return;
    for (let k = i + 1; k <= i + REACH; k += 1) {
      const next = contexts[k];
      if (!next || next.sectionRoot !== ctx.sectionRoot || next.group?.key !== ctx.group?.key || next.group?.index !== ctx.group?.index) return;
      const words = wordsOf(next);
      if (!BARE_ZH.test(words.replace(/\s+/g, '')) && !BARE_EN.test(words)) return;
      scores[k]!.candidates = [];
    }
  });
}
