// The names one country goes by on lists: its short and formal names, Chinese name, and the word for its people. For
// picking an option only; ./places.ts has the few whose addresses are read. Pure data.
import { normalizeLabel } from './normalize';

/** English | Chinese | other names | the word for its people. */
const ROWS = `
Australia|澳大利亚|澳洲,Commonwealth of Australia,AU,AUS|Australian
New Zealand|新西兰|Aotearoa New Zealand,NZ,NZL|New Zealander
China|中国|中华人民共和国,People's Republic of China,PRC,P.R. China,PR China,China (PRC),China PR,CN,CHN|Chinese
Japan|日本|JP,JPN|Japanese
South Korea|韩国|Korea Republic of,Republic of Korea,Korea (South),Korea South,大韩民国,KR,KOR|South Korean
North Korea|朝鲜|Korea Democratic People's Republic of,Democratic People's Republic of Korea,KP,PRK|North Korean
India|印度|Republic of India,IN,IND|Indian
Pakistan|巴基斯坦|Islamic Republic of Pakistan,PK,PAK|Pakistani
Bangladesh|孟加拉国|BD,BGD|Bangladeshi
Sri Lanka|斯里兰卡|LK,LKA|Sri Lankan
Nepal|尼泊尔|NP,NPL|Nepalese,Nepali
Singapore|新加坡|Republic of Singapore,SG,SGP|Singaporean
Malaysia|马来西亚|MY,MYS|Malaysian
Indonesia|印度尼西亚|印尼,Republic of Indonesia,ID,IDN|Indonesian
Thailand|泰国|Kingdom of Thailand,TH,THA|Thai
Vietnam|越南|Viet Nam,Socialist Republic of Vietnam,VN,VNM|Vietnamese
Philippines|菲律宾|The Philippines,Republic of the Philippines,PH,PHL|Filipino
Cambodia|柬埔寨|KH,KHM|Cambodian
Myanmar|缅甸|Burma,Myanmar (Burma),MM,MMR|Burmese
Mongolia|蒙古|蒙古国,MN,MNG|Mongolian
Kazakhstan|哈萨克斯坦|KZ,KAZ|Kazakhstani,Kazakh
United States|美国|United States of America,The United States,USA,US,U.S.,U.S.A.,美利坚合众国|American
Canada|加拿大|CA,CAN|Canadian
Mexico|墨西哥|MX,MEX|Mexican
Brazil|巴西|BR,BRA|Brazilian
Argentina|阿根廷|AR,ARG|Argentine,Argentinian
Chile|智利|CL,CHL|Chilean
Colombia|哥伦比亚|CO,COL|Colombian
United Kingdom|英国|United Kingdom of Great Britain and Northern Ireland,The United Kingdom,Great Britain,UK,U.K.,GB,GBR|British
Ireland|爱尔兰|Republic of Ireland,IE,IRL|Irish
France|法国|French Republic,FR,FRA|French
Germany|德国|Federal Republic of Germany,DE,DEU|German
Italy|意大利|IT,ITA|Italian
Spain|西班牙|ES,ESP|Spanish
Portugal|葡萄牙|PT,PRT|Portuguese
Netherlands|荷兰|The Netherlands,Kingdom of the Netherlands,NL,NLD|Dutch
Belgium|比利时|BE,BEL|Belgian
Switzerland|瑞士|CH,CHE|Swiss
Austria|奥地利|AT,AUT|Austrian
Sweden|瑞典|SE,SWE|Swedish
Norway|挪威|NO,NOR|Norwegian
Denmark|丹麦|DK,DNK|Danish
Finland|芬兰|FI,FIN|Finnish
Poland|波兰|PL,POL|Polish
Czech Republic|捷克|Czechia,CZ,CZE|Czech
Hungary|匈牙利|HU,HUN|Hungarian
Greece|希腊|GR,GRC|Greek
Russia|俄罗斯|Russian Federation,俄罗斯联邦,RU,RUS|Russian
Ukraine|乌克兰|UA,UKR|Ukrainian
Turkey|土耳其|Türkiye,Turkiye,TR,TUR|Turkish
Israel|以色列|IL,ISR|Israeli
Saudi Arabia|沙特阿拉伯|Kingdom of Saudi Arabia,沙特,SA,SAU|Saudi,Saudi Arabian
United Arab Emirates|阿联酋|UAE,阿拉伯联合酋长国,AE,ARE|Emirati
Iran|伊朗|Iran Islamic Republic of,Islamic Republic of Iran,IR,IRN|Iranian
Iraq|伊拉克|IQ,IRQ|Iraqi
Egypt|埃及|EG,EGY|Egyptian
South Africa|南非|Republic of South Africa,ZA,ZAF|South African
Nigeria|尼日利亚|NG,NGA|Nigerian
Kenya|肯尼亚|KE,KEN|Kenyan
Ghana|加纳|GH,GHA|Ghanaian
Fiji|斐济|FJ,FJI|Fijian
Papua New Guinea|巴布亚新几内亚|PG,PNG|Papua New Guinean
`;

