// An e-mail saved as a file (.eml, RFC 5322 with MIME parts) as the plain words the invitation reader takes. Pictures
// and attachments are passed over; a calendar entry that came with it says the time better than the words do. Pure.
import { calendarToText, isCalendarText } from './calendarFile';

export interface SavedMail {
  subject: string;
  from: string;
  /** The day it was sent, YYYY-MM-DD on the sender's clock; "tomorrow" in it counts from there. Null when not said. */
  sent: string | null;
  text: string;
  /** The first text/calendar part, as it was written. */
  calendar: string | null;
}

/** More of a file than this holds pictures, and no more words. */
export const MAIL_MAX_BYTES = 12_000_000;
const MAX_TEXT = 20_000;
const MAX_DEPTH = 6;
const MAX_PARTS = 60;

/** One character a byte, so that offsets and boundaries stay as they are in the file. */
function binaryOf(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 8192) out += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return out;
}
const bytesOf = (binary: string): Uint8Array<ArrayBuffer> => Uint8Array.from(binary, (c) => c.charCodeAt(0) & 0xff);

function decoded(binary: string, charset: string): string {
  const name = charset.trim().toLowerCase().replace(/^["']|["']$/g, '');
  const known = /^(?:gb2312|gbk|gb_2312-80|x-gbk|cp936)$/.test(name) ? 'gb18030' : /^(?:|us-ascii|ascii|default|unknown.*)$/.test(name) ? 'utf-8' : name;
  try {
    return new TextDecoder(known).decode(bytesOf(binary));
  } catch {
    return new TextDecoder('utf-8').decode(bytesOf(binary));
  }
}

const fromHex = (s: string): string => s.replace(/=([0-9A-Fa-f]{2})/g, (_all, hex: string) => String.fromCharCode(parseInt(hex, 16)));
function fromBase64(s: string): string {
  try {
    return atob(s.replace(/[^A-Za-z0-9+/]/g, ''));
  } catch {
    return '';
  }
}

/** =?utf-8?B?5p2O?= in a subject or a name. */
const headerWords = (raw: string): string =>
  raw
    // Two encoded words in a row are one: the space between them is not part of it.
    .replace(/(=\?[^?\s]+\?[BbQq]\?[^?]*\?=)\s+(?==\?)/g, '$1')
    .replace(/=\?([^?\s*]+)(?:\*[^?]*)?\?([BbQq])\?([^?]*)\?=/g, (_all, charset: string, how: string, body: string) =>
      decoded(/b/i.test(how) ? fromBase64(body) : fromHex(body.replace(/_/g, ' ')), charset),
    );

interface Part {
  headers: Map<string, string>;
  body: string;
}

function partOf(raw: string): Part {
  const gap = /\r?\n\r?\n/.exec(raw);
  const head = gap ? raw.slice(0, gap.index) : raw;
  const headers = new Map<string, string>();
  for (const line of head.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) {
    const m = /^([!-9;-~]+):\s*(.*)$/.exec(line);
    if (m && !headers.has(m[1]!.toLowerCase())) headers.set(m[1]!.toLowerCase(), m[2]!);
  }
  return { headers, body: gap ? raw.slice(gap.index + gap[0].length) : '' };
}

const param = (value: string, name: string): string => new RegExp(`;\\s*${name}\\s*=\\s*(?:"([^"]*)"|([^;\\s]+))`, 'i').exec(value)?.slice(1).find(Boolean) ?? '';

const ENTITIES: Readonly<Record<string, string>> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", ndash: '–', mdash: '—', hellip: '…', middot: '·', bull: '•', ensp: ' ', emsp: ' ', copy: '©' };

/** The words of a page, a line for each block of it. */
function wordsOfHtml(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(style|script|head|title)\b[\s\S]*?<\/\1\s*>/gi, '')
    // The address behind "click here" is what the applicant needs.
    .replace(/<a\b[^>]*?\bhref\s*=\s*"(https?:[^"]{4,500})"[^>]*>([\s\S]*?)<\/a\s*>/gi, (_all, href: string, inner: string) => (/https?:/i.test(inner) ? inner : `${inner} ${href} `))
    .replace(/\s+/g, ' ')
    .replace(/<(?:br|\/p|\/div|\/tr|\/li|\/h[1-6]|\/table)\b[^>]*>/gi, '\n')
    .replace(/<\/t[dh]\b[^>]*>/gi, ' ')
    .replace(/<[^>]{0,2000}>/g, '')
    .replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]{2,8}));/gi, (all, dec: string | undefined, hex: string | undefined, name: string | undefined) => {
      if (name) return ENTITIES[name.toLowerCase()] ?? all;
      const code = dec ? Number(dec) : parseInt(hex!, 16);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    });
}

