// Fills a row that brings up a sheet (Vant, Ant Design Mobile). A tap on a wheel's row turns the wheel to it in both
// libraries, so no finger has to be drawn. The answer counts once the sheet is confirmed and the row on the page shows it.
import { isPlaceholderOption } from '../dictionary/options';
import type { Control, OptionInfo } from '../engine/types';
import { isVisible } from '../engine/visibility';
import { clickWithoutSubmit, sameChoice } from './aria';
import { dayMissing, NO_DAY } from './day';
import { isRetired, visibleOptions, type DropdownOption } from './dropdown';
import { failed, squash } from './native/shared';
import { sheetOf, type SheetSpec } from './sheetSpecs';
import type { DatePart, Driver, DriverContext, FillIntent, FillResult, OptionMatcher } from './types';
import { waitFor } from './wait';

/** A button that says it sends its form. A choice in a sheet is never taken with one. */
const submits = (b: HTMLElement): boolean => b.getAttribute('type')?.toLowerCase() === 'submit' && b.closest('form') !== null;

const OPEN_MS = 1500;
const TURN_MS = 900;
const TAKE_MS = 1200;
/** A sheet slides in, and a tap while it moves can land beside the row. */
const SLIDE_MS = 320;

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

function readRow(control: Control): string | null {
  const spec = sheetOf(control.el);
  if (!spec) return null;
  const input = spec.valueInput ? control.el.querySelector<HTMLInputElement>(spec.valueInput) : null;
  const text = input ? squash(input.value) : squash(spec.value ? control.el.querySelector(spec.value)?.textContent : '');
  return text && !isPlaceholderOption({ label: text }) && !/^请(?:选择|输入)/.test(text) ? text : null;
}

type Level = { query: string; match: OptionMatcher };

class Sheet {
  private readonly before: Set<Element>;
  el: HTMLElement | null = null;

  constructor(
    readonly control: Control,
    readonly spec: SheetSpec,
    readonly ctx: DriverContext,
  ) {
    this.before = new Set(this.up());
  }

  private up(): HTMLElement[] {
    return Array.from(this.ctx.doc.querySelectorAll<HTMLElement>(this.spec.sheet)).filter((s) => !isRetired(s) && isVisible(s) && !s.contains(this.control.el));
  }

  wait<T>(check: () => T | null | false, ms: number): Promise<T | null> {
    return waitFor(check, { timeout: Math.min(ms, this.ctx.timeoutMs), root: this.ctx.doc, signal: this.ctx.signal });
  }

  async open(): Promise<boolean> {
    const { control, spec } = this;
    control.el.scrollIntoView?.({ block: 'center' });
    const tap = (spec.valueInput ? control.el.querySelector(spec.valueInput) : null) ?? control.el.querySelector('.adm-list-item') ?? control.el;
    clickWithoutSubmit(this.ctx.attempt === 1 ? tap : control.el);
    this.el = await this.wait(() => this.up().find((s) => !this.before.has(s)) ?? null, OPEN_MS);
    if (this.el) await pause(SLIDE_MS);
    return this.el !== null;
  }

  columns(): HTMLElement[] {
    return this.el ? Array.from(this.el.querySelectorAll<HTMLElement>(this.spec.column)) : [];
  }

  rows(within: Element, selector: string): DropdownOption[] {
    return visibleOptions(within, selector).filter((o) => o.info.label && !isPlaceholderOption(o.info));
  }

  /** Every row of a wheel, in sight or not: a wheel draws them all and clips what is outside. */
  wheel(column: HTMLElement): { el: HTMLElement; info: OptionInfo }[] {
    return Array.from(column.querySelectorAll<HTMLElement>(this.spec.item))
      .filter((el) => !/disabled/.test(el.getAttribute('class') ?? ''))
      .map((el) => ({ el, info: { label: squash(el.textContent) } }));
  }

  async turn(column: HTMLElement, label: string): Promise<boolean> {
    const row = (): HTMLElement | null => this.wheel(column).find((r) => r.info.label === label)?.el ?? null;
    const middle = (): boolean => squash(column.querySelector(this.spec.picked)?.textContent) === label;
    if (middle()) return true;
    const el = row();
    if (!el) return false;
    clickWithoutSubmit(el);
    return (await this.wait(() => middle() || null, TURN_MS)) !== null;
  }

