// Delete all data. On the device one native call removes profile.enc, state.enc, every attachment file and the
// Keystore key (ProfileVaultPlugin.wipe); in the browser preview and in tests the stores are swept one by one.
import type { FormKeeper } from '../../../../src/wordForm/kept';
import type { AppStateStore } from './appStateStore';
import { sweepFiles, type FileStore } from './fileStore';
import type { HistoryStore } from './historyStore';
import { emptyProfile, type ProfileStore } from './profileStore';

export interface Wiper {
  wipeAll(): Promise<void>;
}

export interface WipeVaultPlugin {
  wipe(): Promise<void>;
}

export function createVaultWiper(vault: WipeVaultPlugin): Wiper {
  return { wipeAll: () => vault.wipe() };
}

export function createStoreWiper(stores: { profile: ProfileStore; files: FileStore; appState: AppStateStore; history?: HistoryStore; formKeeper?: FormKeeper }): Wiper {
  return {
    async wipeAll() {
      await sweepFiles(stores.files, () => false);
      await stores.profile.save(emptyProfile());
      await stores.appState.clear();
      await stores.history?.clear();
      await stores.formKeeper?.clear();
    },
  };
}
