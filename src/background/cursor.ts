// Text chosen in the side panel goes to the one box the applicant was last in, whichever of the tab's frames has it. A
// frame of another site gets nothing until the applicant has said yes to that site by name.
import { browser } from 'wxt/browser';
import type { CursorBox, InsertResult } from '../content/cursor';
import { sendToFrame } from '../messaging';
import { withTimeout } from './frames';

const ASK_MS = 1_500;
export const INSERT_MAX = 8_000;

const isBox = (x: unknown): x is CursorBox => typeof x === 'object' && x !== null && typeof (x as CursorBox).label === 'string' && typeof (x as CursorBox).at === 'number';

export interface FrameAddress {
  frameId: number;
  parentFrameId: number;
  url: string;
}

/** Whose page a frame shows, as the browser has it. A blank or written frame belongs to the one around it. */
export function originOf(frame: FrameAddress | undefined, all: readonly FrameAddress[], depth = 0): string {
  if (!frame || depth > 20) return '';
  if (/^about:|^blob:|^$/.test(frame.url)) return originOf(all.find((f) => f.frameId === frame.parentFrameId), all, depth + 1);
  try {
    const { protocol, origin } = new URL(frame.url);
    return protocol === 'http:' || protocol === 'https:' ? origin : '';
  } catch {
    return '';
  }
}

/** `allowed`: the other site the applicant said yes to, for this one time. */
export async function insertAtCursor(tabId: number, text: string, allowed?: string): Promise<InsertResult> {
  const frames: FrameAddress[] = (await browser.webNavigation.getAllFrames({ tabId })) ?? [];
  const answers = await Promise.all(
    frames.slice(0, 40).map((frame) =>
      withTimeout(sendToFrame(tabId, frame.frameId, { type: 'frame:cursor' }), ASK_MS).then(
        (box: unknown) => (isBox(box) ? { frame, box } : null),
        () => null,
      ),
    ),
  );
  const target = answers.filter((a) => a !== null).sort((a, b) => b.box.at - a.box.at)[0];
  if (!target) return { status: 'none' };
  const label = target.box.label.slice(0, 80);
  // The frame may have gone elsewhere since it answered.
  const now: FrameAddress[] = (await browser.webNavigation.getAllFrames({ tabId })) ?? [];
  const origin = originOf(now.find((f) => f.frameId === target.frame.frameId), now);
  const page = originOf(now.find((f) => f.frameId === 0), now);
  if (!origin || !page) return { status: 'none' };
  if (origin !== page && origin !== allowed) return { status: 'ask', label, origin };
  const done: unknown = await withTimeout(sendToFrame(tabId, target.frame.frameId, { type: 'frame:insert', text: text.slice(0, INSERT_MAX), origin }), ASK_MS);
  return done === true ? { status: 'done', label } : { status: 'none' };
}
