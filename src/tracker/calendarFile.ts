// A calendar invitation (.ics) as the plain words the invitation reader takes, in this device's own time. Only the
// first entry is read. Pure but for the device's time zone.
import { momentIn } from './zones';

/** Names Outlook writes, for the zones applicants meet most. */
const WINDOWS_ZONES: Record<string, string> = {
  'China Standard Time': 'Asia/Shanghai',
  'Taipei Standard Time': 'Asia/Taipei',
  'Singapore Standard Time': 'Asia/Singapore',
  'Tokyo Standard Time': 'Asia/Tokyo',
  'Korea Standard Time': 'Asia/Seoul',
  'India Standard Time': 'Asia/Kolkata',
  'AUS Eastern Standard Time': 'Australia/Sydney',
  'E. Australia Standard Time': 'Etc/GMT-10',
  'Cen. Australia Standard Time': 'Australia/Adelaide',
  'W. Australia Standard Time': 'Australia/Perth',
  'New Zealand Standard Time': 'Pacific/Auckland',
  'GMT Standard Time': 'Europe/London',
  'W. Europe Standard Time': 'Europe/Berlin',
  'Romance Standard Time': 'Europe/Paris',
  'Eastern Standard Time': 'America/New_York',
  'Central Standard Time': 'America/Chicago',
  'Pacific Standard Time': 'America/Los_Angeles',
};

const pad = (n: number) => String(n).padStart(2, '0');

export const isCalendarText = (text: string): boolean => /^\s*BEGIN:VCALENDAR/i.test(text.replace(/^\uFEFF/, ''));

interface When {
  date: string;
  time: string | null;
  /** The file's own zone, when the time could not be put into this device's. */
  zone: string | null;
}

function readWhen(params: string, value: string): When | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})\d{0,2}(Z?))?$/.exec(value.trim());
  if (!m) return null;
  const date = `${m[1]}-${m[2]}-${m[3]}`;
  if (m[4] === undefined) return { date, time: null, zone: null };
  const [y, mo, d, h, mi] = [m[1], m[2], m[3], m[4], m[5]].map(Number) as [number, number, number, number, number];
  const named = /TZID="?([^";:]+)/i.exec(params)?.[1]?.trim();
  const at = m[6] ? Date.UTC(y, mo - 1, d, h, mi) : named ? momentIn(WINDOWS_ZONES[named] ?? named, y, mo, d, h, mi) : null;
  if (at === null) return { date, time: `${m[4]}:${m[5]}`, zone: named ?? null };
  const local = new Date(at);
  return { date: `${local.getFullYear()}-${pad(local.getMonth() + 1)}-${pad(local.getDate())}`, time: `${pad(local.getHours())}:${pad(local.getMinutes())}`, zone: null };
}

const plain = (text: string): string => text.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1').trim();

/** Null when the file holds no entry that can be read. */
export function calendarToText(ics: string): string | null {
  const lines = ics.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const from = lines.findIndex((l) => /^BEGIN:VEVENT\s*$/i.test(l));
  if (from < 0) return null;
  const found = new Map<string, { params: string; value: string }>();
  let depth = 0;
  for (const line of lines.slice(from + 1)) {
    if (/^END:VEVENT\s*$/i.test(line)) break;
    // An alarm inside the entry has a description of its own.
    if (/^BEGIN:/i.test(line)) depth += 1;
    else if (/^END:/i.test(line)) depth -= 1;
    const m = depth === 0 ? /^([A-Z-]+)((?:;(?:"[^"]*"|[^:"])*)?):(.*)$/i.exec(line) : null;
    if (m && !found.has(m[1]!.toUpperCase())) found.set(m[1]!.toUpperCase(), { params: m[2]!, value: m[3]! });
  }
  const start = found.get('DTSTART');
  const begins = start && readWhen(start.params, start.value);
  if (!begins) return null;
  const end = found.get('DTEND');
  const ends = end ? readWhen(end.params, end.value) : null;
  // DURATION:PT45M, where a file says how long and not until when.
  const long = /^P(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)$/i.exec(found.get('DURATION')?.value.trim() ?? '');
  const [h, mi] = (begins.time ?? '0:0').split(':').map(Number) as [number, number];
  const over = h * 60 + mi + Number(long?.[1] ?? 0) * 60 + Number(long?.[2] ?? 0);
  const last = ends?.time && ends.date === begins.date ? ends.time : long && over > h * 60 + mi && over < 1440 ? `${pad(Math.floor(over / 60))}:${pad(over % 60)}` : null;
  const until = begins.time && last ? ` - ${last}` : '';
  const text = (name: string) => plain(found.get(name)?.value ?? '');
  return [
    text('SUMMARY'),
    `${begins.date}${begins.time ? ` ${begins.time}${until}` : ''}`,
    begins.zone ? `Time zone: ${begins.zone}` : '',
    text('LOCATION') ? `Location: ${text('LOCATION').replace(/\n+/g, ', ')}` : '',
    text('URL'),
    text('DESCRIPTION').slice(0, 8000),
  ]
    .filter(Boolean)
    .join('\n');
}
