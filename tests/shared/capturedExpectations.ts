// Loading and scoring of real-page samples in fixtures/captured/<ats>/<name>/ (never committed).
// A sample takes part once a hand-written expected.json sits next to the capture.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FillReport, FillTiming } from '../../src/engine/types';
import { DEFAULT_LOCALE, parseDevice, type CaptureDevice } from '../../scripts/capture/device.ts';
import { coverageOf, type TriageCounts, type TriageTag } from './coverageTriage.ts';
import type { ReplayOptions } from './harReplay.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
/** RAF_CAPTURED_DIR: the samples of another checkout, read where they are. */
export const CAPTURED_DIR = process.env.RAF_CAPTURED_DIR || path.join(ROOT, 'fixtures', 'captured');
export const ACCURACY_FILE = path.join(ROOT, 'test-results', 'captured-accuracy.json');

export interface CapturedField {
  /** Finds the control(s); open shadow roots are searched too. */
  selector: string;
  /** Exact expected reading. Files and multi-checkboxes read as arrays. */
  expect?: unknown;
  /** Instead of `expect`, when the exact format is the site's business, e.g. a formatted phone number. */
  contains?: string;
  /**
   * Instead of `expect`, for what a site shows once it took the value. Some upload widgets remove the file
   * input and show progress instead, so `selector` names any element, not a control, and must match one.
   */
  exists?: true;
  /**
   * The control this field is about, when `selector` reads something else: with `exists`, or where the page
   * keeps what it took outside the box, as an upload widget that swaps its file box for an empty one.
   */
  control?: string;
  /** Checked on the static snapshot: the classification this control must get. */
  fieldKey?: string;
  /** Not a field of its own: the page changes it when another one is filled. It must show this, with no report row. */
  follows?: true;
  /** On an entry the fill adds: the page before the fill has no such control to judge. Replays still check it. */
  added?: true;
  /**
   * The snapshot was taken after the recording sent the file, and the page swapped the box for its list of files
   * (BambooHR): the snapshot has no box to judge. Replays still check it.
   */
  goneInSnapshot?: true;
  /**
   * The control keeps its answer as text with no input behind it (a date on wheels): `selector` names the boxes
   * showing it, read as their text, two of them as a start and an end joined by ' ~ '.
   */
  shown?: true;
  /** Only the running page shows what this box is, by a value a snapshot does not keep. Replays still check it. */
  liveOnlyKey?: true;
  /**
   * Holds part of the answer: a list that takes several, with the resume's answers it offers ticked while others
   * are not on it, or a span with no word for "still going", holding only its start. What went in stays, and the
   * report row must say needs_review so the applicant hears of the rest.
   */
  partial?: true;
  /**
   * A search box with no row in the resume's words (Moka has no major called 计算机科学): it holds the nearest row
   * the site offers, and the report row must say needs_review so the applicant checks the name the site picked.
   */
  picked?: true;
}

export interface LocatedEntry {
  selector: string;
}

/** Keeps what the field should hold, so moving it back to `fields` is a small edit. */
export interface KnownGap extends CapturedField {
  reason: string;
  /** Answers come from a search service a replay does not have: a gap in a replay, a field on the live page. */
  live?: true;
  /** As on `LeaveEmpty`, for a gap with no `fieldKey`. */
  triage?: TriageTag;  /** Matches its report row's label, when the page words it so that the entry's own label is not part of it. */
  labelRe?: string;
  /** In a card the fill adds, so the snapshot, taken before any fill, has no box for it. */
  added?: true;
}

/** A control that is right to leave alone. Every control on a sample's page needs a verdict. */
export interface LeaveEmpty extends LocatedEntry {
  reason: string;
  /** The field this really is, when the resume just has nothing for it. Any other key is a wrong guess. */
  fieldKey?: string;
  /** Why it stays empty, for an entry with no `fieldKey`; see `coverageTriage.ts`. */
  triage?: TriageTag;  /** Matches its report row's label, when the page words it so that the entry's own label is not part of it. */
  labelRe?: string;
  /** In a card the fill adds, so the snapshot, taken before any fill, has no box for it. */
  added?: true;
}

/**
 * Must stay empty and be reported needs_review / no_option. The regex matches the report row's label. `shown` and
 * `added` mean what they do on a `CapturedField`.
 */
export interface ReviewEntry extends LocatedEntry, Pick<CapturedField, 'shown' | 'added'> {
  labelRe: string;
  /** The row's resume path, as `work[1].period`, when entries of a section put several rows under one label. */
  source?: string;
  /**
   * The page showed an answer of its own before the fill (Zoho starts its work-rights list on one): instead of staying
   * empty, the box must show that same answer after the fill, and the row must say the answer was held.
   */
  held?: true;
}

