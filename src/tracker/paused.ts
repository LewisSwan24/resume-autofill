// A form left half done: the page it was left on and the questions still open there, never an answer. Kept only when the
// person asks, for thirty days at most, and gone once the application is sent. Pure.
import type { FieldReport } from '../engine/types';
import { askKey } from '../library/askKey';
import { pageKey } from './pageKey';
import { recordOfPage } from './related';
import { PAUSED_LABEL_MAX, PAUSED_OPEN_MAX, PAUSED_SECTIONS_MAX, type ApplicationRecord, type Paused } from './schema';
import { isKept } from './sent';

/** What lets someone in, or says who they are, has no place in an address that is kept. */
const PASS = /token|session|^sid$|auth|ticket|secret|sign|passw|^code$|^key$|otp|jwt|e?mail|phone|mobile/i;

/** A list of name=value pieces without the ones that let someone in. */
const withoutPass = (text: string): string =>
  text
    .split('&')
    .filter((piece) => !(piece.includes('=') && [...new URLSearchParams(piece).keys()].some((k) => PASS.test(k))))
    .join('&');

export function addressToKeep(url: string): string | null {
  if (!URL.canParse(url)) return null;
  const at = new URL(url);
  if (at.protocol !== 'https:' && at.protocol !== 'http:') return null;
  at.username = '';
  at.password = '';
  for (const key of [...at.searchParams.keys()]) if (PASS.test(key)) at.searchParams.delete(key);
  at.pathname = at.pathname.replace(/;[^/;=]*=[^/;]*/g, (part) => (PASS.test(part.split('=')[0]!) ? '' : part));
  // Behind the # as well: "#access_token=…", "#/apply?ticket=…", "#/apply&token=…".
  const [front = '', ...rest] = at.hash.slice(1).split('?');
  at.hash = [withoutPass(front), withoutPass(rest.join('?'))].filter(Boolean).join('?');
  return at.href.length <= 2048 ? at.href : null;
}

/** The rows whose boxes may still be empty, worth reading back. */
export const rowsLeft = (fields: readonly FieldReport[]): FieldReport[] => fields.filter((f) => !f.fieldId.startsWith('section:') && f.outcome !== 'no_control' && isKept(f.label, f.fieldKey));

/** `values`: what the boxes hold now, the empty ones as well; a box that did not answer is not said to be empty. */
export function pausedAt(input: { url: string; fields: readonly FieldReport[]; values: readonly { frameId: number; fieldId: string; value: string }[]; page: number; now: number }): Paused | null {
  const url = addressToKeep(input.url);
  if (!url) return null;
  const empty = new Set(input.values.filter((v) => !v.value.trim()).map((v) => `${v.frameId}:${v.fieldId}`));
  const labels = new Map<string, string>();
  for (const f of rowsLeft(input.fields)) if (empty.has(`${f.frameId ?? 0}:${f.fieldId}`) && !labels.has(askKey(f.label))) labels.set(askKey(f.label), f.label.replace(/\s+/g, ' ').replace(/^[*＊\s]+|[*＊:：\s]+$/g, '').trim().slice(0, PAUSED_LABEL_MAX));
  const all = [...labels.values()].filter(Boolean);
  const sections = [...new Set(input.fields.flatMap((f) => (f.section && f.section !== 'other' ? [f.section as string] : [])))].slice(0, PAUSED_SECTIONS_MAX);
  return { at: input.now, url, page: Math.min(99, Math.max(1, Math.floor(input.page))), sections, open: all.slice(0, PAUSED_OPEN_MAX), more: Math.max(0, all.length - PAUSED_OPEN_MAX) };
}

type Left = ApplicationRecord & { paused: Paused };
export const isLeft = (r: ApplicationRecord): r is Left => r.paused !== undefined;

/** All of them, the one with the nearest deadline first, then the one left last. */
export const leftUndone = (records: readonly ApplicationRecord[]): Left[] =>
  records.filter(isLeft).sort((a, b) => (a.deadline?.date ?? '9999').localeCompare(b.deadline?.date ?? '9999') || b.paused.at - a.paused.at);

/** The one this page belongs to. Two on one site and neither with this address: nothing says which. */
export function leftHere(records: readonly ApplicationRecord[], url: string): Left | null {
  const own = recordOfPage(records, url);
  if (own) return isLeft(own) ? own : null;
  const left = records.filter(isLeft);
  const exact = left.find((r) => pageKey(r.paused.url) === pageKey(url));
  if (exact) return exact;
  if (!URL.canParse(url)) return null;
  const { host } = new URL(url);
  const same = left.filter((r) => r.host === host || new URL(r.paused.url).host === host);
  return same.length === 1 ? same[0]! : null;
}
