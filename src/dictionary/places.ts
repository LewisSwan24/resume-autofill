// Other spellings of countries and states, for reading the results of a place search. Search services
// write "Brisbane, Queensland, AUS" for an address a person wrote as "Brisbane, QLD, Australia".

import { toSimplified } from './normalize';

const HAN = /\p{Script=Han}/u;

const COUNTRIES: readonly (readonly string[])[] = [
  ['Australia', 'AUS', 'AU', '澳大利亚', '澳洲'],
  ['New Zealand', 'NZL', 'NZ', '新西兰'],
  ['United States', 'United States of America', 'USA', 'US', '美国'],
  ['United Kingdom', 'GBR', 'UK', '英国'],
  ['Canada', 'CAN', '加拿大'],
  ['China', 'CHN', 'PRC', 'P.R. China', "People's Republic of China", '中国', '中华人民共和国', '中国大陆'],
  ['Singapore', 'SGP', '新加坡'],
  ['Hong Kong', 'HKG', 'Hong Kong SAR', '香港', '中国香港'],
  ['India', 'IND', '印度'],
];

// Chinese names in simplified characters: text is simplified before it is compared. Both the mainland and the
// Taiwan spellings, since a search service writes in the browser's language.
const STATES: readonly (readonly string[])[] = [
  ['QLD', 'Queensland', '昆士兰州'],
  ['NSW', 'New South Wales', '新南威尔士州', '新南威尔斯州'],
  ['VIC', 'Victoria', '维多利亚州'],
  ['TAS', 'Tasmania', '塔斯马尼亚州', '塔斯曼尼亚州'],
  ['SA', 'South Australia', '南澳大利亚州', '南澳州'],
  ['WA', 'Western Australia', '西澳大利亚州', '西澳州'],
  ['NT', 'Northern Territory', '北领地', '北部地方'],
  ['ACT', 'Australian Capital Territory', '澳大利亚首都特区', '澳大利亚首都领地', '首都领地'],
];

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();
const groupOf = (groups: readonly (readonly string[])[], name: string): readonly string[] | undefined =>
  groups.find((g) => g.some((n) => same(n, name)));

/** The state table is Australian: WA in another country is something else. */
const usesStateTable = (country: string): boolean => !country.trim() || groupOf(COUNTRIES, country)?.[0] === 'Australia';

const ASKS_IN_COUNTRY = /^(?:(?:are|do) you\s+)?(?:(?:currently|presently|now)\s+)?(?:located|based|living|residing|reside|live)\s+in\s+(?:the\s+)?([\p{L} ]{2,40}?)[\s?？*]*$/iu;
const ASKS_IN_COUNTRY_ZH = /^(?:请问)?(?:您|你)?(?:目前|现在|当前)?(?:是否)?(?:在|位于|居住在|身在)([\p{Script=Han}]{2,8}?)(?:境内)?(?:吗)?[\s?？*]*$/u;

/**
 * The country a yes-or-no question asks about, when the question asks nothing else: "Are you located in Australia?".
 * The whole question has to fit: "Do you need a visa to live in Australia?" and "Is your referee based in Australia?"
 * end the same way and ask something else. Only a country known by name.
 */
export function countryAskedAbout(question: string): string | null {
  const asked = toSimplified(question);
  const named = (ASKS_IN_COUNTRY.exec(asked) ?? ASKS_IN_COUNTRY_ZH.exec(asked))?.[1];
  return named ? (groupOf(COUNTRIES, named)?.[0] ?? null) : null;
}

/** Whether an address in `home` answers that yes. Null when `home` is empty or not known by name either. */
export function livesInCountry(home: string, asked: string): boolean | null {
  const mine = groupOf(COUNTRIES, home);
  return mine ? mine[0] === asked : null;
}

/** Every way of writing this country or state, the given one first. */
export function placeSpellings(name: string, homeCountry = ''): string[] {
  const group = groupOf(COUNTRIES, name) ?? (usesStateTable(homeCountry) ? groupOf(STATES, name) : undefined) ?? [];
  return [name, ...group.filter((n) => !same(n, name))];
}

const CAPITALS: Record<string, string> = {
  sydney: 'NSW', melbourne: 'VIC', brisbane: 'QLD', perth: 'WA', adelaide: 'SA', hobart: 'TAS', darwin: 'NT', canberra: 'ACT',
};