export interface CapturedExpected {
  __resume: string;
  __adapter?: string;
  __review?: Record<string, ReviewEntry>;
  /** Report rows whose label matches may never be `filled`. */
  __traps?: string[];
  /** Not filled yet. They must stay empty and count as not correct. */
  __knownGaps?: Record<string, KnownGap>;
  /** Must equal the number of gaps: fixing one forces this number down, adding one needs a deliberate edit. */
  __knownGapsMax: number;
  /** Must not change, and may not be reported filled. */
  __leaveEmpty?: Record<string, LeaveEmpty>;
  /**
   * An input the page keeps for itself and changes on its own as the form is edited: Feishu counts its edits in a
   * hidden one, and a drawer's search box keeps what was typed to search. What it holds is the page's business, so
   * its changes are not the fill's. No field of the form, it needs no verdict, and every box the selector finds is
   * covered.
   */
  __pageOwn?: Record<string, LeaveEmpty>;
  /** A banner the applicant answers first, which covers the FAB. Clicked in the replay only, where nothing leaves. */
  __banner?: string;
  /**
   * The button that shows the form on the same page, as `pnpm capture --open` pressed it (BambooHR's "Apply for This
   * Job"). A replay presses it before it looks for the form; the snapshot already shows the form.
   */
  __open?: string;
  /**
   * `post`: the site shows the form only in answer to a form posted back to the page's address, as Jobvite does with
   * its consent, which the applicant gave while recording. A replay arrives with that recorded post.
   */
  __arrive?: 'post';
  /**
   * `recorded`: the recording holds the answer to the page's upload (the applicant chose the sample's file while
   * recording), so a replay answers it from there and no stub of ours stands in.
   */
  __uploads?: 'recorded';
  /**
   * Session storage a signed-in visitor has on the page's origin, with made-up values: the sign-in the recorded page
   * read its answers with (Oracle Recruiting's `vt`). A replay puts it in place before the page's scripts run.
   */
  __sessionStorage?: Record<string, string>;
  /**
   * A step form that keeps every step on the page and hides all but the one showing (Moka on a phone): the boxes of
   * its steps. The static checks show them all, so each control is judged as it will be once its step comes up.
   */
  __hiddenSteps?: string;
  /** Must equal the number of wrong guesses, as with `__knownGapsMax`. */
  __wrongGuessesMax?: number;
  fields: Record<string, CapturedField>;
  /** Entries a page keeps in a list once saved, in the order shown. Each has to show all its texts. */
  __entries?: Record<string, { selector: string; section: string; shows: string[][] }>;
}

export interface CapturedSample {
  ats: string;
  name: string;
  dir: string;
  url: string;
  /** Read in place behind a login, so there is no recording to replay: it runs on its snapshot. */
  readInPlace: boolean;
  /** Replayed on the same device and locale it was captured with. */
  device: CaptureDevice;
  locale: string;
  expected: CapturedExpected;
  /** What the tab held in session storage when recording began, for a logged-in capture. */
  storage?: CapturedStorage;
}

/** Every sample with an expected.json. Captures without one are not ready yet and are left out. */
export function listSamples(root: string = CAPTURED_DIR): CapturedSample[] {
  if (!existsSync(root)) return [];
  const out: CapturedSample[] = [];
  for (const ats of readdirSync(root)) {
    const atsDir = path.join(root, ats);
    for (const name of existsSync(atsDir) ? readdirSync(atsDir) : []) {
      const dir = path.join(atsDir, name);
      const file = path.join(dir, 'expected.json');
      if (!existsSync(file)) continue;
      const meta = JSON.parse(readFileSync(path.join(dir, 'meta.json'), 'utf8')) as {
        url: string;
        harEntries?: number;
        device?: string;
        locale?: string;
      };
      out.push({
        ats,
        name,
        dir,
        url: meta.url,
        readInPlace: meta.harEntries === 0,
        // Captures from before these were recorded were all desktop, in en-AU.
        device: parseDevice(meta.device),
        locale: meta.locale ?? DEFAULT_LOCALE,
        expected: JSON.parse(readFileSync(file, 'utf8')) as CapturedExpected,
        ...(capturedStorage(dir) ? { storage: capturedStorage(dir)! } : {}),
      });
    }
  }
  return out;
}

// ------------------------------------------------------------------------------------------ scoring

export type Reading = string | boolean | string[] | null;