const keyOf = (name: string): string =>
  normalizeLabel(name.normalize('NFKC').replace(/^the\s+/i, '').replace(/['’.,()]/g, ' ')).replace(/\s+/g, ' ').trim();

interface Country {
  /** Its short English name. */
  name: string;
  /** Finds it in a sentence, by any name long enough or in capitals. */
  inText: RegExp;
  names: ReadonlySet<string>;
  people: ReadonlySet<string>;
}
const COUNTRIES: readonly Country[] = ROWS.trim()
  .split('\n')
  .map((row) => {
    const [en = '', zh = '', more = '', people = ''] = row.split('|');
    const written = [en, ...more.split(',')].filter((n) => /^[A-Za-z]/.test(n) && (n.length > 3 || /^(?:USA|U\.S\.|U\.K\.|UK|US|UAE|PRC)$/.test(n)));
    const chinese = [zh, ...more.split(',')].filter((n) => /^\p{Script=Han}{2,}$/u.test(n));
    const escaped = (n: string): string => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // "US" and "us" are two words: only the capitals name a country.
    const inText = new RegExp([...written.map((n) => `(?<![\\p{L}.])${escaped(n)}(?![\\p{L}])`), ...people.split(',').filter((p) => /^\p{Lu}/u.test(p)).map((p) => `(?<!\\p{L})${p}(?=\\s+(?:citizen|permanent|work|visa|resident))`), ...chinese.map(escaped)].join('|'), 'u');
    return { name: en, inText, names: new Set([en, zh, ...more.split(',')].map(keyOf)), people: new Set(people.split(',').map(keyOf)) };
  });

const countryOf = (name: string): Country | undefined => {
  const key = keyOf(name);
  // Two or three letters on a resume may be anything; on a list of countries they are a code.
  return key.length < 2 ? undefined : COUNTRIES.find((c) => c.names.has(key) || c.people.has(key));
};

/** The short English name of a country by any of its names, or null. */
export const countryName = (name: string): string | null => (name.trim() ? (countryOf(name)?.name ?? null) : null);

/** The countries a sentence names, each by its short English name. */
export const countriesNamed = (text: string): string[] => COUNTRIES.filter((c) => c.inText.test(text)).map((c) => c.name);

/** Where on the list the country is, under any of its names; -1 when it is not there or there twice. */
export function countryAt(name: string, labels: readonly string[], asksPeople: boolean): number {
  const country = countryOf(name);
  if (!country) return -1;
  const says = (part: string): boolean => {
    const key = keyOf(part);
    return country.names.has(key) || (asksPeople && country.people.has(key));
  };
  const hits = labels.flatMap((label, i) => {
    // 中国 China, "CN - China", "Australia (Australian)": every part has to be a name of it.
    const parts = says(label) ? [label] : label.split(/\s*(?:[-–—/|()（）:：]|(?<=\p{Script=Han})\s+(?=[A-Za-z]))\s*/u).filter((p) => /[\p{L}\p{N}]/u.test(p));
    return parts.length > 0 && parts.every(says) ? [i] : [];
  });
  return hits.length === 1 ? hits[0]! : -1;
}

/** The country a calling code belongs to first, where smaller places share it. +1 and +7 are left open. */
export const MAIN_OF_CODE: Readonly<Record<string, string>> = { 61: 'Australia', 44: 'United Kingdom', 39: 'Italy', 47: 'Norway', 64: 'New Zealand', 358: 'Finland' };
