// The draft notes a release starts from: downloads and install steps in English and Simplified Chinese, the commits
// since the last release for whoever writes the "what's new" part, and the files' SHA-256.
import { describe, expect, it } from 'vitest';
import { draftNotes } from '../../../scripts/release/notes';

const draft = (over: Partial<Parameters<typeof draftNotes>[0]> = {}) =>
  draftNotes({
    version: '0.5.0',
    previousTag: 'v0.4.0',
    commits: [
      'feat: recognise iCIMS forms',
      'fix: keep the side panel open after a fill',
      'test: a replay of the iCIMS sample',
      'docs: say how to make the key',
    ],
    sums: { 'resume-autofill-0.5.0-chrome.zip': 'a'.repeat(64), 'resume-autofill-0.5.0-android.apk': 'b'.repeat(64) },
    ...over,
  });

describe('draftNotes', () => {
  it('names both files in each language, with what each is for', () => {
    const notes = draft();
    for (const file of ['resume-autofill-0.5.0-chrome.zip', 'resume-autofill-0.5.0-android.apk']) {
      expect(notes.split(file).length - 1, file).toBeGreaterThanOrEqual(3);
    }
    expect(notes).toContain('## Downloads');
    expect(notes).toContain('### 下载');
    expect(notes).toContain('Android 10+');
    expect(notes).toContain('Android 10 及以上');
  });

  it('lists the product changes since the last release for the writer, not the tests or docs', () => {
    const notes = draft();
    expect(notes).toContain('- feat: recognise iCIMS forms');
    expect(notes).toContain('- fix: keep the side panel open after a fill');
    expect(notes).not.toContain('a replay of the iCIMS sample');
    expect(notes).not.toContain('say how to make the key');
    expect(notes).toContain('v0.4.0');
  });

  it('writes the SHA-256 of each file the way sha256sum does', () => {
    const notes = draft();
    expect(notes).toContain(`${'a'.repeat(64)}  resume-autofill-0.5.0-chrome.zip`);
    expect(notes).toContain(`${'b'.repeat(64)}  resume-autofill-0.5.0-android.apk`);
  });

  it('marks the parts still to write, so a draft cannot pass for finished notes', () => {
    const notes = draft();
    expect(notes).toMatch(/TODO/);
  });

  it('says the app moved to its permanent key, and to export before uninstalling, in both languages', () => {
    const notes = draft();
    expect(notes).toMatch(/export your resumes/i);
    expect(notes).toContain('导出简历');
  });

  it('drops that note once the release before was already on the permanent key', () => {
    const notes = draft({ version: '0.5.1', previousTag: 'v0.5.0' });
    expect(notes).not.toMatch(/export your resumes/i);
    expect(notes).not.toContain('导出简历');
  });

  it('works for a first release, with no previous tag', () => {
    expect(draft({ previousTag: null })).toContain('- feat: recognise iCIMS forms');
  });

  // Removing an extension deletes its storage, and an unpacked folder at another path is another extension with
  // empty storage: the only update that keeps the resumes is the same folder reloaded, with an export beforehand.
  it('updates the extension in its own folder, after an export, and never says removing it keeps the resumes', () => {
    const notes = draft();
    expect(notes).not.toMatch(/remove it first/i);
    expect(notes).not.toContain('先移除旧的');
    expect(notes).toContain('**Export JSON**');
    expect(notes).toMatch(/same folder/);
    expect(notes).toContain('**Reload**');
    expect(notes).toContain('「导出 JSON」');
    expect(notes).toContain('同一个文件夹');
    expect(notes).toContain('重新加载');
  });
});
