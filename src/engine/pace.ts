// The extension works on the page's own thread: while it looks at the page, the page stands still. A page can change
// hundreds of times in one go, and looking after every change once held a long form up for most of a minute. So whoever
// looks again and again keeps count of what it cost, and leaves the page some multiple of that to itself.

export interface PaceOptions {
  /** Looks that cost no more than this together, within `WINDOW_MS`, are free. */
  freeMs: number;
  /** How many times its cost the page gets to itself after a look. */
  rest: number;
  /** Never longer than this. */
  mostMs: number;
}

export interface Pace {
  /** Run one look and count what it cost. */
  run<T>(look: () => T): T;
  /** How long until the next look may start: 0 when it may now. */
  wait(): number;
}

const WINDOW_MS = 50;

export function createPace({ freeMs, rest, mostMs }: PaceOptions): Pace {
  let spent = 0;
  let since = 0;
  let freeAt = 0;
  return {
    run(look) {
      const began = performance.now();
      if (began - since > WINDOW_MS) {
        since = began;
        spent = 0;
      }
      try {
        return look();
      } finally {
        const now = performance.now();
        spent += now - began;
        if (spent > freeMs) {
          freeAt = now + Math.min(mostMs, spent * rest);
          spent = 0;
        }
      }
    },
    wait: () => Math.max(0, freeAt - performance.now()),
  };
}