export interface ControlChange {
  key: string;
  before: string;
  after: string;
}

export interface Inspection {
  /** Control key → value, for every control on the page. */
  snapshot: Record<string, string>;
  /** Locator name → what the control holds now. Null: the selector found nothing. */
  readings: Record<string, Reading>;
  /** Locator name → the control keys its selector covers. */
  coverage: Record<string, string[]>;
}

export interface WrongField {
  label: string;
  expected: unknown;
  actual: Reading;
}

export interface SampleScore {
  sample: string;
  mode: string;
  /** Rows written before this was recorded are desktop. */
  device: CaptureDevice;
  /** The page the sample was captured from: a phone and a desktop capture of one page are compared. */
  url?: string;
  /** From the click to the last field, as the fill itself reports it. */
  fillMs: number;
  /** Where that time went, as the fill reports it. */
  timing?: FillTiming;
  fields: number;
  correct: number;
  /** Stayed empty although a value was expected. */
  missing: string[];
  /** Holds something else than expected. Never acceptable. */
  wrong: WrongField[];
  /** Changed although nothing in `fields` covers them. Never acceptable. */
  extras: ControlChange[];
  gaps: string[];
  /** Gaps counted as fields because this run was on the live page. */
  liveFields: number;
  /** A selector that no longer finds anything: the page changed or the sample is stale. */
  stale: string[];
  trapsFilled: string[];
  reviewProblems: string[];
  /**
   * Correct fields the fill only reached once the replay showed the steps the page held back (`__hiddenSteps`), playing
   * an applicant who answered what no resume does. Counted in `correct`, and named so that share stays visible.
   */
  revealedOnly?: string[];
  /** The report says filled but read nothing back. The report must not claim what it cannot see. */
  falselyFilled: string[];
  /** The page holds the right value, yet the report says otherwise. A user would redo work that is done. */
  falselyFailed: string[];
  leaveEmpty: number;
  /** Should have stayed empty, and did not. */
  touched: string[];
  /**
   * A control with no such field that the engine still named a field for. Nothing was filled, but the user is
   * shown a nonsense suggestion, and a higher score would have filled it.
   */
  wrongGuesses: string[];
  outcomes: FillReport['counts'];
  /** How many of the page's controls fell in each triage category; rows recorded before triage have none. */
  triage?: TriageCounts;
}

export const isEmptyReading = (r: Reading): boolean => r === null || r === '' || r === false || (Array.isArray(r) && r.length === 0);

function matches(field: CapturedField, actual: Reading): boolean {
  if (field.exists) return actual === true;
  if (field.contains !== undefined) return typeof actual === 'string' && actual.includes(field.contains);
  return JSON.stringify(actual) === JSON.stringify(field.expect);
}

export const squashLabel = (s: string): string => s.replace(/[*\s]+/g, ' ').trim().toLowerCase();

/** The report's row for a field: by field key, or else by its label. A filled row wins over a later failed one. */
export function rowsOf(report: FillReport, label: string, fieldKey?: string): FillReport['fields'] {
  const wanted = squashLabel(label);
  return report.fields.filter((f) => {
    if (fieldKey && f.fieldKey === fieldKey) return true;
    return squashLabel(f.label ?? '').includes(wanted);
  });
}

/**
 * The report rows of an entry: those its `labelRe` matches when it has one (a label that is part of another, as a
 * language card's 是否可作为工作语言 inside 英语是否可作为工作语言), else those whose label holds the entry's own.
 */
function entryRows(report: FillReport, label: string, labelRe: string | undefined): FillReport['fields'] {
  if (!labelRe) return rowsOf(report, label);
  const regex = new RegExp(labelRe, 'i');
  return report.fields.filter((f) => regex.test(f.label ?? ''));
}

/** Every selector that gives a control on the page its verdict. */
export function verdictSelectors(expected: CapturedExpected): string[] {
  const of = (f: CapturedField): string[] => {
    if (f.added || f.goneInSnapshot) return [];
    if (f.control) return [f.control];
    return f.exists || f.follows ? [] : [f.selector];
  };
  return [
    ...Object.values(expected.fields).flatMap(of),
    ...Object.values(expected.__knownGaps ?? {}).flatMap(of),
    ...Object.values(expected.__review ?? {}).flatMap((r) => (r.added ? [] : [r.selector])),
    ...Object.values(expected.__leaveEmpty ?? {}).flatMap((r) => (r.added ? [] : [r.selector])),
  ];
}

