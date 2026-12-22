// A form with one box for all the skills gets the whole list, not the resume's first one. A form that takes a skill to
// a card (it has several, a level beside the name, or a button that adds one) still gets one to a card.
import { lengthLimitOf } from '../answers';
import { matchOption } from '../dictionary';
import type { FillIntent } from '../drivers/types';
import type { Resume } from '../schema';
import { findAddButtons } from './grouping';
import type { Classification, FieldContext } from './types';

/** 技能名称, Skill, Primary skill: words for one. "Skills", "Skill(s)" and "Skill set" ask for all of them. */
const ASKS_FOR_ONE = /技能名|\b(?:skill|tool|technology)\b(?!\s*(?:\(s\)|sets?\b|list\b))/i;
const ADDS_A_SKILL = /技能|skill/i;
const WANTS_COMMAS = /逗号|逗號|comma/i;

/** `page`: how every field of the page was read, to tell a lone box from one of several. */
function isBoxForAll(ctx: FieldContext, cls: Classification, page: readonly Classification[], label: string): boolean {
  if (ctx.group || ASKS_FOR_ONE.test(label)) return false;
  if (page.filter((c) => c.fieldKey === 'skills.name').length > 1 || page.some((c) => c.fieldKey === 'skills.level')) return false;
  if (cls.section === 'skills' && ctx.sectionRoot && findAddButtons(ctx.sectionRoot).length > 0) return false;
  return !findAddButtons(ctx.control.el.ownerDocument.body).some((b) => ADDS_A_SKILL.test(b.textContent ?? ''));
}

/**
 * Every skill for a box that takes them all: written out in a text box, as many whole names as fit, or each one ticked
 * on a list of several, without those it does not offer. Null when the box is for one skill, when the resume holds no
 * more than one, and on a list whose options are not known before it opens: there a driver ticks all or nothing.
 */
export function everySkill(
  ctx: FieldContext,
  cls: Classification,
  page: readonly Classification[],
  resume: Resume,
  label: string,
): { intent: FillIntent; source: string } | null {
  const { control } = ctx;
  let skills = resume.skills.map((s, i) => ({ name: s.name.trim(), source: `skills[${i}].name` })).filter((s) => s.name);
  if (skills.length < 2 || !isBoxForAll(ctx, cls, page, label)) return null;
  const sourceOf = () => skills.map((s) => s.source).join('+');

  if (control.multiple && control.options) {
    const options = control.options;
    const taken = new Set<number>();
    skills = skills.filter((s) => {
      const m = matchOption(null, s.name, options);
      if (m.status !== 'matched' || taken.has(m.index)) return false;
      taken.add(m.index);
      return true;
    });
    if (skills.length === 0) return null;
    return {
      intent: {
        kind: 'multi',
        display: skills.map((s) => s.name).join('、'),
        items: skills.map((s) => ({ query: s.name, match: (o) => matchOption(null, s.name, o) })),
      },
      source: sourceOf(),
    };
  }

  if (control.kind !== 'text' && control.kind !== 'textarea' && control.kind !== 'richtext') return null;
  const zh = resume.locale === 'zh-CN';
  const mark = !zh ? ', ' : ctx.evidence.some((e) => WANTS_COMMAS.test(e.text)) ? '，' : '、';
  const written = () => skills.map((s) => s.name).join(mark);
  const limit = lengthLimitOf(control.el, label);
  while (limit?.unit === 'chars' && skills.length > 0 && [...written()].length > limit.max) skills.pop();
  return skills.length > 0 ? { intent: { kind: 'text', text: written() }, source: sourceOf() } : null;
}
