// How a row offered to be kept reads: what would be kept, and where. Shared by the cards of the side panel and the phone.
import type { TypedRow } from '../editor/typed';
import type { MessageKey } from '../i18n/zh';

type T = (key: MessageKey, vars?: Record<string, string | number>) => string;

const brief = (text: string): string => ([...text].length > 120 ? `${[...text].slice(0, 120).join('')}…` : text);

export function keptWords({ destination: d, changed }: TypedRow, t: T): string {
  if (changed) return changed.now ? t('taught.instead', { was: brief(changed.was), to: brief(changed.now) }) : t('taught.emptied', { was: brief(changed.was) });
  return d.to === 'resume' || d.to === 'change' ? d.shown : brief(d.answer ?? '');
}

/** Empty where a menu beside the row says it. */
export const keptNote = (row: TypedRow, t: T): string => (row.others?.length ? '' : keptWhere(row, t));

export function keptWhere({ destination: d }: TypedRow, t: T): string {
  switch (d.to) {
    case 'resume':
      return t('typed.toResume', { field: t(d.labelKey as MessageKey) });
    case 'change':
      return t('taught.toChange', { field: t(d.labelKey as MessageKey) });
    case 'taught':
      return t(d.answer === null ? 'taught.toEmpty' : 'taught.toRule');
    case 'site':
      return t('typed.toSite');
    case 'common':
      return t('typed.toCommon');
    default:
      return t('typed.toLibrary');
  }
}