export function changedControls(before: Inspection['snapshot'], after: Inspection['snapshot']): ControlChange[] {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  const out: ControlChange[] = [];
  for (const key of keys) {
    const b = before[key] ?? '';
    const a = after[key] ?? '';
    if (a !== b) out.push({ key, before: b, after: a });
  }
  return out;
}

/**
 * Controls with no id or name are keyed by their order (`checkbox=~2`), so one the fill adds, on an entry it adds,
 * moves the numbers of those after it. Such a group is forgiven only when it grew, and the values nothing covers,
 * read in order, are the ones from before with only empty controls slipped in between. A tick that moved from one
 * box to another is still a change.
 */
function withoutRenumbering(changes: ControlChange[], before: Inspection['snapshot'], after: Inspection['snapshot'], covered: Set<string>): ControlChange[] {
  const base = (key: string): string => key.replace(/~\d+$/, '');
  const ordinal = (key: string): number => Number(/~(\d+)$/.exec(key)?.[1] ?? 0);
  const keysOf = (snapshot: Inspection['snapshot'], of: string): string[] =>
    Object.keys(snapshot)
      .filter((key) => base(key) === of)
      .sort((a, b) => ordinal(a) - ordinal(b));
  const valuesOf = (snapshot: Inspection['snapshot'], of: string): string[] =>
    keysOf(snapshot, of)
      .filter((key) => !covered.has(key))
      .map((key) => snapshot[key] ?? '');
  /** `was` read in order inside `now`, where whatever `now` holds besides is empty. */
  const onlyEmptiesAdded = (was: string[], now: string[]): boolean => {
    let i = 0;
    for (const value of now) {
      if (i < was.length && value === was[i]) i++;
      else if (value !== '') return false;
    }
    return i === was.length;
  };
  const moved = new Set(
    [...new Set(changes.map((c) => base(c.key)))].filter(
      (of) => keysOf(after, of).length > keysOf(before, of).length && onlyEmptiesAdded(valuesOf(before, of), valuesOf(after, of)),
    ),
  );
  return changes.filter((c) => !moved.has(base(c.key)));
}

/**
 * `reached`: the page as the fill left it before the replay showed the steps the page held back, when it did. A field
 * right in the end but not there is one the fill only reached through that stand-in.
 */
