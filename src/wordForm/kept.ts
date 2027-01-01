// A form file half filled in, kept so that closing the page does not lose it. Off until the person says so for this very form;
// on this device only, for a week, and gone once the filled file is saved. What the resume fills in is not in it, only what
// was typed by hand, and of that no phone number or address unless they say so. Pure; each app keeps it in its own place.
import { cutReach } from '../tracker/reachInText';
import { formBytes, openForm, type OpenForm, type WithPdf } from './index';

export const FORM_KEPT_DAYS = 7;
/** A form is a few pages; a scan of tens of megabytes would be written again and again. */
export const FORM_KEPT_BYTES = 5 * 1024 * 1024;

export interface KeptForm {
  name: string;
  bytes: Uint8Array;
  /** The resume picked by hand. */
  resumeId: string | null;
  typed: [id: string, value: string][];
  /** Phone numbers and addresses are in it, because the person said so. */
  phones?: boolean;
  /** The boxes typed in whose answer was left out, being one of those. */
  left?: string[];
  /** Boxes whose long answer is there without the phone number or address that was in it. */
  cut?: string[];
  /** The questions in their order, to know that the file still opens as the same form. */
  labels: string[];
  at: number;
}

export interface FormKeeper {
  /** Null when there is none, it is too old, or it cannot be read now. */
  load: () => Promise<KeptForm | null>;
  /** `sameFile`: only the answers changed since the last time. False when it could not be saved. */
  save: (form: KeptForm, sameFile: boolean) => Promise<boolean>;
  clear: () => Promise<void>;
}

export const isTooOld = (at: number, now: number): boolean => now - at >= FORM_KEPT_DAYS * 86_400_000;

const labelsOf = (open: OpenForm): string[] => open.form.boxes.map((b) => b.label);

export async function keptFrom(draft: { name: string; open: OpenForm; resumeId: string | null; typed: ReadonlyMap<string, string>; phones?: boolean; cut?: string[] }, now: number, bytes?: Uint8Array, reach: ReadonlySet<string> = new Set()): Promise<KeptForm | null> {
  const left = draft.phones ? [] : [...draft.typed.keys()].filter((id) => reach.has(id));
  const typed: [string, string][] = [];
  const cut = new Set(draft.cut);
  for (const [id, value] of draft.typed) {
    if (left.includes(id)) continue;
    const { text, gone } = draft.phones ? { text: value, gone: [] } : cutReach(value);
    if (gone.length > 0) cut.add(id);
    typed.push([id, text]);
  }
  const file = bytes ?? (await formBytes(draft.open));
  return file.length > FORM_KEPT_BYTES ? null : { name: draft.name, bytes: file, resumeId: draft.resumeId, typed, ...(cut.size > 0 ? { cut: [...cut] } : {}), ...(draft.phones ? { phones: true } : {}), ...(left.length > 0 ? { left } : {}), labels: labelsOf(draft.open), at: now };
}

/** The form as it was. Null when the file no longer opens with the same questions: an answer could land in another box. */
export async function reopen(kept: KeptForm, withPdf?: WithPdf): Promise<{ name: string; open: OpenForm; resumeId: string | null; typed: Map<string, string>; phones?: boolean; left?: string[]; cut?: string[] } | null> {
  const open = await openForm(kept.bytes, withPdf).catch(() => null);
  if (!open || 'problem' in open) return null;
  const labels = labelsOf(open);
  if (labels.length !== kept.labels.length || labels.some((l, i) => l !== kept.labels[i])) return null;
  const ids = new Set(open.form.boxes.map((b) => b.id));
  const left = (Array.isArray(kept.left) ? kept.left : []).filter((id) => ids.has(id));
  // Empty, and not as the resume would fill it: the person had written something else there.
  const typed = new Map([...left.map((id): [string, string] => [id, '']), ...kept.typed.filter(([id]) => ids.has(id))]);
  return { name: kept.name, open, resumeId: kept.resumeId, typed, ...(kept.phones ? { phones: true } : {}), ...(left.length > 0 ? { left } : {}), ...(Array.isArray(kept.cut) ? { cut: kept.cut.filter((id) => ids.has(id)) } : {}) };
}
