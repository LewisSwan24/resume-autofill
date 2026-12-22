// The draft notes a release starts from. `node scripts/release/notes.ts <tag> <folder>` hashes the files in the folder,
// lists the commits since the last release before the tag, and prints the draft. The "what's new" parts are left
// marked TODO with those commits under them: they are written by hand before the draft is published.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export interface DraftInput {
  version: string;
  /** The last release before this one, or null for the first. */
  previousTag: string | null;
  /** Commit subjects since `previousTag`, newest first. */
  commits: string[];
  /** SHA-256 of each file to attach, by file name. */
  sums: Record<string, string>;
}

/** The first release signed with the permanent key: the one whose notes tell test-build users to export first. */
const FIRST_PERMANENT = [0, 5, 0];

function before(tag: string, version: number[]): boolean {
  const parts = /^v?(\d+)\.(\d+)\.(\d+)/.exec(tag)?.slice(1).map(Number) ?? [0, 0, 0];
  for (let i = 0; i < 3; i++) if (parts[i] !== version[i]) return parts[i]! < version[i]!;
  return false;
}

/** Commits a reader of the notes cares about: what the product does, not its tests, docs or build. */
const PRODUCT = /^(feat|fix)(\(|:)/;

export function draftNotes(input: DraftInput): string {
  const { version, previousTag } = input;
  const zip = `resume-autofill-${version}-chrome.zip`;
  const apk = `resume-autofill-${version}-android.apk`;
  const keySwitch = previousTag === null || before(previousTag, FIRST_PERMANENT);
  const since = previousTag ? `since ${previousTag}` : 'in this first release';
  const changes = input.commits.filter((c) => PRODUCT.test(c)).map((c) => `- ${c}`);
  const sums = Object.entries(input.sums).map(([file, sum]) => `${sum}  ${file}`);

  return [
    'TODO: one line on what this release is about.',
    '',
    '**English** · [简体中文](#简体中文)',
    '',
    '## Downloads',
    '',
    '| File | For |',
    '|---|---|',
    `| \`${zip}\` | Chrome extension (Manifest V3, Chrome 114+) |`,
    `| \`${apk}\` | Android app (Android 10+) |`,
    '',
    '### Chrome extension',
    '',
    `1. Download and unzip \`${zip}\`.`,
    '2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick the unzipped folder.',
    '3. The welcome page opens with two fictional sample resumes. Replace them with your own, or import a PDF or Word file.',
    '',
    `Updating an earlier version: first export a backup (profile page > Import / Export > **Export JSON**). Then unzip \`${zip}\` into the same folder Chrome loads the extension from, replacing its files, and press **Reload** on the extension's card. Your resumes stay. Do not remove the extension, and do not load a new folder: either one starts with no resumes, and you would import the backup there.`,
    '',
    '### Android app',
    '',
    `Download \`${apk}\` on the phone and open it. Android asks once to allow installs from your browser or file manager.`,
    '',
    ...(keySwitch
      ? [
          'This release is signed with the app\'s permanent key; earlier ones used a test key, so Android will not install this one over them. Before you update, export your resumes (Settings > Export all data), uninstall the old app, install this one, and import the file on its first screen.',
          '',
        ]
      : []),
    `## What's new in ${version}`,
    '',
    `TODO: write this from the changes ${since}:`,
    '',
    ...changes,
    '',
    'Everything stays on your device. Details are in the [wiki](https://github.com/LewisSwan24/resume-autofill/wiki).',
    '',
    '## SHA-256',
    '',
    '```',
    ...sums,
    '```',
    '',
    '---',
    '',
    '## 简体中文',
    '',
    'TODO：一句话说这一版做了什么。',
    '',
    '### 下载',
    '',
    '| 文件 | 用途 |',
    '|---|---|',
    `| \`${zip}\` | Chrome 扩展（Manifest V3，Chrome 114 及以上） |`,
    `| \`${apk}\` | 安卓应用（Android 10 及以上） |`,
    '',
    '### 安装 Chrome 扩展',
    '',
    `1. 下载并解压 \`${zip}\`。`,
    '2. 打开 `chrome://extensions`，打开右上角的「开发者模式」，点「加载已解压的扩展程序」，选解压出来的文件夹。',
    '3. 欢迎页里有两份虚构的示例简历，换成你自己的，或者导入 PDF、Word 简历。',
    '',
    `从旧版更新：先导出一份备份（简历资料页 > 导入 / 导出 >「导出 JSON」）。再把 \`${zip}\` 解压到 Chrome 现在加载扩展的同一个文件夹，覆盖里面的文件，然后在扩展卡片上点「重新加载」。简历都还在。不要移除扩展，也不要另选一个新文件夹加载：这两种做法都会从空白开始，只能再把备份导进去。`,
    '',
    '### 安装安卓应用',
    '',
    `在手机上下载 \`${apk}\` 并打开。第一次会提示允许浏览器或文件管理器安装应用。`,
    '',
    ...(keySwitch
      ? [
          '这一版换成了正式签名，以前的版本用的是测试签名，安卓不会直接覆盖安装。更新前先导出简历（设置 > 导出全部数据），卸载旧版，装上这一版，在首页导入那个文件。',
          '',
        ]
      : []),
    `### ${version} 新增`,
    '',
    'TODO：按上面的改动写。',
    '',
    '所有资料只存在你的设备上。详细说明见 [Wiki](https://github.com/LewisSwan24/resume-autofill/wiki/%E9%A6%96%E9%A1%B5)。',
    '',
  ].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [tag, folder] = process.argv.slice(2);
  if (!tag || !folder) throw new Error('usage: node scripts/release/notes.ts <tag> <folder of files>');
  const git = (...args: string[]): string => execFileSync('git', args, { encoding: 'utf8' }).trim();
  // The last release tag before this one; rehearsal tags (with a suffix) are not releases.
  const previousTag =
    git('tag', '--merged', `${tag}^`, '--sort=-v:refname', '--list', 'v*')
      .split('\n')
      .find((t) => /^v\d+\.\d+\.\d+$/.test(t)) ?? null;
  const commits = git('log', '--format=%s', previousTag ? `${previousTag}..${tag}` : tag).split('\n').filter(Boolean);
  const sums: Record<string, string> = {};
  for (const file of readdirSync(folder).sort()) {
    sums[file] = createHash('sha256').update(readFileSync(path.join(folder, file))).digest('hex');
  }
  const version = /^v(\d+\.\d+\.\d+)/.exec(tag)?.[1];
  if (!version) throw new Error(`${tag} is not a version tag`);
  process.stdout.write(draftNotes({ version, previousTag, commits, sums }));
}
