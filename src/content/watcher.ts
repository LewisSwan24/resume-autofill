// DOM watcher: debounced rescans on mutations. Our own highlight writes are discarded
// (`discardOwnWrites`), and nothing is scanned while a fill / apply is running.

import { createPace } from '../engine/pace';

export interface ScanWatcherOptions {
  doc: Document;
  /** Runs one scan (and reports it). Must not throw. */
  scan: () => void;
  /** True while a fill / apply is driving the page. */
  isBusy?: () => boolean;
  /** Optional step signature reader for multi-step SPA wizards; a change schedules an immediate rescan. */
  stepSignature?: () => string | null;
  /** Quiet period after the last mutation. Default 800 ms. */
  debounceMs?: number;
  /** Upper bound for a scan under constant mutation noise (animations). Default 5000 ms. */
  maxWaitMs?: number;
}

export interface ScanWatcher {
  start(): void;
  stop(): void;
  /** Schedule a (debounced) scan, e.g. after a fill finished. */
  schedule(): void;
  /**
   * Drop mutation records produced by our own synchronous writes (highlight outlines). Call
   * right after the write, before yielding to the event loop.
   */
  discardOwnWrites(): void;
}

// Attributes that can change what is visible / enabled; plain `style` covers display toggles.
const WATCHED_ATTRIBUTES = ['style', 'class', 'hidden', 'disabled', 'aria-hidden', 'open'];

export function createScanWatcher(opts: ScanWatcherOptions): ScanWatcher {
  const debounceMs = opts.debounceMs ?? 800;
  const maxWaitMs = opts.maxWaitMs ?? 5000;
  const isBusy = opts.isBusy ?? (() => false);
  const readStep = opts.stepSignature;
  let lastStep = readStep ? readStep() : null;
  let observer: MutationObserver | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let firstPendingAt = 0;
  // A long form takes a while to read. On a page that never keeps still it is read less often, or nobody could type in it.
  const scans = createPace({ freeMs: 50, rest: 9, mostMs: 20_000 });
  const steps = createPace({ freeMs: 10, rest: 9, mostMs: 1000 });

  const clear = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    firstPendingAt = 0;
  };

  const fire = () => {
    clear();
    if (isBusy()) return; // the end of the fill reschedules via `schedule()`
    if (readStep) lastStep = readStep();
    scans.run(opts.scan);
  };

  const schedule = (immediate = false) => {
    const now = Date.now();
    if (!firstPendingAt) firstPendingAt = now;
    if (timer !== undefined) clearTimeout(timer);
    const rest = scans.wait();
    // A new step is worth reading sooner, though never back to back.
    const wait = immediate ? rest / 9 : Math.max(rest, 0, Math.min(debounceMs, firstPendingAt + maxWaitMs - now));
    timer = setTimeout(fire, wait);
  };

  return {
    start() {
      if (observer) return;
      const Ctor = opts.doc.defaultView?.MutationObserver ?? globalThis.MutationObserver;
      observer = new Ctor(() => {
        if (isBusy()) return;
        const step = readStep && steps.wait() === 0 ? steps.run(readStep) : lastStep;
        const stepChanged = step !== lastStep;
        if (stepChanged) lastStep = step;
        schedule(stepChanged);
      });
      const root = opts.doc.documentElement ?? opts.doc;
      observer.observe(root, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: WATCHED_ATTRIBUTES,
      });
    },
    stop() {
      observer?.disconnect();
      observer = null;
      clear();
    },
    schedule,
    discardOwnWrites() {
      observer?.takeRecords();
    },
  };
}