export function scoreSample(
  sample: { ats: string; name: string; expected: CapturedExpected; device?: CaptureDevice; url?: string },
  mode: string,
  before: Inspection,
  after: Inspection,
  report: FillReport,
  reached?: Inspection,
): SampleScore {
  const { expected } = sample;
  const missing: string[] = [];
  const wrong: WrongField[] = [];
  const stale: string[] = [];
  const falselyFailed: string[] = [];
  const revealedOnly: string[] = [];
  let correct = 0;

  const allGaps = Object.entries(expected.__knownGaps ?? {});
  const liveFields = mode === 'live' ? allGaps.filter(([, gap]) => gap.live) : [];
  const checked: Record<string, CapturedField> = { ...expected.fields, ...Object.fromEntries(liveFields) };

  for (const [label, field] of Object.entries(checked)) {
    const actual = after.readings[label] ?? null;
    if (matches(field, actual)) {
      correct++;
      if (reached && !matches(field, reached.readings[label] ?? null)) revealedOnly.push(label);
      const rows = rowsOf(report, label, field.fieldKey);
      if (field.follows) continue;
      if (rows.length === 0) falselyFailed.push(`${label}: no report row`);
      else if (field.partial || field.picked) {
        if (!rows.some((r) => r.outcome === 'needs_review')) falselyFailed.push(`${label}: reported ${rows[0]!.outcome}, not needs_review`);
      } else if (!rows.some((r) => r.outcome === 'filled')) falselyFailed.push(`${label}: reported ${rows[0]!.outcome}`);
    } else if (isEmptyReading(actual)) missing.push(label);
    else wrong.push({ label, expected: field.contains ? `contains ${field.contains}` : field.expect, actual });
    if (!field.exists && (after.coverage[label] ?? []).length === 0) stale.push(label);
  }

  let entryTexts = 0;
  for (const [label, { section, shows }] of Object.entries(expected.__entries ?? {})) {
    const reading = after.readings[label];
    const saved = Array.isArray(reading) ? reading : [];
    let right = true;
    if (saved.length > shows.length) {
      wrong.push({ label: `${label}: ${saved.length} entries, expected ${shows.length}`, expected: shows.length, actual: String(saved.length) });
      right = false;
    }
    shows.forEach((texts, i) => {
      for (const text of texts) {
        entryTexts++;
        const name = `${label} ${i + 1}: ${text}`;
        if (saved[i]?.includes(text)) correct++;
        else {
          right = false;
          if (saved[i] === undefined) missing.push(name);
          else wrong.push({ label: name, expected: `contains ${text}`, actual: saved[i] });
        }
      }
    });
    const row = report.fields.find((f) => f.fieldId === `section:${section}` && f.outcome === 'action_failed');
    if (right && row) falselyFailed.push(`${row.fieldId}: reported ${row.outcome}`);
  }

  // A field the page rebuilt under a new id was covered under its old one, which no control holds any more.
  const gone = (key: string): boolean => !(key in after.snapshot);
  const covered = new Set([...Object.keys(checked), ...Object.keys(expected.__pageOwn ?? {})].flatMap((label) => [...(before.coverage[label] ?? []).filter(gone), ...(after.coverage[label] ?? [])]));
  const extras = withoutRenumbering(
    changedControls(before.snapshot, after.snapshot).filter((c) => !covered.has(c.key)),
    before.snapshot,
    after.snapshot,
    covered,
  );

  const gaps = allGaps.filter(([label]) => !(label in checked)).map(([label]) => label);
  // A live gap's box may need the answer the recording lacks before the page draws it at all (BambooHR's states,
  // asked for once the country is chosen): gone in a replay, it is still the same gap.
  const drawnLiveOnly = new Set(mode === 'live' ? [] : allGaps.filter(([, g]) => g.live).map(([label]) => label));
  for (const label of [...gaps, ...Object.keys(expected.__review ?? {})]) {
    if ((after.coverage[label] ?? []).length === 0 && !drawnLiveOnly.has(label)) stale.push(label);
  }

  const trapsFilled = (expected.__traps ?? []).flatMap((re) => {
    const regex = new RegExp(re, 'i');
    return report.fields.filter((f) => f.outcome === 'filled' && regex.test(f.label)).map((f) => f.label);
  });

  const reviewProblems = Object.entries(expected.__review ?? {}).flatMap(([label, entry]) => {
    const problems: string[] = [];
    const now = after.readings[label] ?? null;
    if (entry.held) {
      if (isEmptyReading(now) || JSON.stringify(now) !== JSON.stringify(before.readings[label] ?? null)) problems.push(`${label}: the answer the page showed changed`);
    } else if (!isEmptyReading(now)) problems.push(`${label}: not empty`);
    const regex = new RegExp(entry.labelRe, 'i');
    const row = report.fields.find((f) => regex.test(f.label) && (entry.source === undefined || f.source === entry.source));
    if (!row) problems.push(`${label}: no report row`);
    else if (row.outcome !== 'needs_review' && row.outcome !== 'no_option') problems.push(`${label}: reported ${row.outcome}`);
    else if (entry.held && row.note !== 'answer_held') problems.push(`${label}: not reported as held`);
    return problems;
  });

  const leaving = Object.keys(expected.__leaveEmpty ?? {});
  const touched = leaving.filter((label) => {
    const was = before.readings[label] ?? null;
    const now = after.readings[label] ?? null;
    // A card the fill adds brings its own controls: one still empty there was left alone.
    const changed = !(isEmptyReading(was) && isEmptyReading(now)) && JSON.stringify(now) !== JSON.stringify(was);
    return changed || entryRows(report, label, expected.__leaveEmpty![label]!.labelRe).some((r) => r.outcome === 'filled');
  });

  const named: [string, string | undefined, string | undefined][] = [
    ...Object.entries(expected.__leaveEmpty ?? {}).map(([label, e]): [string, string | undefined, string | undefined] => [label, e.fieldKey, e.labelRe]),
    ...allGaps.map(([label, g]): [string, string | undefined, string | undefined] => [label, g.fieldKey, g.labelRe]),
  ];
  const wrongGuesses = named.flatMap(([label, right, labelRe]) =>
    entryRows(report, label, labelRe)
      .filter((r) => r.fieldKey && r.fieldKey !== right)
      .map((r) => `${label}: ${r.fieldKey}`),
  );

  return {
    fillMs: report.finishedAt - report.startedAt,
    ...(report.timing ? { timing: report.timing } : {}),
    sample: `${sample.ats}/${sample.name}`,
    mode,
    device: sample.device ?? 'desktop',
    ...(sample.url ? { url: sample.url } : {}),
    fields: Object.keys(checked).length + entryTexts,
    liveFields: liveFields.length,
    correct,
    missing,
    wrong,
    extras,
    gaps,
    stale,
    trapsFilled,
    reviewProblems,
    revealedOnly,
    falselyFilled: report.fields.filter((f) => f.outcome === 'filled' && !f.observed && !/^(true|false)$/.test(f.value ?? '')).map((f) => f.label),
    falselyFailed,
    leaveEmpty: leaving.length,
    touched,
    wrongGuesses,
    outcomes: report.counts,
  };
}