  /** The button that takes the choice: the library's own, or one the page added that says so. */
  private confirmButton(): HTMLElement | null {
    if (!this.el) return null;
    const own = this.el.querySelector<HTMLElement>(this.spec.confirm) ?? (this.spec.calendar ? this.el.querySelector<HTMLElement>(this.spec.calendar.confirm) : null);
    if (own) return own;
    return Array.from(this.el.querySelectorAll<HTMLElement>('button, [role=button]')).find((b) => /^(?:确\s*定|确\s*认|完\s*成|保\s*存|OK|Done|Confirm)$/i.test(squash(b.textContent)) && isVisible(b) && !submits(b)) ?? null;
  }

  gone(): boolean {
    return !this.el || !this.el.isConnected || isRetired(this.el) || !isVisible(this.el);
  }

  async take(holds: (shown: string) => boolean): Promise<FillResult> {
    const read = (): string | null => readRow(this.control);
    if (!this.gone()) {
      const ok = this.confirmButton();
      if (ok) clickWithoutSubmit(ok);
    }
    const shown = await this.wait(() => {
      const now = read();
      return now && holds(now) ? now : null;
    }, TAKE_MS);
    if (!shown) {
      await this.dismiss();
      return failed('the row did not take the choice', read());
    }
    await this.wait(() => this.gone() || null, TAKE_MS);
    if (!this.gone()) await this.dismiss();
    return { ok: true, observed: shown };
  }

  async dismiss(): Promise<void> {
    if (this.gone()) return;
    const out = this.el!.querySelector<HTMLElement>(this.spec.cancel);
    if (out) clickWithoutSubmit(out);
    else {
      const veil = Array.from(this.ctx.doc.querySelectorAll<HTMLElement>('.van-overlay, .adm-mask')).filter(isVisible).pop();
      if (veil) clickWithoutSubmit(veil);
    }
    await waitFor(() => this.gone() || null, { timeout: TAKE_MS, root: this.ctx.doc });
  }
}

const levelsOf = (intent: Extract<FillIntent, { kind: 'choice' }>): Level[] => [intent, ...(intent.wider ?? []), ...(intent.fallbacks ?? [])];
const noOption = (what: string): FillResult => ({ ok: false, observed: null, outcome: 'no_option', detail: `nothing on the sheet for ${what}` });
const several = (candidates: string[]): FillResult => ({ ok: false, observed: null, outcome: 'needs_review', candidates });

// ---- one answer --------------------------------------------------------------------------------------------------------

async function pickOne(s: Sheet, levels: Level[]): Promise<FillResult> {
  const columns = s.columns();
  const wheel = columns.length > 0 ? s.wheel(columns[0]!) : [];
  const rows = wheel.length > 0 ? wheel : s.rows(s.el!, s.spec.listItem);
  if (columns.length > 1) return failed('the sheet asks for more than one thing');
  for (const level of levels) {
    const m = level.match(rows.map((r) => r.info));
    if (m.status === 'ambiguous') return several(m.candidates.map((i) => rows[i]?.info.label ?? '').filter(Boolean));
    if (m.status !== 'matched') continue;
    const { el, info } = rows[m.index]!;
    if (wheel.length > 0) {
      if (!(await s.turn(columns[0]!, info.label))) return failed('the wheel would not turn to the answer');
    } else clickWithoutSubmit(el);
    return s.take((shown) => sameChoice(shown, info.label));
  }
  return noOption(levels[0]?.query ?? '');
}

async function pickSeveral(s: Sheet, items: Level[]): Promise<FillResult> {
  const boxes = s.rows(s.el!, s.spec.tick);
  if (boxes.length === 0) return items.length === 1 ? pickOne(s, items) : failed('the sheet takes one answer');
  const wanted: DropdownOption[] = [];
  for (const item of items) {
    const m = item.match(boxes.map((b) => b.info));
    if (m.status === 'ambiguous') return several(m.candidates.map((i) => boxes[i]?.info.label ?? '').filter(Boolean));
    if (m.status !== 'matched') return noOption(item.query);
    wanted.push(boxes[m.index]!);
  }
  const isOn = (el: Element): boolean => el.matches(s.spec.ticked) || el.querySelector(s.spec.ticked) !== null;
  for (const { el } of wanted) {
    if (isOn(el)) continue;
    clickWithoutSubmit(el);
    if (!(await s.wait(() => isOn(el) || null, TURN_MS))) return failed('a box on the sheet would not tick');
  }
  return s.take((shown) => wanted.every((w) => shown.includes(w.info.label)));
}

// ---- places ------------------------------------------------------------------------------------------------------------

