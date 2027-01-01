// The long answers a page's script reports are kept only where the applicant has filled with the extension in this tab:
// a mail or a chat in another tab is none of its business. They go back only to a frame of the site they came from.
import { browser } from 'wxt/browser';
import { draftSite, draftsOfSite } from '../library/typedDrafts';
import { sendToFrame } from '../messaging';
import { addTypedDraft, loadTypedDrafts } from '../storage/typedDraftsRepo';
import { originOf, type FrameAddress } from './cursor';
import { withTimeout } from './frames';
import { loadReport } from './tabState';
import { loadWizardSession } from './wizardSession';

const ASK_MS = 2_000;

const framesOf = async (tabId: number): Promise<FrameAddress[]> => (await browser.webNavigation.getAllFrames({ tabId })) ?? [];

export async function keepTypedDraft(tabId: number, frameId: number, label: string, text: string): Promise<void> {
  const frames = await framesOf(tabId);
  const origin = originOf(frames.find((f) => f.frameId === frameId), frames);
  const page = frames.find((f) => f.frameId === 0)?.url ?? '';
  const site = draftSite(page);
  if (!origin || !site) return;
  const filledHere = (await loadReport(tabId)) !== null || (await loadWizardSession(tabId)) !== null;
  if (!filledHere && draftsOfSite(await loadTypedDrafts(), page).length === 0) return;
  await addTypedDraft({ site, origin, label, text, at: Date.now() });
}

/** Labels put back, over every frame of the tab. One with something left out is for the applicant to paste and complete. */
export async function restoreTypedDrafts(tabId: number): Promise<string[]> {
  const frames = await framesOf(tabId);
  const mine = draftsOfSite(await loadTypedDrafts(), frames.find((f) => f.frameId === 0)?.url ?? '');
  if (mine.length === 0) return [];
  const done = await Promise.all(
    frames.slice(0, 40).map(async (frame) => {
      const origin = originOf(frame, frames);
      const drafts = mine.filter((d) => d.origin === origin && !d.cut).map(({ label, text }) => ({ label, text }));
      if (!origin || drafts.length === 0) return [];
      const answer: unknown = await withTimeout(sendToFrame(tabId, frame.frameId, { type: 'frame:restoreDrafts', origin, drafts }), ASK_MS).catch(() => null);
      return Array.isArray(answer) ? answer.filter((x) => typeof x === 'string') : [];
    }),
  );
  return done.flat();
}
