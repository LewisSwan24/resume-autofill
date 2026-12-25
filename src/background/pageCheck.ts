// The check before sending, over every frame of the tab.
import type { CheckedBox } from '../answers/pageCheck';
import { sendToFrame } from '../messaging';
import { listFrameIds, withTimeout } from './frames';

const CHECK_TIMEOUT_MS = 8_000;
const STATES: ReadonlySet<unknown> = new Set(['empty', 'refused', 'ok']);
const isBox = (x: unknown): x is CheckedBox => typeof x === 'object' && x !== null && typeof (x as CheckedBox).id === 'string' && typeof (x as CheckedBox).label === 'string' && STATES.has((x as CheckedBox).state);

/** Null when no frame answers. */
export async function checkTab(tabId: number): Promise<(CheckedBox & { frameId: number })[] | null> {
  const frames = await listFrameIds(tabId);
  const answers = await Promise.all(
    frames.slice(0, 20).map((frameId) =>
      withTimeout(sendToFrame(tabId, frameId, { type: 'frame:check' }), CHECK_TIMEOUT_MS).then(
        (answer: unknown) => (Array.isArray(answer) ? answer.filter(isBox).map((box) => ({ ...box, frameId })) : null),
        () => null,
      ),
    ),
  );
  return answers.every((a) => a === null) ? null : answers.flatMap((a) => a ?? []);
}

export const focusChecked = async (tabId: number, frameId: number, id: string): Promise<boolean> => (await withTimeout(sendToFrame(tabId, frameId, { type: 'frame:checkFocus', id }), CHECK_TIMEOUT_MS).catch(() => false)) === true;