/** Everything that must be true for a sample to pass. Empty means it passed. */
export function scoreProblems(score: SampleScore, expected: CapturedExpected): string[] {
  const out: string[] = [];
  for (const w of score.wrong) out.push(`wrong ${w.label}: expected ${JSON.stringify(w.expected)}, got ${JSON.stringify(w.actual)}`);
  for (const c of score.extras) out.push(`unexpected change ${c.key}: ${JSON.stringify(c.before)} -> ${JSON.stringify(c.after)}`);
  for (const label of score.missing) out.push(`missing ${label}`);
  for (const label of score.stale) out.push(`stale selector ${label}`);
  for (const label of score.trapsFilled) out.push(`trap filled: ${label}`);
  out.push(...score.reviewProblems);
  for (const label of score.falselyFilled) out.push(`reported filled with nothing read back: ${label}`);
  for (const row of score.falselyFailed) out.push(`false report ${row}`);
  for (const label of score.touched) out.push(`should stay empty: ${label}`);
  const allowed = expected.__wrongGuessesMax ?? 0;
  if (score.wrongGuesses.length !== allowed) {
    out.push(`wrong guesses: ${score.wrongGuesses.length}, but __wrongGuessesMax is ${allowed} (${score.wrongGuesses.join('; ')})`);
  }
  if (score.gaps.length + score.liveFields !== expected.__knownGapsMax) {
    out.push(`known gaps: ${score.gaps.length + score.liveFields}, but __knownGapsMax is ${expected.__knownGapsMax}. Gaps may only shrink, and the number moves with them`);
  }
  return out;
}

/** Gaps count against the sample: a field we cannot fill yet is not a correct field. */
export function accuracyOf(score: Pick<SampleScore, 'fields' | 'correct' | 'gaps'>): number {
  const total = score.fields + score.gaps.length;
  return total === 0 ? 0 : Math.round((1000 * score.correct) / total) / 10;
}

/** Merged by sample and mode: Playwright empties test-results at the start of a run. */
export function recordScore(score: SampleScore, file: string = ACCURACY_FILE): void {
  mkdirSync(path.dirname(file), { recursive: true });
  let rows: SampleScore[] = [];
  try {
    rows = JSON.parse(readFileSync(file, 'utf8')) as SampleScore[];
  } catch {
    /* first sample of the run */
  }
  rows = [...rows.filter((r) => r.sample !== score.sample || r.mode !== score.mode), score];
  writeFileSync(file, JSON.stringify(rows, null, 2));
}

const wrongCount = (r: SampleScore): number => r.wrong.length + r.extras.length;
const falseReports = (r: SampleScore): number => r.falselyFilled.length + r.falselyFailed.length;

/** The phone fill rate a page needs, as a share of the desktop fill rate of the same page. */
export const PHONE_FLOOR = 0.9;

const deviceOf = (r: SampleScore): CaptureDevice => r.device ?? 'desktop';
const totalOf = (r: SampleScore): number => r.fields + r.gaps.length;
const percent = (x: number): string => `${Math.round(1000 * x) / 10}%`;

/** Hosts that send a phone to the same path under /m/: the ones the Moka adapter claims (src/adapters/cnPortals.ts). */
const PHONE_UNDER_M = /(?:^|\.)mokahr\.com$/;
// Feishu sends a phone to /m/ just after the portal's own first segment: /campus/resume/… is /campus/m/resume/….
const PHONE_AFTER_PORTAL = /(?:^|\.)jobs\.feishu\.cn$/;

/**
 * Host and path: a phone capture of a page often lands on it with another query or fragment, Moka sends a phone
 * to the same path under /m/, and Feishu puts /m/ after the portal's segment. On any other site /m/ may be another
 * page, so it stays.
 */
function pageUrl(url: string): string {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    const route = PHONE_UNDER_M.test(host)
      ? u.pathname.replace(/^\/m(?=\/)/, '')
      : PHONE_AFTER_PORTAL.test(host)
        ? u.pathname.replace(/^(\/[^/]+)\/m(?=\/)/, '$1')
        : u.pathname;
    return `${u.host.toLowerCase()}${route.replace(/\/+$/, '')}`;
  } catch {
    return url;
  }
}

/** One page in one run mode. */
const pageOf = (r: SampleScore): string => `${r.sample.split('/')[0]} ${r.url ? pageUrl(r.url) : r.sample} ${r.mode}`;

