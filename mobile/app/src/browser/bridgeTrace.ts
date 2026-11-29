// Timing of the app's round trips to the page, kept only in a debuggable build (Capacitor sets DEBUG from the APK's
// debuggable flag): kind, frame, milliseconds and how it ended, never what was sent or answered. Kept in memory only
// (the app logs nothing); the device tests and DevTools read globalThis.__rafBridgeTrace.
import type { BridgeTraceEntry } from './model/frames';

const KEEP = 200;

export function debugBridgeTrace(): ((entry: BridgeTraceEntry) => void) | undefined {
  const g = globalThis as { Capacitor?: { DEBUG?: unknown }; __rafBridgeTrace?: BridgeTraceEntry[] };
  if (g.Capacitor?.DEBUG !== true) return undefined;
  return (entry) => {
    const list = (g.__rafBridgeTrace ??= []);
    list.push(entry);
    if (list.length > KEEP) list.splice(0, list.length - KEEP);
  };
}