const tidy = (text: string): string =>
  text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.replace(/[ \t\u00a0]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

/** A file that starts with the lines of a letter's head. */
export function isMail(bytes: Uint8Array): boolean {
  const top = binaryOf(bytes.subarray(0, 16_000));
  return /^(?:From |[!-9;-~]+:)/.test(top) && /^(?:From|Subject|Received|Return-Path):/im.test(top) && /^(?:MIME-Version|Date|Message-ID|To):/im.test(top);
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function dayOf(date: string): string | null {
  const m = /(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4})/.exec(date);
  const month = m ? MONTHS.indexOf(m[2]!.toLowerCase()) + 1 : 0;
  return m && month > 0 ? `${m[3]}-${String(month).padStart(2, '0')}-${m[1]!.padStart(2, '0')}` : null;
}

/** Null for a file that is no e-mail, or that is too large. */
export function readMail(bytes: Uint8Array): SavedMail | null {
  if (bytes.length > MAIL_MAX_BYTES || !isMail(bytes)) return null;
  const root = partOf(binaryOf(bytes));
  const found: { plain: string; html: string; calendar: string | null } = { plain: '', html: '', calendar: null };
  let seen = 0;
  const walk = ({ headers, body }: Part, depth: number): void => {
    seen += 1;
    if (depth > MAX_DEPTH || seen > MAX_PARTS) return;
    const type = headers.get('content-type') ?? 'text/plain';
    if (/^\s*multipart\//i.test(type)) {
      const boundary = param(type, 'boundary');
      if (!boundary) return;
      const inside = `\n${body}`.split(new RegExp(`\\r?\\n--${boundary.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
      for (const piece of inside.slice(1)) {
        // "--" after the last boundary closes it.
        if (piece.startsWith('--')) break;
        walk(partOf(piece.replace(/^[ \t]*\r?\n/, '')), depth + 1);
      }
      return;
    }
    if (/^\s*message\/rfc822/i.test(type)) {
      // Forwarded as an attachment: the letter inside is the one that matters.
      walk(partOf(body), depth + 1);
      return;
    }
    const isCalendar = /^\s*text\/calendar/i.test(type) || /\.ics\b/i.test(param(type, 'name'));
    if (!isCalendar && (!/^\s*text\/(?:plain|html)/i.test(type) || /^\s*attachment/i.test(headers.get('content-disposition') ?? ''))) return;
    const how = (headers.get('content-transfer-encoding') ?? '').trim().toLowerCase();
    const raw = how === 'base64' ? fromBase64(body) : how === 'quoted-printable' ? fromHex(body.replace(/=[ \t]*\r?\n/g, '')) : body;
    const text = decoded(raw, param(type, 'charset'));
    if (isCalendar) found.calendar ??= text;
    else if (/html/i.test(type)) found.html ||= wordsOfHtml(text);
    else found.plain ||= text;
  };
  walk(root, 0);
  // A plain part that only says the letter cannot be shown gives way to the page.
  const plain = tidy(found.plain);
  const html = tidy(found.html);
  return {
    subject: headerWords(root.headers.get('subject') ?? '').trim(),
    from: headerWords(root.headers.get('from') ?? '').replace(/"/g, '').trim(),
    sent: dayOf(root.headers.get('date') ?? ''),
    text: (plain.length >= 40 || plain.length >= html.length ? plain : html).slice(0, MAX_TEXT),
    calendar: found.calendar,
  };
}

/** What goes into the box for a pasted message. */
export function mailToText(mail: SavedMail): string {
  const entry = mail.calendar ? calendarToText(mail.calendar) : null;
  return [mail.subject, mail.from, '', entry ?? mail.text].filter((l, i) => l !== '' || i === 2).join('\n').trim().slice(0, MAX_TEXT);
}

/** A saved e-mail or a calendar file, by what is in it; null for any other file. */
export function invitationFile(bytes: Uint8Array): { text: string; sent: string | null } | null {
  const mail = readMail(bytes);
  if (mail) {
    const text = mailToText(mail);
    return text ? { text, sent: mail.sent } : null;
  }
  const words = new TextDecoder().decode(bytes.subarray(0, 1_000_000));
  return isCalendarText(words) && calendarToText(words) !== null ? { text: words, sent: null } : null;
}