type NoPartner = 'no_desktop' | 'several_desktops';
type Partner = { desktop: SampleScore } | { why: NoPartner };

/** The desktop capture each phone capture is held against, or why there is none to hold it against. */
function partners(rows: SampleScore[]): Map<SampleScore, Partner> {
  const desktops = new Map<string, SampleScore[]>();
  for (const r of rows) {
    if (deviceOf(r) === 'desktop') desktops.set(pageOf(r), [...(desktops.get(pageOf(r)) ?? []), r]);
  }
  const out = new Map<SampleScore, Partner>();
  for (const r of rows) {
    if (deviceOf(r) !== 'mobile') continue;
    const found = desktops.get(pageOf(r)) ?? [];
    out.set(r, found.length === 1 ? { desktop: found[0]! } : { why: found.length ? 'several_desktops' : 'no_desktop' });
  }
  return out;
}

/** phone rate ÷ desktop rate; undefined when the desktop filled nothing. */
function phoneRatio(desktop: SampleScore, phone: SampleScore): number | undefined {
  if (desktop.correct === 0 || totalOf(phone) === 0) return undefined;
  return (phone.correct * totalOf(desktop)) / (totalOf(phone) * desktop.correct);
}

export interface PhoneShortfall {
  phone: string;
  desktop: string | null;
  mode: string;
  phoneRate: number;
  desktopRate: number | null;
  ratio: number | null;
  /** `below`: under PHONE_FLOOR. Otherwise there is no single desktop capture of the page to hold it against. */
  why: 'below' | NoPartner;
}

/**
 * Phone captures that fill less than PHONE_FLOOR of the desktop capture of the same page and run mode, and phone
 * captures the rule cannot be checked on because that desktop capture is missing or not the only one.
 */
export function phoneShortfalls(rows: SampleScore[]): PhoneShortfall[] {
  return [...partners(rows)].flatMap(([phone, p]): PhoneShortfall[] => {
    const own = { phone: phone.sample, mode: phone.mode, phoneRate: accuracyOf(phone) };
    if (!('desktop' in p)) return [{ ...own, desktop: null, desktopRate: null, ratio: null, why: p.why }];
    const ratio = phoneRatio(p.desktop, phone) ?? 1;
    if (ratio >= PHONE_FLOOR) return [];
    return [{ ...own, desktop: p.desktop.sample, desktopRate: accuracyOf(p.desktop), ratio, why: 'below' }];
  });
}

/**
 * Whether a phone shortfall fails the acceptance: a phone below the floor, or one whose page has several desktop
 * captures to choose from. A phone with no desktop capture of its page cannot be checked; the table says so.
 */
export const blocksAcceptance = (s: PhoneShortfall): boolean => s.why !== 'no_desktop';

/**
 * Page controls, those a resume could answer, the share of those filled, and how many unfilled ones a later version can
 * still win (可补); dashes on a row recorded before triage.
 */
function coverageCells(r: SampleScore): string {
  if (!r.triage) return '— | — | — | —';
  const c = coverageOf(r.triage);
  return `${c.controls} | ${c.answerable} | ${c.rate}% | ${c.actionable}`;
}

const NO_RATIO: Record<NoPartner, string> = { no_desktop: '无电脑版', several_desktops: '电脑版不止一个' };

/**
 * The per-ATS table for the local acceptance report: one row per capture and run mode, each phone capture right
 * under the desktop capture of its page. 代答后才填 counts the right fields the fill reached only once the replay showed
 * steps the page held back for answers no resume gives (`revealedOnly`). The last two columns hold a phone fill rate
 * and its share of the desktop rate: on a desktop row, its worst phone's.
 */
