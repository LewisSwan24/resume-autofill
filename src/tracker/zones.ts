// A time said in another place's clock, put into this device's: an interviewer in Shanghai, an applicant in Sydney.
// The zones and their changes of clocks are the device's own; nothing is looked up.
import type { ApplicationEvent } from './schema';

const pad = (n: number): string => String(n).padStart(2, '0');

/** The ones applicants meet most, first in the list. */
export const COMMON_ZONES: readonly { zone: string; zh: string; en: string }[] = [
  { zone: 'Asia/Shanghai', zh: '北京时间', en: 'Beijing time' },
  { zone: 'Asia/Hong_Kong', zh: '香港', en: 'Hong Kong' },
  { zone: 'Asia/Taipei', zh: '台北', en: 'Taipei' },
  { zone: 'Asia/Singapore', zh: '新加坡', en: 'Singapore' },
  { zone: 'Asia/Tokyo', zh: '东京', en: 'Tokyo' },
  { zone: 'Asia/Seoul', zh: '首尔', en: 'Seoul' },
  { zone: 'Asia/Kolkata', zh: '印度', en: 'India' },
  { zone: 'Australia/Sydney', zh: '悉尼、墨尔本、堪培拉', en: 'Sydney, Melbourne, Canberra' },
  { zone: 'Etc/GMT-10', zh: '澳大利亚东部（全年标准时间）', en: 'Eastern Australia, standard time all year' },
  { zone: 'Australia/Adelaide', zh: '阿德莱德', en: 'Adelaide' },
  { zone: 'Australia/Perth', zh: '珀斯', en: 'Perth' },
  { zone: 'Pacific/Auckland', zh: '新西兰', en: 'New Zealand' },
  { zone: 'Europe/London', zh: '伦敦', en: 'London' },
  { zone: 'Europe/Paris', zh: '巴黎、柏林、阿姆斯特丹', en: 'Paris, Berlin, Amsterdam' },
  { zone: 'America/New_York', zh: '纽约、多伦多', en: 'New York, Toronto' },
  { zone: 'America/Chicago', zh: '芝加哥', en: 'Chicago' },
  { zone: 'America/Los_Angeles', zh: '旧金山、西雅图、温哥华', en: 'San Francisco, Seattle, Vancouver' },
  { zone: 'Etc/UTC', zh: 'UTC / GMT', en: 'UTC / GMT' },
];

/** The rest of what this device knows. */
export function otherZones(): string[] {
  const known = new Set(COMMON_ZONES.map((z) => z.zone));
  const list = (Intl as unknown as { supportedValuesOf?: (key: 'timeZone') => string[] }).supportedValuesOf?.('timeZone') ?? [];
  return list.filter((z) => !known.has(z));
}

export const zoneName = (zone: string, language: 'zh' | 'en'): string => COMMON_ZONES.find((z) => z.zone === zone)?.[language] ?? zone.split('/').slice(1).join(' / ').replace(/_/g, ' ');

/** The moment a wall clock in `zone` stands for; null when the zone is not known here. */
export function momentIn(zone: string, y: number, mo: number, d: number, h: number, mi: number): number | null {
  let format: Intl.DateTimeFormat;
  try {
    format = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
  } catch {
    return null;
  }
  const wanted = Date.UTC(y, mo - 1, d, h, mi);
  const shown = (at: number): number => {
    const part = Object.fromEntries(format.formatToParts(at).map((p) => [p.type, Number(p.value)]));
    return Date.UTC(part.year!, part.month! - 1, part.day!, part.hour!, part.minute!);
  };
  let at = wanted;
  // Twice: the first guess can fall on the other side of a change of clocks.
  for (let i = 0; i < 2; i += 1) at += wanted - shown(at);
  return at;
}

/** That place's date and time, on this device's clock. */
export function toLocal(there: { zone: string; date: string; time: string }): { date: string; time: string } | null {
  const [y, mo, d] = there.date.split('-').map(Number);
  const [h, mi] = there.time.split(':').map(Number);
  if ([y, mo, d, h, mi].some((n) => n === undefined || Number.isNaN(n))) return null;
  const at = momentIn(there.zone, y!, mo!, d!, h!, mi!);
  if (at === null) return null;
  const local = new Date(at);
  return { date: `${local.getFullYear()}-${pad(local.getMonth() + 1)}-${pad(local.getDate())}`, time: `${pad(local.getHours())}:${pad(local.getMinutes())}` };
}

const NAMED: readonly [RegExp, string][] = [
  [/北京|beijing|shanghai/i, 'Asia/Shanghai'],
  [/东京|tokyo|\bJST\b/i, 'Asia/Tokyo'],
  [/hong kong|\bHKT\b/i, 'Asia/Hong_Kong'],
  [/singapore|\bSGT\b/i, 'Asia/Singapore'],
  [/\bAEST\b/, 'Etc/GMT-10'],
  [/\bAEDT\b/, 'Etc/GMT-11'],
  [/sydney|melbourne/i, 'Australia/Sydney'],
  [/\bAC[SD]T\b/, 'Australia/Adelaide'],
  [/perth|\bAWST\b/i, 'Australia/Perth'],
  [/\bNZ[SD]T\b/, 'Pacific/Auckland'],
  [/london|\bBST\b/i, 'Europe/London'],
  [/\bCES?T\b/, 'Europe/Paris'],
  [/new york|\bE[SD]T\b/i, 'America/New_York'],
  [/\bP[SD]T\b/, 'America/Los_Angeles'],
];

/** The zone some words stand for. CST is left out: it is said of China and of Chicago. */
export function zoneOf(words: string | null | undefined): string | null {
  if (!words) return null;
  const offset = /(?:GMT|UTC)\s*([+-])\s*(\d{1,2})(?::?00)?(?!\d|:)/i.exec(words);
  if (offset && Number(offset[2]) <= 14) {
    const hours = Number(offset[2]);
    // Etc/GMT zones count the other way round.
    return hours === 0 ? 'Etc/UTC' : `Etc/GMT${offset[1] === '+' ? '-' : '+'}${hours}`;
  }
  if (/^(?:GMT|UTC)$/i.test(words.trim())) return 'Etc/UTC';
  return NAMED.find(([re]) => re.test(words))?.[1] ?? null;
}

/** Said beside the local time: 15:00 there. Null when the clock there is not another one. */
export function thereOf(event: Pick<ApplicationEvent, 'there' | 'date' | 'time'>, language: 'zh' | 'en'): string | null {
  const { there } = event;
  if (!there || (there.date === event.date && there.time === event.time)) return null;
  return `${there.date === event.date ? '' : `${there.date.slice(5)} `}${there.time} ${zoneName(there.zone, language)}`;
}
