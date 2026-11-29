import { afterEach, describe, expect, it } from 'vitest';
import { debugBridgeTrace } from '../../../../mobile/app/src/browser/bridgeTrace';

const g = globalThis as { Capacitor?: unknown; __rafBridgeTrace?: unknown };

describe('bridge trace', () => {
  afterEach(() => {
    delete g.Capacitor;
    delete g.__rafBridgeTrace;
  });

  it('is off unless the app is a debuggable build', () => {
    expect(debugBridgeTrace()).toBeUndefined();
    g.Capacitor = { DEBUG: false };
    expect(debugBridgeTrace()).toBeUndefined();
  });

  it('in a debuggable build, keeps the latest 200 round trips in memory', () => {
    g.Capacitor = { DEBUG: true };
    const trace = debugBridgeTrace()!;
    for (let i = 0; i < 205; i++) trace({ kind: 'fill', frame: i, ms: 10, outcome: 'answered' });
    const kept = g.__rafBridgeTrace as { frame: number }[];
    expect(kept).toHaveLength(200);
    expect(kept[0]!.frame).toBe(5);
  });
});