export function renderAccuracyTable(rows: SampleScore[]): string {
  const paired = partners(rows);
  const phonesOf = new Map<SampleScore, SampleScore[]>();
  for (const [phone, p] of paired) if ('desktop' in p) phonesOf.set(p.desktop, [...(phonesOf.get(p.desktop) ?? []), phone]);
  const ratioCell = (x: number | undefined): string => (x === undefined ? '—' : percent(x));
  const line = (r: SampleScore, phoneRate: string, ratio: string): string =>
    `| ${r.sample} | ${deviceOf(r) === 'mobile' ? '手机' : '电脑'} | ${r.mode} | ${totalOf(r)} | ${r.correct} | ${accuracyOf(r)}% | ${r.revealedOnly?.length ?? 0} | ${wrongCount(r)} | ${r.missing.length + r.gaps.length} | ${r.gaps.length} | ${falseReports(r)} | ${r.leaveEmpty} | ${r.touched.length} | ${r.wrongGuesses.length} | ${r.outcomes.needs_review} | ${r.outcomes.action_failed} | ${coverageCells(r)} | ${r.outcomes.unmatched} | ${r.outcomes.no_data} | ${(r.fillMs / 1000).toFixed(1)} | ${phoneRate} | ${ratio} |`;

  const body = rows.map((r) => {
    if (deviceOf(r) === 'mobile') {
      const p = paired.get(r)!;
      const anchor = 'desktop' in p ? p.desktop : r;
      const ratio = 'desktop' in p ? ratioCell(phoneRatio(p.desktop, r)) : NO_RATIO[p.why];
      return { key: [anchor.sample, anchor.mode, '1', r.sample], line: line(r, `${accuracyOf(r)}%`, ratio) };
    }
    const worst = [...(phonesOf.get(r) ?? [])].sort((a, b) => accuracyOf(a) - accuracyOf(b))[0];
    const cells = worst ? line(r, `${accuracyOf(worst)}%`, ratioCell(phoneRatio(r, worst))) : line(r, '—', '—');
    return { key: [r.sample, r.mode, '0', r.sample], line: cells };
  });
  body.sort((a, b) => {
    for (let i = 0; i < a.key.length; i++) {
      const c = a.key[i]! < b.key[i]! ? -1 : a.key[i]! > b.key[i]! ? 1 : 0;
      if (c) return c;
    }
    return 0;
  });
  const lines = [
    '| 样本 | 设备 | 运行方式 | 应填 | 填对 | 填对率 | 代答后才填 | 错填 | 漏填 | 其中已知 | 误报 | 应留空 | 动了应留空 | 错认字段 | 待确认 | 操作失败 | 页面栏位 | 可答 | 覆盖率 | 可补 | 未识别 | 简历没有 | 耗时（秒） | 手机填对率 | 手机/电脑 |',
    '|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
    ...body.map((b) => b.line),
  ];
  return `${lines.join('\n')}\n`;
}

/** One line per sample and mode, printed by the specs and used for the accuracy table. */
const seconds = (ms: number): string => (ms / 1000).toFixed(1);

/** The phases of a fill that took any time: ` (cards 5.5s, boxes 8.0s)`. */
export function timingNote(timing: FillTiming | undefined): string {
  if (!timing) return '';
  const parts = (
    [['cards', timing.cards], ['scan', timing.scan], ['upload read', timing.uploadWait], ['boxes', timing.steps], ['editors', timing.editors]] as const
  ).filter(([, ms]) => ms >= 50);
  return parts.length ? ` (${parts.map(([name, ms]) => `${name} ${seconds(ms)}s`).join(', ')})` : '';
}

export function scoreLine(score: SampleScore): string {
  const revealed = score.revealedOnly?.length ? ` (${score.revealedOnly.length} only once the held-back steps were shown)` : '';
  return `[captured] ${score.sample} (${score.mode}): ${score.correct}/${score.fields + score.gaps.length} = ${accuracyOf(score)}%${revealed}, wrong ${wrongCount(score)}, missing ${score.missing.length + score.gaps.length} (${score.gaps.length} known), false reports ${falseReports(score)}, left empty ${score.leaveEmpty - score.touched.length}/${score.leaveEmpty}, wrong guesses ${score.wrongGuesses.length}, took ${(score.fillMs / 1000).toFixed(1)}s${timingNote(score.timing)}`;
}

/** A tab's session storage as the capture found it when recording began, scrubbed and without its sign-in. */
export interface CapturedStorage {
  origin: string;
  sessionStorage: Record<string, string>;
}

/**
 * How a replay of a sample opens its page: arriving through a recorded post, and with the tab's captured session
 * storage in place, the sample's own made-up sign-in over it.
 */
export function replayOptionsFor(expected: CapturedExpected, url: string, storage?: CapturedStorage): ReplayOptions {
  const items = { ...(storage?.sessionStorage ?? {}), ...(expected.__sessionStorage ?? {}) };
  return {
    ...(expected.__arrive === 'post' ? { arriveAt: url } : {}),
    ...(Object.keys(items).length > 0 ? { sessionStorage: { origin: storage?.origin ?? new URL(url).origin, items } } : {}),
  };
}

/** The storage.json a logged-in capture writes beside its recording, if there is one. */
export function capturedStorage(dir: string): CapturedStorage | undefined {
  const file = path.join(dir, 'storage.json');
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as CapturedStorage) : undefined;
}