/** "Sydney, NSW" and "Sydney NSW, Australia" for Sydney. Other cities share a name across states and countries. */
export function capitalWithState(city: string, label: string): boolean {
  const state = CAPITALS[city.trim().toLowerCase()];
  if (!state || !label.trim().toLowerCase().startsWith(city.trim().toLowerCase())) return false;
  const rest = label.trim().slice(city.trim().length).split(/[,()]+/).map((p) => p.trim()).filter(Boolean);
  return rest.length > 0 && rest.every((p) => groupOf(STATES, p)?.[0] === state || groupOf(COUNTRIES, p)?.[0] === 'Australia');
}

/** Whether a label is nothing but these names of one place: 中国 (China), "SA - South Australia". */
export function isOnlyOf(label: string, spellings: readonly string[]): boolean {
  let left = toSimplified(label.normalize('NFKC'));
  let found = false;
  for (const name of [...spellings].sort((a, b) => b.length - a.length)) {
    const named = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(HAN.test(name) ? named : `(?<!\\p{L})${named}(?!\\p{L})`, 'giu');
    if (left.search(re) >= 0) found = true;
    left = left.replace(re, ' ');
  }
  return found && !/[\p{L}\p{N}]/u.test(left);
}

/** The same for a country, by all its names. 中国大陆 says more than 中国 on a list that goes on to 中国香港. */
export const isOnlyCountry = (name: string, label: string): boolean => {
  const names = groupOf(COUNTRIES, name)?.filter((n) => !n.endsWith('大陆') || same(n, name));
  return !!names && isOnlyOf(label, names);
};

/**
 * A school's label without the country beside its name: 诺丁汉大学（英国）, 英国-诺丁汉大学. Only the country given; with none
 * given, any known one but China, where the same name may be a joint school.
 */
export function withoutCountry(label: string, country = ''): string {
  const names = country.trim() ? placeSpellings(country) : COUNTRIES.filter((g) => g[0] !== 'China').flat();
  const any = [...names].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  return label
    .normalize('NFKC')
    .trim()
    .replace(new RegExp(`^[([]?(?:${any})[)\\]]?\\s*[\\-–—·:/]\\s*`, 'i'), '')
    .replace(new RegExp(`\\s*(?:[([]\\s*(?:${any})\\s*[)\\]]|[,\\-–—·/]\\s*(?:${any}))$`, 'i'), '');
}

/**
 * Whether `text` names a place spelled `spelling`, as a word of its own. Chinese runs its words together
 * ("澳大利亞首都特區澳洲"), so a Chinese spelling only has to be in the text, in either script.
 */
export function namesPlace(text: string, spelling: string): boolean {
  if (HAN.test(spelling)) return toSimplified(text).includes(toSimplified(spelling));
  const escaped = spelling.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[^\\p{L}])${escaped}(?:$|[^\\p{L}])`, 'iu').test(text);
}

/** Short forms count in capitals only, so a word that happens to spell one does not. */
function saysState(text: string, state: string): boolean {
  if (HAN.test(state)) return namesPlace(text, state);
  const flags = state === state.toUpperCase() ? 'u' : 'iu';
  return new RegExp(`(?:^|[^\\p{L}])${state}(?:$|[^\\p{L}])`, flags).test(text);
}

/** True when `text` (a result without its place name) names a known state other than `home`. */
export function namesOtherState(text: string, home: string, homeCountry = ''): boolean {
  if (!usesStateTable(homeCountry)) return false;
  const mine = groupOf(STATES, home);
  return !!mine && STATES.some((group) => group !== mine && group.some((state) => saysState(text, state)));
}

/** True when a result ends in a country that is known not to be `home`. */
export function isInOtherCountry(label: string, home: string): boolean {
  const mine = groupOf(COUNTRIES, home);
  // "Sydney, New South Wales, 2000": a postcode at the end says nothing about the country.
  const parts = label.split(',').filter((part) => !/^\s*\d+\s*$/.test(part));
  const last = parts[parts.length - 1] ?? '';
  const theirs = groupOf(COUNTRIES, last);
  if (mine && theirs) return mine !== theirs;
  // "Adelaide, SA, South Africa": three parts end in a country, known here or not. Only home or one of its states will do.
  if (!mine || parts.length < 3) return false;
  return !(mine[0] === 'Australia' && STATES.some((group) => group.some((state) => saysState(last, state))));
}
