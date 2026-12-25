// The applicant's contact details as a vCard, the text a phone's camera turns into a new contact: for a recruiter at a
// career fair, with nothing to type. Only what was ticked is in it. Pure.
import { resumeFullName } from '../templates/presets';
import type { Resume } from '../schema';

export const CARD_PARTS = ['phone', 'email', 'wechat', 'headline', 'linkedin', 'github', 'portfolio', 'website', 'city'] as const;
export type CardPart = (typeof CARD_PARTS)[number];

/** Asked for less often, or known to fewer people, so not ticked to start with. */
export const CARD_LATER: ReadonlySet<CardPart> = new Set(['wechat', 'city', 'github', 'website']);

/** What each part would put on the card; a part the resume has nothing for is left out. */
export function cardParts(resume: Resume): { part: CardPart; value: string }[] {
  const { contact, jobIntention, education, work } = resume;
  const now = work.find((w) => w.current && w.position.trim());
  const school = education.find((e) => e.school.trim());
  const values: Record<CardPart, string> = {
    phone: contact.phone.trim() ? `${contact.phone.trim().startsWith('+') ? '' : `${contact.phoneCountryCode.trim()} `}${contact.phone.trim()}`.trim() : '',
    email: contact.email.trim(),
    wechat: contact.wechat.trim(),
    // The job now, else the one wanted, and the school of someone still there.
    headline: [now?.position.trim() || jobIntention.positions.find((p) => p.trim())?.trim() || '', now ? now.company.trim() : school ? [school.school.trim(), school.major.trim()].filter(Boolean).join(' ') : ''].filter(Boolean).join(' · '),
    linkedin: contact.linkedin.trim(),
    github: contact.github.trim(),
    portfolio: contact.portfolio.trim(),
    website: contact.website.trim(),
    city: contact.address.city.trim(),
  };
  return CARD_PARTS.flatMap((part) => (values[part] ? [{ part, value: values[part] }] : []));
}

const esc = (text: string): string => text.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
const linkOf = (text: string): string => (/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`);

export function vCardOf(resume: Resume, chosen: ReadonlySet<CardPart>): string | null {
  const name = resumeFullName(resume);
  if (!name) return null;
  const { familyName, givenName } = resume.basics;
  const has = new Map(cardParts(resume).filter((p) => chosen.has(p.part)).map((p) => [p.part, p.value]));
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `N:${esc(familyName.trim())};${esc(givenName.trim())};;;`, `FN:${esc(name)}`];
  const phone = has.get('phone');
  if (phone) lines.push(`TEL;TYPE=CELL:${phone.replace(/[^\d+]/g, '')}`);
  if (has.has('email')) lines.push(`EMAIL:${esc(has.get('email')!)}`);
  if (has.has('headline')) lines.push(`TITLE:${esc(has.get('headline')!)}`);
  if (has.has('city')) lines.push(`ADR:;;;${esc(has.get('city')!)};;;`);
  for (const part of ['linkedin', 'portfolio', 'github', 'website'] as const) if (has.has(part)) lines.push(`URL:${linkOf(has.get(part)!)}`);
  // No standard line for it that both kinds of phone read, so it is a note.
  if (has.has('wechat')) lines.push(`NOTE:WeChat ${esc(has.get('wechat')!)}`);
  lines.push('END:VCARD');
  return lines.join('\r\n');
}
