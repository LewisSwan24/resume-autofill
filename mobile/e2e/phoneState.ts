// What Android's own dumps and log say about the phone, for profile.device.spec.ts.

/**
 * Whether the lock screen is up, from `dumpsys window policy`; null when the dump does not say. It counts as up behind
 * an app that shows over it, too. Only the two lines the lock screen itself keeps up to date are read: `showing=` and
 * `inputRestricted=` in the same dump are the answers of the last time something asked.
 */
export function lockScreenUp(windowPolicy: string): boolean | null {
  const said = [...windowPolicy.matchAll(/\b(?:mIsShowing|mInputRestricted)=(true|false)/g)].map((m) => m[1]);
  return said.length > 0 ? said.includes('true') : null;
}

/**
 * Why Android ended one of our processes, when it did so because another app's process died; null otherwise. Android
 * ends every process holding a link to a content provider of the one that died, and Google Play services restart by
 * themselves on a newly started emulator.
 */
export function endedWithAnother(systemLog: string): string | null {
  const m = /Killing \d+:(app\.raf\.[\w.:]+)\/\S+ \(adj -?\d+\): depends on provider (\S+) in dying proc (\S+)/.exec(systemLog);
  if (!m) return null;
  const [, ours, provider, died] = m as unknown as [string, string, string, string];
  const play = died.startsWith('com.google.android.gms');
  const what = play ? 'Google Play services restarted' : `${died} died`;
  return `${what} during this test, and Android ended ${ours} with ${play ? 'them' : 'it'} (it was using ${provider})`;
}

/** `uiautomator dump`, which the tests run over adb to read the screen, logs the text of every view that is out of sight. */
const SCREEN_READER = 'AccessibilityNodeInfoDumper';

/** Each of `words` that a line of `logcat -d` holds, and the tag that wrote it. The tests' own screen reader does not count. */
export function wordsInLog(log: string, words: readonly string[]): string[] {
  const found = new Set<string>();
  for (const line of log.split(/\r?\n/)) {
    const tag = /^\S+ \S+ +\d+ +\d+ [VDIWEF] (.*?) *: /.exec(line)?.[1] ?? 'an unknown tag';
    if (tag === SCREEN_READER) continue;
    for (const word of words) if (line.includes(word)) found.add(`${word}, written by ${tag}`);
  }
  return [...found];
}
