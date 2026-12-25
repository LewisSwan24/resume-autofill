import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { defineConfig } from 'wxt';
import { pdfWorkerSource } from './scripts/pdfWorker';
import { dropRecorder, recorderPermissions } from './src/capture/build';

// The PDF reader's worker and its font tables, in the package: nothing is fetched at run time.
const pdfjsRoot = path.dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'));

// See https://wxt.dev/api/config.html
export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  hooks: {
    'entrypoints:found': (wxt, infos) => dropRecorder(infos, wxt.config.mode),
    'build:publicAssets': (_wxt, assets) => {
      assets.push({ contents: pdfWorkerSource(pdfjsRoot), relativeDest: 'pdfjs/pdf.worker.min.mjs' });
      for (const name of readdirSync(path.join(pdfjsRoot, 'cmaps'))) {
        if (name.endsWith('.bcmap')) assets.push({ absoluteSrc: path.join(pdfjsRoot, 'cmaps', name), relativeDest: `pdfjs/cmaps/${name}` });
      }
    },
  },
  manifest: ({ mode }) => ({
    // The extension's own pages only connect to self or an optional user-enabled local Ollama on its default port
    // (127.0.0.1:11434 / localhost:11434); the options page accepts no other endpoint. No external domains or other
    // loopback ports are permitted, and content/background scripts perform zero fetches.
    content_security_policy: {
      extension_pages:
        "default-src 'self'; script-src 'self'; object-src 'self'; connect-src 'self' http://127.0.0.1:11434 http://localhost:11434; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; form-action 'none'; frame-src 'none'",
    },
    name: '网申简历一键填写助手 / Resume Autofill',
    description: 'One-click autofill of job application forms from a locally stored resume.',
    // No `tabs` permission: tabs.query/sendMessage/onUpdated work without it, and tab URLs are
    // already visible through host_permissions. Icons come from public/icon/{16,32,48,128}.png.
    // A recorder build (`pnpm build:recorder`, src/capture/build.ts) adds debugger and scripting; a store build never does.
    permissions: recorderPermissions(['storage', 'unlimitedStorage', 'sidePanel', 'webNavigation', 'alarms'], mode),
    // Asked for when the applicant turns reminders on, never at install.
    optional_permissions: ['notifications'],
    host_permissions: ['<all_urls>'],
    side_panel: { default_path: 'sidepanel.html' },
    // Only suggestions: the browser drops one that is taken, and the applicant can change both.
    commands: {
      'fill-page': { suggested_key: { default: 'Alt+Shift+F' }, description: '填写当前网页 / Fill this page' },
      'open-panel': { suggested_key: { default: 'Alt+Shift+R' }, description: '打开侧边栏 / Open the side panel' },
      'next-box': { suggested_key: { default: 'Alt+Shift+N' }, description: '跳到下一个要补的框 / Go to the next box to fill in' },
    },
    action: { default_title: '网申简历一键填写助手 / Resume Autofill' },
  }),
});
