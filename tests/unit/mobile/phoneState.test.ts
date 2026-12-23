import { describe, expect, it } from 'vitest';
import { endedWithAnother, lockScreenUp } from '../../../mobile/e2e/phoneState';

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
