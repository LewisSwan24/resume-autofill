// A job's condition in the words of the page: 本科及以上, 3 年以上经验.
import { dayName, type Weekday } from '../editor/week';
import { enumLabel } from '../editor/enumLabels';
import type { MessageKey, MessageParams } from '../i18n';
import type { Condition } from '../tailor/conditions';

/** sat,sun: Saturday, Sunday. */
export const dayList = (codes: string, language: 'zh' | 'en'): string =>
  codes
    .split(',')
    .filter(Boolean)
    .map((d) => dayName(d as Weekday, language))
    .join(language === 'zh' ? '、' : ', ');

export function askedText(c: Condition, t: (key: MessageKey, params?: MessageParams) => string, language: 'zh' | 'en'): string {
  switch (c.kind) {
    case 'degree':
      return t('asks.degree', { degree: enumLabel('degree', c.asked, language) });
    case 'graduation':
      return t('asks.graduation', { when: c.asked });
    case 'years':
      return t('asks.experience', { n: c.asked });
    case 'party':
      return enumLabel('politicalStatus', c.asked, language);
    case 'workRights':
      return t(c.asked === 'resident' ? 'asks.resident' : 'asks.rights');
    case 'major':
      return t('asks.major', { names: c.asked });
    case 'school':
      return t('asks.school', { names: c.asked });
    case 'gpa':
      return t('asks.gpa', { n: c.asked });
    case 'average':
      return t('asks.average', { n: c.asked });
    case 'ranking':
      return t('asks.ranking', { n: c.asked });
    case 'days':
      return t('asks.days', { n: c.asked });
    case 'length':
      return t('asks.length', { n: c.asked });
    case 'language':
      return t('asks.language', { name: c.asked });
    case 'sponsorship':
      return t('asks.sponsorship');
    case 'arrangement':
      return t(`options.field.${c.asked}` as MessageKey);
    case 'when':
      return c.asked === 'evening' ? t('asks.evening') : t('asks.when', { days: dayList(c.asked, language) });
    case 'age':
      return t('asks.age', { n: c.asked });
    case 'clearance':
      return t('asks.clearance');
    default:
      return c.asked;
  }
}
