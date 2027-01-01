import { describe, expect, it } from 'vitest';
import { animationsDone, breathe, nextFrame, waitFor } from '../../../src/drivers/wait';

describe('breathe', () => {
  it('lets what the page has waiting go first, without a timer a hidden tab would hold back', async () => {
    const order: string[] = [];
    const channel = new MessageChannel();
    channel.port1.onmessage = () => order.push('page');
    channel.port2.postMessage(0);
    await breathe();
    order.push('us');
    expect(order).toEqual(['page', 'us']);
    channel.port1.close();
  });
});

describe('waitFor', () => {
  it('resolves immediately when the probe already hits', async () => {
    expect(await waitFor(() => 'ready')).toBe('ready');
  });

  it('wakes on a DOM mutation well before the polling interval', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const started = Date.now();
    setTimeout(() => host.appendChild(document.createElement('span')), 5);
    const found = await waitFor(() => host.querySelector('span'), { root: host, interval: 1000, timeout: 2000 });
    expect(found).toBeInstanceOf(HTMLSpanElement);
    expect(Date.now() - started).toBeLessThan(500);
    host.remove();
  });

  it('falls back to polling for changes the observer cannot see', async () => {
    let n = 0;
    const out = await waitFor(() => (++n >= 3 ? n : null), { interval: 10, timeout: 1000 });
    expect(out).toBe(3);
  });

  it('does not hold the page up when a look takes long and another script changes the page all the time', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    let looks = 0;
    const waiting = waitFor(
      () => {
        looks++;
        const until = performance.now() + 10;
        while (performance.now() < until);
        return host.querySelector('b');
      },
      { root: host, timeout: 3000 },
    );
    const started = performance.now();
    // One task of the page's own: 200 changes, each finished before the next begins. Nothing can come between them.
    for (let i = 0; i < 200; i++) {
      host.classList.toggle('x');
      await Promise.resolve();
    }
    expect(performance.now() - started).toBeLessThan(400);
    expect(looks).toBeLessThan(15);
    host.append(document.createElement('b'));
    const added = performance.now();
    expect(await waiting).not.toBeNull();
    expect(performance.now() - added).toBeLessThan(400);
    host.remove();
  });

  it('still looks at once after every change when looking is quick', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const seen: string[] = [];
    const waiting = waitFor(() => void seen.push(host.className), { root: host, timeout: 40, interval: 1000 });
    for (const c of ['a', 'b', 'c']) {
      host.className = c;
      await Promise.resolve();
      await Promise.resolve();
    }
    expect(seen).toEqual(['', 'a', 'b', 'c']);
    await waiting;
    host.remove();
  });

  it('resolves null on timeout', async () => {
    expect(await waitFor(() => false, { timeout: 60, interval: 10 })).toBeNull();
  });

  it('treats a throwing probe as not ready, and keeps 0 / empty string as hits', async () => {
    let n = 0;
    const out = await waitFor(
      () => {
        if (++n < 2) throw new Error('boom');
        return 0;
      },
      { interval: 10, timeout: 500 },
    );
    expect(out).toBe(0);
  });

  it('nextFrame resolves', async () => {
    await expect(nextFrame()).resolves.toBeUndefined();
  });
});

describe('animationsDone', () => {

  const fake = (animations: { playState: string; finished: Promise<unknown>; iterations?: number }[]) => {
    const el = document.createElement('div');
    Object.defineProperty(el, 'getAnimations', {
      value: () => animations.map((a) => ({ ...a, effect: { getComputedTiming: () => ({ iterations: a.iterations ?? 1 }) } })),
    });
    return el;
  };

  it('waits for a slide to finish, not for a spinner that never does', async () => {
    let end!: () => void;
    const slide = new Promise<void>((r) => (end = r));
    const el = fake([{ playState: 'running', finished: slide }, { playState: 'running', finished: new Promise(() => {}), iterations: Infinity }]);
    let done = false;
    const waiting = animationsDone(el, 5000).then(() => (done = true));
    await new Promise((r) => setTimeout(r, 30));
    expect(done).toBe(false);
    end();
    await waiting;
    expect(done).toBe(true);
  });

  it('gives up at the cap, and returns at once where nothing animates', async () => {
    const started = performance.now();
    await animationsDone(fake([{ playState: 'running', finished: new Promise(() => {}) }]), 80);
    expect(performance.now() - started).toBeGreaterThanOrEqual(70);
    await animationsDone(document.createElement('div'), 5000);
  });
});
