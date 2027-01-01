/// <reference types="chrome" />
// A long form that another script keeps changing while it is filled: the page has to stay usable, and the answers right.
// Seen on a real campus form, which stood still for 45 seconds, twice.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { fillFixture } from './helpers';

/** A form as long as a campus one: many questions nobody can answer, deep in boxes, and schools that are added one by one. */
function longForm(page: Page, [batches, every]: readonly [number, number]): Promise<void> {
  return page.evaluate(([batches, every]) => {
    const wrap = (inner: string, deep = 8): string => (deep === 0 ? inner : `<div class="w w${deep}">${wrap(inner, deep - 1)}</div>`);
    const box = (label: string, id: string) => wrap(`<div class="item"><label for="${id}">${label}</label><div class="ctl"><input id="${id}"></div></div>`);
    const card = (n: number) => `<div class="card">${[['学校名称', 'school'], ['专业', 'major'], ['开始时间', 'from'], ['结束时间', 'to']].map(([l, k]) => box(l!, `${k}-${n}`)).join('')}</div>`;
    document.querySelectorAll('form').forEach((f) => f.remove());
    const form = document.createElement('form');
    form.innerHTML = `<section><h2>基本信息</h2>${box('姓名', 'name')}${box('邮箱', 'mail')}</section><section id="edu"><h2>教育经历</h2><div id="cards">${card(0)}</div><button type="button" id="more">添加教育经历</button></section><section id="other"><h2>补充问题</h2>${Array.from({ length: 260 }, (_, i) => box(`补充说明第${i + 1}项`, `q-${i}`)).join('')}</section>`;
    document.body.prepend(form);
    let n = 1;
    document.getElementById('more')!.addEventListener('click', () => setTimeout(() => document.getElementById('cards')!.insertAdjacentHTML('beforeend', card(n++)), 300));
    const w = window as unknown as { gaps: number[]; last: number };
    w.gaps = [];
    w.last = performance.now();
    setInterval(() => {
      const now = performance.now();
      if (now - w.last > 100) w.gaps.push(Math.round(now - w.last));
      w.last = now;
    }, 20);
    // The other script: small changes, each finished before the next begins.
    const items = [...document.querySelectorAll('#other .item')];
    let at = 0;
    setInterval(async () => {
      for (let k = 0; k < batches!; k++) {
        items[at++ % items.length]!.classList.toggle('seen');
        await Promise.resolve();
      }
    }, every!);
  }, [batches, every]);
}

const SCRIPTS = { 'nothing else going on': [0, 1000], 'a script at work all the time': [10, 50], 'a script changing 400 things at once': [400, 2500] } as const;

for (const [name, work] of Object.entries(SCRIPTS)) {
  test(`a long form stays usable while it is filled: ${name}`, async ({ context, serviceWorker }) => {
    test.setTimeout(150_000);
    const { page, report } = await fillFixture(context, serviceWorker, 'questions-zh', 'zh-CN', {
      beforeFill: async (p) => {
        await longForm(p, work);
        await p.waitForTimeout(6000);
        return { snapshot: {}, readings: {}, coverage: {} };
      },
    });
    const gaps = await page.evaluate(() => (window as unknown as { gaps: number[] }).gaps);
    if (process.env.RAF_SHOTS) await page.screenshot({ path: `${process.env.RAF_SHOTS}/busy-${work[0]}.png` });
    console.log(`BUSY ${name}: worst ${Math.max(0, ...gaps)} ms, blocked ${gaps.reduce((a, b) => a + b, 0)} ms in ${gaps.length}; filled ${report.fields.filter((f) => f.outcome === 'filled').length} [${gaps.join(' ')}]`);
    await expect(page.locator('#name')).toHaveValue('林知远');
    // The records it had to add, with what belongs in them.
    for (const n of [0, 1]) await expect(page.locator(`#school-${n}`)).not.toHaveValue('');
    expect(Math.max(0, ...gaps)).toBeLessThan(1500);
  });
}
