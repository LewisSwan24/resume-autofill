// A right to work holds in one country. "Are you authorized to work in the United States?" is not answered by a visa for
// Australia, so a question that names another country than the one the resume's rights are for is left to the applicant,
// unless they are a citizen there. Pure.
import { countriesNamed, countryName } from '../dictionary/countries';
import type { Resume } from '../schema';
import type { FieldKey } from '../schema/fieldKeys';

const ABOUT_RIGHTS: ReadonlySet<FieldKey> = new Set([
  'workRights.hasFullWorkRights', 'workRights.requiresSponsorship', 'workRights.status', 'workRights.citizen', 'workRights.citizenOrResident', 'workRights.visaType', 'workRights.visaExpiry',
]);

type Person = Pick<Resume, 'locale' | 'basics' | 'contact' | 'workRights'>;

/** The country the resume's rights are for; null when it cannot be told. */
export function rightsCountry(resume: Person): string | null {
  const home = countryName(resume.contact.address.country);
  const nationality = countryName(resume.basics.nationality);
  const { status } = resume.workRights;
  if (status === 'citizen') return nationality ?? home ?? (resume.locale === 'en-AU' ? 'Australia' : null);
  if (status === 'permanent_resident') return home ?? (resume.locale === 'en-AU' ? 'Australia' : null);
  // Someone at home in their own country who notes a visa is writing about the one these questions were made for.
  return home && home !== nationality && home !== 'China' ? home : 'Australia';
}

/** "The country where this job is based": which one that is, the question does not say. */
const UNNAMED = /\b(?:the|that|this) country (?:where|in which|of (?:this|the)|for which|you are applying)|\bcountry (?:this|the) (?:job|role|position)\b/i;

export type OtherCountry = { answer: boolean } | 'leave' | null;

/**
 * "Will you require sponsorship?" right after "Are you authorized to work in the United States?" is about that country too:
 * the question the page asked last before this one that names a country, or failing that the next one that does.
 */
export function rightsAskedNear(asked: readonly { key: FieldKey | null; label: string }[], at: number): string | null {
  const own = asked[at];
  if (!own?.key || !ABOUT_RIGHTS.has(own.key) || countriesNamed(own.label).length > 0) return null;
  const names = (q: { key: FieldKey | null; label: string } | undefined): boolean => !!q?.key && ABOUT_RIGHTS.has(q.key) && countriesNamed(q.label).length > 0;
  for (let i = at - 1; i >= 0; i--) if (names(asked[i])) return asked[i]!.label;
  return asked.slice(at + 1).find(names)?.label ?? null;
}

/** null: the question is about the resume's own country, or names none. `near`: the question beside it that names one. */
export function askedOfOtherCountry(key: FieldKey, question: string, resume: Person, near?: string): OtherCountry {
  if (!ABOUT_RIGHTS.has(key)) return null;
  const said = countriesNamed(question);
  const asked = said.length === 0 && near ? countriesNamed(near) : said;
  if (asked.length === 0) return UNNAMED.test(question) ? 'leave' : null;
  const own = rightsCountry(resume);
  if (own === null) return 'leave';
  // "An Australian or New Zealand citizen" names the applicant's own among others.
  if (asked.includes(own)) return null;
  const nationality = countryName(resume.basics.nationality);
  if (asked.length === 1 && nationality === asked[0]) {
    if (key === 'workRights.requiresSponsorship') return { answer: false };
    if (key === 'workRights.hasFullWorkRights' || key === 'workRights.citizen' || key === 'workRights.citizenOrResident') return { answer: true };
  }
  return 'leave';
}
