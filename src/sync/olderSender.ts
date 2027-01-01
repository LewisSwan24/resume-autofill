// A resume that comes back from a device with an older version of the app lacks the fields that version does not know.
// They were not cleared there, so what this device holds in them stays. Pure.
import type { Resume } from '../schema';

type Fields = Record<string, unknown>;
const isFields = (v: unknown): v is Fields => typeof v === 'object' && v !== null && !Array.isArray(v);

/** What an entry is about, to find it again when neither side gave it an id. */
const NAMED_BY = ['school', 'company', 'organization', 'name', 'title', 'language', 'question'];
const nameOf = (entry: Fields): string => NAMED_BY.map((k) => entry[k]).filter((v) => typeof v === 'string' && v).join('|');

function sameEntry(entry: Fields, among: readonly unknown[]): Fields | undefined {
  const all = among.filter(isFields);
  if (entry.id) return all.find((e) => e.id === entry.id);
  const named = all.filter((e) => nameOf(e) !== '' && nameOf(e) === nameOf(entry));
  return named.length === 1 ? named[0] : undefined;
}

/** `read` is `sent` with every field this version knows; a field in one and not in the other is news to the sender. */
function fill(read: unknown, sent: unknown, mine: unknown): unknown {
  if (Array.isArray(read)) {
    if (!Array.isArray(sent) || !Array.isArray(mine) || sent.length !== read.length) return read;
    return read.map((entry, i) => {
      const own = isFields(entry) ? sameEntry(entry, mine) : undefined;
      return own ? fill(entry, sent[i], own) : entry;
    });
  }
  if (!isFields(read) || !isFields(sent) || !isFields(mine)) return read;
  return Object.fromEntries(Object.entries(read).map(([key, value]) => [key, key in sent ? fill(value, sent[key], mine[key]) : key in mine ? mine[key] : value]));
}

export const keepingWhatTheyLack = (read: Resume, sent: unknown, mine: Resume): Resume => fill(read, sent, mine) as Resume;
