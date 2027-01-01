// Entry of the mobile app's web UI. Wires the app to the phone: the encrypted ProfileVault stores, the wipe (which also
// clears the fill browser's site data), the "create document" saver, files handed over by other apps (open with /
// share), the native fill browser, app info and the Android back key / pause events on a device; links, shared text
// and launcher shortcuts (IncomingIntent), the clipboard offer, deadline reminders, launcher shortcuts and the
// browser role; localStorage, IndexedDB, downloads and page visibility when previewed in a desktop
// browser (none of the phone-only plugins there).
import './fonts.css';
import '../../../src/ui/theme.css';
import './styles.css';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App, { withSiteDataClear, type Platform } from './App';
import { createNativeFillBrowser } from './browser/native';
import { createNativeShortcuts } from './native/appShortcuts';
import { createNativeBrowserRole } from './native/browserRole';
import { createNativeClipboardPeek } from './native/clipboardPeek';
import { createNativeIncomingIntent } from './native/incomingIntent';
import { createNativeAgendaWidget } from './native/agendaWidget';
import { createNativeReminders } from './native/reminders';
import { createNativeResumeKeyboard } from './native/resumeKeyboard';
import { createNativeIncomingSource, type IncomingFilePlugin } from './resumeImport/incoming';
import { createLocalStorageAppStateStore, createVaultAppStateStore, type AppStateVaultPlugin } from './store/appStateStore';
import { createIndexedDbFileStore, createVaultFileStore, toBase64, type FileVaultPlugin } from './store/fileStore';
import { createLocalStorageFormKeeper, createVaultFormKeeper } from './store/formDraftStore';
import { createLocalStorageHistoryStore, createVaultHistoryStore, withHistory, withoutHistoryFile } from './store/historyStore';
import { createLocalStorageStore, createVaultStore, type VaultPlugin } from './store/profileStore';
import { createStoreWiper, createVaultWiper, type WipeVaultPlugin } from './store/wipe';

/** Set by vite.config.ts from mobile/package.json. */
declare const __APP_VERSION__: string;

/** The native DocumentSaver plugin (DocumentSaverPlugin.java): Android's "create document" picker. */
interface DocumentSaverPlugin {
  save(options: { name: string; mimeType: string; data: string }): Promise<{ saved: boolean }>;
}

const native = Capacitor.isNativePlatform();

const vault = native ? registerPlugin<VaultPlugin & FileVaultPlugin & AppStateVaultPlugin & WipeVaultPlugin>('ProfileVault') : null;
const plainStore = vault ? createVaultStore(vault) : createLocalStorageStore(localStorage);
const history = vault ? createVaultHistoryStore(vault) : createLocalStorageHistoryStore(localStorage);
const store = withHistory(plainStore, history);
const files = withoutHistoryFile(vault ? createVaultFileStore(vault) : createIndexedDbFileStore());
const formKeeper = vault ? createVaultFormKeeper(vault) : createLocalStorageFormKeeper(localStorage);
// Reading it takes one older than a week off the phone.
void formKeeper.load().catch(() => undefined);
const appState = vault ? createVaultAppStateStore(vault) : createLocalStorageAppStateStore(localStorage);
/** The FillBrowser plugin (FillBrowserPlugin.java). The browser preview has none: links are saved but not opened. */
const fillBrowser = native ? createNativeFillBrowser() : null;
const wiper = withSiteDataClear(vault ? createVaultWiper(vault) : createStoreWiper({ profile: plainStore, files, appState, history, formKeeper }), fillBrowser);
const documentSaver = native ? registerPlugin<DocumentSaverPlugin>('DocumentSaver') : null;
/** The native IncomingFile plugin (IncomingFilePlugin.java). The browser preview has no incoming files. */
const incomingPlugin = native ? registerPlugin<IncomingFilePlugin>('IncomingFile') : null;

function onHidden(handler: () => void): () => void {
  const listener = () => {
    if (document.visibilityState === 'hidden') handler();
  };
  document.addEventListener('visibilitychange', listener);
  window.addEventListener('pagehide', handler);
  return () => {
    document.removeEventListener('visibilitychange', listener);
    window.removeEventListener('pagehide', handler);
  };
}

/** Browser preview: hand the file to the browser as a download. */
function download(file: { name: string; mimeType: string; bytes: Uint8Array }): 'saved' {
  const url = URL.createObjectURL(new Blob([file.bytes as BlobPart], { type: file.mimeType }));
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'saved';
}

const platform: Platform = {
  onBack(handler) {
    if (!native) return () => undefined;
    // With a listener registered Capacitor no longer leaves the app by itself, so do it when the page passes.
    const listening = CapacitorApp.addListener('backButton', () => {
      if (!handler()) void CapacitorApp.exitApp();
    });
    return () => void listening.then((l) => l.remove());
  },
  onPause(handler) {
    const offHidden = onHidden(handler);
    if (!native) return offHidden;
    const listening = CapacitorApp.addListener('pause', handler);
    return () => {
      offHidden();
      void listening.then((l) => l.remove());
    };
  },
  async appInfo() {
    if (!native) return { name: '网申简历填写', version: __APP_VERSION__, build: 'web' };
    const info = await CapacitorApp.getInfo();
    return { name: info.name, version: info.version, build: info.build };
  },
  async saveDocument(file) {
    if (!documentSaver) return download(file);
    const result = await documentSaver.save({ name: file.name, mimeType: file.mimeType, data: toBase64(file.bytes) });
    return result.saved ? 'saved' : 'cancelled';
  },
  incoming: incomingPlugin ? createNativeIncomingSource(incomingPlugin) : undefined,
  ...(fillBrowser ? { fillBrowser } : {}),
  // On a phone only; the browser preview gets none of them, and App hides what needs them.
  ...(native
    ? {
        incomingIntent: createNativeIncomingIntent(),
        clipboard: createNativeClipboardPeek(),
        reminders: createNativeReminders(),
        agendaWidget: createNativeAgendaWidget(),
        shortcuts: createNativeShortcuts(),
        browserRole: createNativeBrowserRole(),
        // The resume keyboard (status, system settings, picker, its sealed copy of the resume).
        resumeKeyboard: createNativeResumeKeyboard(),
      }
    : {}),
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App store={store} files={files} appState={appState} history={history} formKeeper={formKeeper} wiper={wiper} platform={platform} />
  </StrictMode>,
);