const bare = (name: string): string => name.replace(/\s+/g, '').replace(/(?:特别行政区|维吾尔自治区|壮族自治区|回族自治区|自治区|自治州|自治县|省|市|区|县|盟|旗)$/u, '');
function placeIn(name: string, labels: string[]): number {
  const same = labels.findIndex((l) => squash(l) === squash(name));
  if (same >= 0) return same;
  const alike = labels.flatMap((l, i) => (bare(l) === bare(name) ? [i] : []));
  return alike.length === 1 ? alike[0]! : -1;
}

/** 上海市 / 上海市 / 徐汇区 on a chain that names the city twice, though the resume says it once. */
const MUNICIPALITIES = new Set(['北京', '上海', '天津', '重庆']);

async function pickPlace(s: Sheet, path: string[]): Promise<FillResult> {
  const chosen: string[] = [];
  const left = [...path];
  const nextOf = (labels: string[]): number => {
    if (left.length > 0) {
      const at = placeIn(left[0]!, labels);
      if (at >= 0) {
        left.shift();
        return at;
      }
    }
    const last = chosen[chosen.length - 1];
    if (last && MUNICIPALITIES.has(bare(last))) {
      const again = labels.findIndex((l) => bare(l) === bare(last) || l === '市辖区');
      if (again >= 0) return again;
    }
    return -1;
  };

  if (s.columns().length > 0) {
    // One column may name the city alone, without its province.
    if (s.columns().length === 1) {
      const labels = s.wheel(s.columns()[0]!).map((r) => r.info.label);
      const at = [...path].reverse().map((name) => placeIn(name, labels)).find((i) => i >= 0);
      if (at === undefined) return noOption(path.join(' / '));
      if (!(await s.turn(s.columns()[0]!, labels[at]!))) return failed('the wheel would not turn to the place');
      return s.take((shown) => sameChoice(shown, labels[at]!));
    }
    for (let i = 0; i < s.columns().length; i++) {
      // The next wheel is filled anew for what the one before it says.
      const column = s.columns()[i]!;
      const labels = s.wheel(column).map((r) => r.info.label);
      if (labels.length === 0) break;
      const at = nextOf(labels);
      // The form wants a level the resume does not name: whatever the wheel stands on is not the applicant's.
      if (at < 0) return left.length > 0 ? noOption(left[0]!) : { ok: false, observed: null, outcome: 'needs_review', candidates: labels.slice(0, 5), detail: 'the form asks for a place below what the resume says' };
      if (!(await s.turn(column, labels[at]!))) return failed('the wheel would not turn to the place');
      chosen.push(labels[at]!);
      await pause(60);
    }
    return s.take((shown) => chosen.some((c) => shown.includes(bare(c))));
  }

  for (let level = 0; level < 5; level++) {
    const panel = (): HTMLElement | null => Array.from(s.el!.querySelectorAll<HTMLElement>(s.spec.chain)).filter((p) => isVisible(p) && p.getBoundingClientRect().width > 0).pop() ?? null;
    const known = chosen.join('/');
    const rows = await s.wait(() => {
      const p = panel();
      const now = p ? s.rows(p, s.spec.chainItem) : [];
      return now.length > 0 && !now.some((r) => known !== '' && r.info.label === chosen[chosen.length - 1] && !MUNICIPALITIES.has(bare(r.info.label))) ? now : null;
    }, OPEN_MS);
    if (!rows) return level === 0 ? pickOne(s, path.slice().reverse().map((query) => ({ query, match: exactly(query) }))) : s.take((shown) => shown.includes(bare(chosen[chosen.length - 1]!)));
    const at = nextOf(rows.map((r) => r.info.label));
    if (at < 0) return left.length > 0 ? noOption(left[0]!) : { ok: false, observed: null, outcome: 'needs_review', candidates: rows.slice(0, 5).map((r) => r.info.label), detail: 'the form asks for a place below what the resume says' };
    chosen.push(rows[at]!.info.label);
    clickWithoutSubmit(rows[at]!.el);
    // The last level closes the sheet by itself.
    if (await s.wait(() => s.gone() || null, SLIDE_MS + 150)) break;
  }
  return s.take((shown) => shown.includes(bare(chosen[chosen.length - 1] ?? '')));
}

const exactly = (name: string): OptionMatcher => (options) => {
  const index = placeIn(name, options.map((o) => o.label));
  return index < 0 ? { status: 'none' } : { status: 'matched', index, confidence: 1 };
};

