// Relay of single-field commands from the FAB / side panel to the frame that owns the control.
import type { BoxTakes } from '../content/handlers';
import type { TypedValue } from '../editor/typed';
import type { FieldReport } from '../engine/types';
import type { SiteRecipeFingerprint } from '../schema';
import { sendToFrame, type UndoFillResult } from '../messaging';
import { FRAME_TIMEOUT_MS, withTimeout } from './frames';
import { isFieldReport, isSectionRow, sameField } from './merge';
import { clearReport, loadReport, patchStoredField } from './tabState';

export interface RelayDeps {
  send?: typeof sendToFrame;
  timeoutMs?: number;
}

/** `field:focus` → `frame:focus`. Rows without a control (`section:*`) are ignored. */
export async function relayFocus(
  tabId: number,
  frameId: number,
  fieldId: string,
  deps: RelayDeps = {},
): Promise<void> {
  if (isSectionRow(fieldId)) return;
  const send = deps.send ?? sendToFrame;
  await withTimeout(send(tabId, frameId, { type: 'frame:focus', fieldId }), deps.timeoutMs ?? FRAME_TIMEOUT_MS);
}

export interface ApplyInput {
  tabId: number;
  frameId: number;
  fieldId: string;
  text?: string;
  optionLabel?: string;
  /** Put back what the box held before the side panel first wrote to it. */
  undo?: boolean;
}

/**
 * `field:apply` → `frame:apply`; the stored report row is patched with the answer. Resolves to the
 * updated row (with `frameId`), or `null` when the row has no control or the frame did not answer
 * with a field report.
 */
export async function relayApply(input: ApplyInput, deps: RelayDeps = {}): Promise<FieldReport | null> {
  const { tabId, frameId, fieldId } = input;
  if (isSectionRow(fieldId)) return null;
  const send = deps.send ?? sendToFrame;
  const msg: { type: 'frame:apply'; fieldId: string; text?: string; optionLabel?: string; undo?: boolean } = {
    type: 'frame:apply',
    fieldId,
  };
  if (input.text !== undefined) msg.text = input.text;
  if (input.optionLabel !== undefined) msg.optionLabel = input.optionLabel;
  if (input.undo) msg.undo = true;

  const answer: unknown = await withTimeout(send(tabId, frameId, msg), deps.timeoutMs ?? FRAME_TIMEOUT_MS);
  if (!isFieldReport(answer)) return null;
  const field: FieldReport = { ...answer, fieldId, frameId };
  const patched = await patchStoredField(tabId, frameId, field);
  // Prefer the stored row: it keeps the label / key / section the page may have lost.
  return patched?.fields.find((f) => sameField(f, frameId, fieldId)) ?? field;
}

/** `fields:read` → `frame:readFields` in each frame that has some of them. A frame that does not answer is left out. */
export async function relayRead(tabId: number, fields: readonly { frameId: number; fieldId: string }[], deps: RelayDeps = {}, blank = false): Promise<TypedValue[]> {
  const send = deps.send ?? sendToFrame;
  const frames = new Map<number, string[]>();
  for (const f of fields.slice(0, 300)) if (!isSectionRow(f.fieldId)) frames.set(f.frameId, [...(frames.get(f.frameId) ?? []), f.fieldId]);
  const answers = await Promise.all(
    [...frames].map(async ([frameId, fieldIds]) => {
      const answer: unknown = await withTimeout(send(tabId, frameId, { type: 'frame:readFields', fieldIds, ...(blank ? { blank } : {}) }), deps.timeoutMs ?? FRAME_TIMEOUT_MS).catch(() => null);
      if (!Array.isArray(answer)) return [];
      return answer.flatMap((a: unknown) => {
        const { fieldId, value, takes, options } = (a ?? {}) as { fieldId?: unknown; value?: unknown; takes?: unknown; options?: unknown };
        if (typeof fieldId !== 'string' || !fieldIds.includes(fieldId) || typeof value !== 'string') return [];
        return [{ frameId, fieldId, value, ...(blank && typeof takes === 'string' ? { takes: takes as BoxTakes } : {}), ...(blank && Array.isArray(options) ? { options: options.filter((o) => typeof o === 'string') } : {}) }];
      });
    }),
  );
  return answers.flat();
}

/** `fill:undo` → `frame:undoFill` in every frame the stored report has rows of. The report is of no fill any more, and goes. */
export async function relayUndo(tabId: number, deps: RelayDeps = {}): Promise<UndoFillResult | null> {
  const report = await loadReport(tabId);
  if (!report) return null;
  const send = deps.send ?? sendToFrame;
  const frames = [...new Set([0, ...report.fields.map((f) => f.frameId ?? 0)])];
  const strings = (x: unknown): string[] => (Array.isArray(x) ? x.filter((y) => typeof y === 'string') : []);
  const answers = await Promise.all(
    frames.map(async (frameId) => {
      const answer: unknown = await withTimeout(send(tabId, frameId, { type: 'frame:undoFill' }), deps.timeoutMs ?? FRAME_TIMEOUT_MS).catch(() => null);
      return typeof answer === 'object' && answer !== null ? { frameId, ...(answer as { restored?: unknown; manual?: unknown; addedCards?: unknown }) } : null;
    }),
  );
  const done = answers.filter((a) => a !== null);
  if (done.length === 0) return null;
  await clearReport(tabId);
  const nameOf = (frameId: number, id: string) => report.fields.find((f) => sameField(f, frameId, id))?.label.trim() ?? '';
  return {
    restored: done.reduce((n, a) => n + strings(a.restored).length, 0),
    manual: done.flatMap((a) => strings(a.manual).map((id) => nameOf(a.frameId, id))).filter(Boolean),
    addedCards: done.reduce((n, a) => n + (typeof a.addedCards === 'number' ? a.addedCards : 0), 0),
  };
}

export async function relayCaptureFingerprint(
  tabId: number,
  frameId: number,
  fieldId: string,
  deps: RelayDeps = {},
): Promise<SiteRecipeFingerprint | null> {
  if (isSectionRow(fieldId)) return null;
  const send = deps.send ?? sendToFrame;
  const answer = await withTimeout(
    send(tabId, frameId, { type: 'frame:captureFingerprint', fieldId }),
    deps.timeoutMs ?? FRAME_TIMEOUT_MS,
  );
  return answer && typeof answer === 'object' ? (answer as SiteRecipeFingerprint) : null;
}
