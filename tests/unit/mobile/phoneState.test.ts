import { describe, expect, it } from 'vitest';
import { endedWithAnother, lockScreenUp, wordsInLog } from '../../../mobile/e2e/phoneState';

// Shaped as `dumpsys window policy` prints it. `showing=` is only as new as the last time something asked.
const policy = (showing: boolean, restricted: boolean) => `    KeyguardServiceDelegate
      showing=${!showing}
      inputRestricted=${!restricted}
      occluded=true
      KeyguardStateMonitor
        mIsShowing=${showing}
        mSimSecure=false
        mInputRestricted=${restricted}
        mCurrentUserId=0
`;

describe('whether the lock screen is up', () => {
  it('goes by what the system was last told, not by an older answer', () => {
    expect(lockScreenUp(policy(true, true))).toBe(true);
    expect(lockScreenUp(policy(false, false))).toBe(false);
  });

  it('is up while either reading says so', () => {
    expect(lockScreenUp(policy(true, false))).toBe(true);
    expect(lockScreenUp(policy(false, true))).toBe(true);
  });

  it('is unknown, not gone, when the dump says neither', () => {
    expect(lockScreenUp('')).toBeNull();
    expect(lockScreenUp('    KeyguardServiceDelegate\n      showing=false\n')).toBeNull();
  });
});

describe('why Android ended the app', () => {
  const at = '12-23 07:17:16.658   518   892 I ActivityManager: ';
  const other = `${at}Killing 6615:com.google.android.webview:sandboxed_process0/u0a192i1 (adj 0): isolated not needed\n`;

  it('names Google Play services when their restart took the app along', () => {
    const line = 'Killing 6568:app.raf.dev/u0a192 (adj 0): depends on provider com.google.android.gms/.fonts.provider.FontsProvider in dying proc com.google.android.gms.persistent (adj -10000)';
    expect(endedWithAnother(`${other}${at}${line}\n`)).toBe(
      'Google Play services restarted during this test, and Android ended app.raf.dev with them (it was using com.google.android.gms/.fonts.provider.FontsProvider)',
    );
  });

  it('names any other process, and the keyboard’s own process', () => {
    const line = 'Killing 41:app.raf.dev:keyboard/u0a192 (adj 200): depends on provider com.example.fonts/.Provider in dying proc com.example.fonts (adj 0)';
    expect(endedWithAnother(at + line)).toBe('com.example.fonts died during this test, and Android ended app.raf.dev:keyboard with it (it was using com.example.fonts/.Provider)');
  });

  it('says nothing when the test itself stopped the app, or another app was ended', () => {
    expect(endedWithAnother(`${at}Killing 6088:app.raf.dev/u0a192 (adj 0): stop app.raf.dev due to clear data`)).toBeNull();
    expect(endedWithAnother(`${at}Killing 77:com.example.app/u0a9 (adj 0): depends on provider com.google.android.gms/.P in dying proc com.google.android.gms (adj 0)`)).toBeNull();
    expect(endedWithAnother('')).toBeNull();
  });
});

describe('private words in the device log', () => {
  const words = ['13800000000', '张三'];
  // As the screen reader the tests run over adb logs a row of the keyboard that is scrolled out of sight.
  const reader = '12-23 08:13:01.730 27853 27853 I AccessibilityNodeInfoDumper: Skipping invisible child: android.view.accessibility.AccessibilityNodeInfo@1aa6e; packageName: app.raf.dev; text: +86 13800000000; error: null';

  it('are not the app’s when the test’s own screen reader wrote them', () => {
    expect(wordsInLog(reader, words)).toEqual([]);
  });

  it('are found in any other line, with the tag that wrote them and not the line itself', () => {
    const app = '12-23 08:13:02.000 27666 27703 D ResumeKeyboard: entry 张三';
    const pageLog = '12-23 08:13:02.100 27666 27703 I chromium: [INFO:CONSOLE(1)] "+86 13800000000", source: x (1)';
    expect(wordsInLog([reader, app, pageLog].join('\r\n'), words)).toEqual(['张三, written by ResumeKeyboard', '13800000000, written by chromium']);
  });

  it('are found in a line that only names the screen reader', () => {
    const line = '12-23 08:13:02.000 27666 27703 D ResumeKeyboard: AccessibilityNodeInfoDumper: 张三';
    expect(wordsInLog(line, words)).toEqual(['张三, written by ResumeKeyboard']);
  });

  it('are found in a line with no tag to read', () => {
    expect(wordsInLog('张三', words)).toEqual(['张三, written by an unknown tag']);
  });
});