// ---- dates -------------------------------------------------------------------------------------------------------------

const numberIn = (label: string): number => Number(/\d+/.exec(label)?.[0] ?? NaN);

/** 2024-06-30, 2024/6, 2024年6月30日: the year and month it must say, and the day where one was turned. */
function saysDate(shown: string, want: DatePart, columns: number): boolean {
  const n = (shown.match(/\d+/g) ?? []).map(Number);
  if (n[0] !== want.year) return false;
  if (columns >= 2 && n[1] !== want.month) return false;
  return columns < 3 || n[2] === want.day;
}

async function pickDate(s: Sheet, want: DatePart): Promise<FillResult> {
  const count = s.columns().length;
  if (count === 0) return s.spec.calendar && s.el!.querySelector(s.spec.calendar.month) ? pickDay(s, want) : failed('the sheet holds no date');
  if (count >= 3 && want.day === undefined) return dayMissing(readRow(s.control), NO_DAY);
  if (count > 3) return failed('the sheet asks for a time as well');
  const asked = [want.year, want.month, want.day].slice(0, count);
  for (const [i, n] of asked.entries()) {
    // The years on offer decide the months, and the months the days: each wheel is read once the one before has stopped.
    const column = s.columns()[i]!;
    const row = await s.wait(() => s.wheel(column).find((r) => numberIn(r.info.label) === n) ?? null, 400);
    if (!row) return noOption(want.display);
    if (!(await s.turn(column, row.info.label))) return failed('the wheel would not turn to the date');
    await pause(60);
  }
  return s.take((shown) => saysDate(shown, want, count));
}

/** Vant's calendar lists its months one below another. It covers half a year unless the page says otherwise. */
async function pickDay(s: Sheet, want: DatePart): Promise<FillResult> {
  const spec = s.spec.calendar!;
  if (want.day === undefined) return dayMissing(readRow(s.control), NO_DAY);
  const month = Array.from(s.el!.querySelectorAll<HTMLElement>(spec.month)).find((m) => {
    const n = (m.querySelector(spec.title)?.textContent ?? '').match(/\d+/g)?.map(Number) ?? [];
    return n.includes(want.year) && n.includes(want.month);
  });
  if (!month) return noOption(want.display);
  month.scrollIntoView?.({ block: 'start' });
  // A month's days are drawn only once it comes near.
  const day = await s.wait(() => Array.from(month.querySelectorAll<HTMLElement>(spec.day)).find((d) => numberIn(squash(d.textContent)) === want.day && !/disabled/.test(d.className)) ?? null, TURN_MS);
  if (!day) return noOption(want.display);
  clickWithoutSubmit(day);
  await pause(60);
  return s.take((shown) => {
    const n = (shown.match(/\d+/g) ?? []).map(Number);
    return n.includes(want.month) && n.includes(want.day!);
  });
}

// ---- driver ------------------------------------------------------------------------------------------------------------

async function run(s: Sheet, intent: FillIntent): Promise<FillResult> {
  switch (intent.kind) {
    case 'choice':
      return pickOne(s, levelsOf(intent));
    case 'multi':
      return pickSeveral(s, intent.items);
    case 'cascade':
      return pickPlace(s, intent.path);
    case 'date':
      return pickDate(s, intent);
    default:
      return failed(`unsupported intent for a sheet: ${intent.kind}`);
  }
}

async function fill(control: Control, intent: FillIntent, ctx: DriverContext): Promise<FillResult> {
  const spec = sheetOf(control.el);
  if (!spec) return failed('not a row of a known library');
  const now = readRow(control);
  if (now && intent.kind === 'choice' && intent.match([{ label: now }]).status === 'matched') return { ok: true, observed: now };
  if (now && intent.kind === 'date' && saysDate(now, intent, intent.day === undefined ? 2 : 3)) return { ok: true, observed: now };
  const s = new Sheet(control, spec, ctx);
  try {
    if (!(await s.open())) return failed('no sheet came up', now);
    const result = await run(s, intent);
    if (!result.ok) await s.dismiss();
    return result.ok ? result : { ...result, observed: readRow(control) };
  } catch (error) {
    await s.dismiss();
    return failed(error instanceof Error ? error.message : String(error), readRow(control));
  }
}

export const sheetDriver: Driver = {
  id: 'phone-sheet',
  lib: 'sheet',
  kinds: ['select', 'date', 'cascader'],
  match: (c) => sheetOf(c.el) !== null,
  fill,
  read: readRow,
};
