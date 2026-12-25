// Where the long answers being written are kept: this computer's storage, or, with the vault on, the browser's memory,
// which goes when it closes, so that nothing readable lies beside a locked resume.
import { browser } from 'wxt/browser';
import { readTypedDrafts, withTypedDraft, withoutDrafts, type TypedDraft } from '../library/typedDrafts';
import { getVaultMeta } from './vault';

export const TYPED_DRAFTS_KEY = 'typedDrafts';
/** Read by the page's own script too, so it is a key of its own and not part of the profile. */
export const TYPED_DRAFTS_ON_KEY = 'typedDraftsOn';

let queue: Promise<unknown> = Promise.resolve();
function exclusive<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
}

const area = async () => ((await getVaultMeta()) ? browser.storage.session : browser.storage.local);

export const typedDraftsOn = async (): Promise<boolean> => (await browser.storage.local.get(TYPED_DRAFTS_ON_KEY))[TYPED_DRAFTS_ON_KEY] === true;

export async function loadTypedDrafts(): Promise<TypedDraft[]> {
  return readTypedDrafts((await (await area()).get(TYPED_DRAFTS_KEY))[TYPED_DRAFTS_KEY], Date.now());
}

export const addTypedDraft = (one: TypedDraft): Promise<void> =>
  exclusive(async () => {
    if (!(await typedDraftsOn())) return;
    const where = await area();
    await where.set({ [TYPED_DRAFTS_KEY]: withTypedDraft(await loadTypedDrafts(), one) });
    // The vault was switched on since: what was written in the open goes.
    if (where === browser.storage.session) await browser.storage.local.remove(TYPED_DRAFTS_KEY);
  });

export const removeTypedDrafts = (gone: readonly TypedDraft[]): Promise<void> =>
  exclusive(async () => {
    await (await area()).set({ [TYPED_DRAFTS_KEY]: withoutDrafts(await loadTypedDrafts(), gone) });
  });

/** Switching it off takes everything kept so far with it. */
export const setTypedDraftsOn = (on: boolean): Promise<void> =>
  exclusive(async () => {
    if (on) return browser.storage.local.set({ [TYPED_DRAFTS_ON_KEY]: true });
    await browser.storage.local.remove([TYPED_DRAFTS_ON_KEY, TYPED_DRAFTS_KEY]);
    await browser.storage.session.remove(TYPED_DRAFTS_KEY);
  });
