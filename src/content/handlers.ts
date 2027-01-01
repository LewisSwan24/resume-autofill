// Frame-side command handlers: fill, focus, apply. Keeps the controls of the last run.
import { isNeverFill } from '../dictionary/fields';
import { normalizeLabel } from '../dictionary/normalize';
import { isPlaceholderOption } from '../dictionary/options';
import { registerAllDrivers } from '../drivers';
import { getDriver } from '../drivers/registry';
import { isSensitiveFieldKey } from '../schema/sensitive';
import { executeStep, type FillStep } from '../drivers/execute';
import type { FileData } from '../drivers/types';
import type { Control, FieldKey, FieldReport, FillFilter, FillReport, FramePreview } from '../engine/types';
import { applyHighlights, clearHighlights, focusField } from '../fill/highlight';
import { addedCards, createUndoJournal, type UndoJournal } from '../fill/undo';
import { fillOneField, highlightRun, runFill, runPreview, type FillPayload, type FillRun, type RunFillOptions } from '../fill/runFill';
import { collectEvidence } from '../engine/evidence';
import { captureFieldFingerprint } from '../recipes';
import type { AnswerTemplates, Resume, SensitiveFieldMode, SiteRecipe, SiteRecipeFingerprint } from '../schema';
import type { MappingPresetId } from '../templates/presets';
import type { FrameNeeds } from '../engine/fieldDeps';
import { createFieldInspector, type InspectorTargetInfo } from './inspector';
import { buildApplyIntent, intentForBox } from './intent';
import { computeFrameNeeds } from './needs';

export interface FrameHandlerDeps {
  doc: Document;
  idFor: (el: HTMLElement) => string;
  /** Called right after our own highlight writes so the watcher can drop their mutation records. */
  discardOwnWrites?: () => void;
  /** Called when the frame goes idle again after a fill / apply (e.g. to schedule a rescan). */
  onIdle?: () => void;
  /** Called as a fill goes on: it is still at work (a form that adds many entries fills for a while). */
  onProgress?: () => void;
  /** Overrides for tests. */
  runFill?: (doc: Document, payload: FillPayload, opts: RunFillOptions) => Promise<FillRun>;
  executeStep?: typeof executeStep;
  computeNeeds?: (doc: Document, idFor: (el: HTMLElement) => string) => FrameNeeds;
  onInspectorHover?: (target: InspectorTargetInfo | null) => void;
  onInspectorPick?: (target: InspectorTargetInfo) => void;
}

/** The side panel's "fill this one" / "use selected": one box, by the key the applicant chose. */
export interface FillOneRequest {
  fieldId: string;
  fieldKey: FieldKey;
  resume: Resume;
  files: Record<string, FileData>;
  answerTemplates?: AnswerTemplates;
}

export interface ApplyRequest {
  fieldId: string;
  text?: string;
  optionLabel?: string;
  /** Put back what the box held before the first text written to it from the side panel. */
  undo?: boolean;
}

/** What a box takes: a line, more than that, a day, or one of a list. `other` is best answered on the page. */
export type BoxTakes = 'line' | 'long' | 'day' | 'month' | 'list' | 'other';
export interface BoxRead {
  fieldId: string;
  value: string;
  takes?: BoxTakes;
  options?: string[];
}
const MAX_CHOICES = 60;

function takes(control: Control): Pick<BoxRead, 'takes' | 'options'> {
  if (control.kind === 'text') return { takes: 'line' };
  if (control.kind === 'textarea') return { takes: 'long' };
  if (control.kind === 'date' && !control.dateRange && control.dateGranularity !== 'year') return { takes: control.dateGranularity === 'month' ? 'month' : 'day' };
  if ((control.kind === 'select' || control.kind === 'radio') && !control.multiple) {
    const options = (control.options ?? []).filter((o) => !o.disabled).map((o) => o.label.replace(/\s+/g, ' ').trim()).filter((o) => o && o.length <= 120 && !isPlaceholderOption({ label: o }));
    // Two that read the same cannot be told apart here.
    if (options.length > 0 && options.length <= MAX_CHOICES && new Set(options.map(normalizeLabel)).size === options.length) return { takes: 'list', options };
  }
  return { takes: 'other' };
}

/** What a text box holds now: its value, or the text of an editable element. */
const textIn = (el: HTMLElement): string =>
  el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el.value : (el.textContent ?? '');

/** Field ids put back, those only the applicant can put back, and how many entries the fill added. */
export interface FrameUndo {
  restored: string[];
  manual: string[];
  addedCards: number;
}

export interface FrameHandlers {
  /** What this frame could fill (scan only; touches neither the page nor any resume data). */
  needs(): FrameNeeds;
  preview(payload: { resume: Resume; files: Record<string, FileData>; presetId?: MappingPresetId; recipes?: SiteRecipe[]; sensitiveFields?: SensitiveFieldMode; answerTemplates?: AnswerTemplates }): FramePreview;
  fill(payload: { resume: Resume; files: Record<string, FileData>; filter?: FillFilter; presetId?: MappingPresetId; recipes?: SiteRecipe[]; sensitiveFields?: SensitiveFieldMode; answerTemplates?: AnswerTemplates }): Promise<FillReport>;
  focus(fieldId: string): boolean;
  apply(request: ApplyRequest): Promise<FieldReport>;
  fillOne(request: FillOneRequest): Promise<FieldReport>;
  /** Take the last fill back, box by box. Null when this frame has filled nothing since it loaded. */
  undoFill?(): FrameUndo | null;
  /** What these boxes of the last fill hold now. A password, a file and a consent are never read. */
  read?(fieldIds: readonly string[], blank?: boolean): BoxRead[];
  captureFingerprint?(fieldId: string): SiteRecipeFingerprint | null;
  inspectorStart?(): void;
  inspectorStop?(): void;
  /** True while a fill / apply is running. */
  isBusy(): boolean;
}

export function createFrameHandlers(deps: FrameHandlerDeps): FrameHandlers {
  const run = deps.runFill ?? runFill;
  const exec = deps.executeStep ?? executeStep;
  let controls = new Map<string, Control>();
  let reports = new Map<string, FieldReport>();
  /** Per box written from the side panel: the text it held and its row before the first such write, for undo. */
  const before = new Map<string, { text: string; report: FieldReport | undefined }>();
  /** The last fill, then each retry and single box after it. */
  let journals: UndoJournal[] = [];
  let cards = 0;
  let busy = 0;
  let filling: Promise<FillReport> | null = null;

  const inspector = createFieldInspector({
    doc: deps.doc,
    onHover: (target) => {
      deps.onInspectorHover?.(target);
    },
    onPick: (target) => {
      deps.onInspectorPick?.(target);
    },
  });

  const discard = () => deps.discardOwnWrites?.();
  const enter = () => {
    busy++;
  };
  const leave = () => {
    if (--busy === 0) deps.onIdle?.();
  };

  /** Undo: the box gets its old text back and the row goes back to what it was; with nothing kept, nothing changes. */
  async function takeBack(fieldId: string, current: FieldReport | undefined): Promise<FieldReport> {
    const kept = before.get(fieldId);
    const control = controls.get(fieldId);
    const unchanged: FieldReport = current ?? { fieldId, label: '', fieldKey: null, section: null, outcome: 'no_control', confidence: 0 };
    if (!kept || !control || !control.el.isConnected) return unchanged;
    registerAllDrivers();
    await exec(
      { fieldId, fieldKey: current?.fieldKey ?? '', intent: { kind: 'text', text: kept.text }, confidence: 1, label: unchanged.label, section: unchanged.section },
      control,
      deps.doc,
    );
    before.delete(fieldId);
    const restored = kept.report ?? { ...unchanged, outcome: 'unmatched' as const };
    reports.set(fieldId, restored);
    applyHighlights([{ el: control.el, outcome: restored.outcome }]);
    discard();
    return restored;
  }

  async function doFill(payload: FillPayload, filter?: FillFilter): Promise<FillReport> {
    // A retry of some boxes leaves the rest of the last run as it was: its rows, outlines and what undo keeps.
    const retry = filter?.onlyFieldIds !== undefined;
    if (!retry) {
      clearHighlights();
      before.clear();
      journals = [];
      cards = 0;
    }
    const journal = createUndoJournal(deps.doc);
    journal.snapshot();
    const result = await run(deps.doc, payload, {
      idFor: deps.idFor,
      ...(filter ? { filter } : {}),
      ...(deps.onProgress ? { onProgress: deps.onProgress } : {}),
    });
    journal.afterFill(result.controls, result.report.fields);
    journals.push(journal);
    cards += addedCards(result.growth ?? []);
    controls = retry ? new Map([...controls, ...result.controls]) : result.controls;
    const rows = result.report.fields.map((f) => [f.fieldId, f] as const);
    reports = retry ? new Map([...reports, ...rows]) : new Map(rows);
    highlightRun(result);
    discard();
    return result.report;
  }

  return {
    isBusy: () => busy > 0,

    needs: () => (deps.computeNeeds ?? computeFrameNeeds)(deps.doc, deps.idFor),

    preview: (payload) => runPreview(deps.doc, payload, { idFor: deps.idFor }),

    fill(payload) {
      // A second request while one is running joins it instead of driving the page twice.
      if (filling) return filling;
      enter();
      const { filter, ...rest } = payload;
      const current = doFill(rest, filter).finally(() => {
        filling = null;
        leave();
      });
      filling = current;
      return current;
    },

    focus(fieldId) {
      const control = controls.get(fieldId);
      if (!control || !control.el.isConnected) return false;
      focusField(control.el);
      return true;
    },

    async apply({ fieldId, text, optionLabel, undo }) {
      if (filling) await filling.catch(() => undefined);
      enter();
      try {
        const previous = reports.get(fieldId);
        if (undo) return await takeBack(fieldId, previous);
        const base: FieldReport = {
          fieldId,
          label: previous?.label ?? '',
          fieldKey: previous?.fieldKey ?? null,
          section: previous?.section ?? null,
          outcome: 'no_control',
          confidence: previous?.confidence ?? 0,
        };
        const control = controls.get(fieldId);
        const intent = control && text !== undefined && optionLabel === undefined ? intentForBox(control, text) : buildApplyIntent({ ...(text !== undefined ? { text } : {}), ...(optionLabel !== undefined ? { optionLabel } : {}) });
        if (!control || !control.el.isConnected) return base;
        if (!intent) return { ...base, outcome: 'action_failed' };

        registerAllDrivers();
        const step: FillStep = {
          fieldId,
          fieldKey: previous?.fieldKey ?? '',
          intent,
          // The person's own answer to a box nothing was known for.
          confidence: previous?.confidence || 1,
          label: base.label,
          section: base.section,
        };
        if (previous?.source !== undefined) step.source = previous.source;

        if (text !== undefined && !before.has(fieldId)) before.set(fieldId, { text: textIn(control.el), report: previous });
        const executed = await exec(step, control, deps.doc);
        // executeStep reports what it was given; restore what the scan knew about the field.
        const updated: FieldReport = {
          ...executed,
          label: base.label,
          fieldKey: base.fieldKey,
          section: base.section,
          confidence: base.confidence || executed.confidence,
        };
        if (previous?.source !== undefined) updated.source = previous.source;
        // A written draft stays marked as one, so the side panel can offer to take it back.
        if (previous?.note === 'draft') updated.note = 'draft';
        reports.set(fieldId, updated);
        applyHighlights([{ el: control.el, outcome: updated.outcome }]);
        discard();
        return updated;
      } finally {
        leave();
      }
    },

    async fillOne({ fieldId, fieldKey, resume, files, answerTemplates }) {
      if (filling) await filling.catch(() => undefined);
      enter();
      try {
        const journal = createUndoJournal(deps.doc);
        journal.snapshot();
        const { report, control } = await fillOneField(
          deps.doc,
          { resume, files, ...(answerTemplates ? { answerTemplates } : {}) },
          fieldId,
          fieldKey,
          { idFor: deps.idFor },
        );
        if (control) {
          journal.afterFill(new Map([[fieldId, control]]), [report]);
          if (journals.length > 0) journals.push(journal);
          controls.set(fieldId, control);
          applyHighlights([{ el: control.el, outcome: report.outcome }]);
        }
        reports.set(fieldId, report);
        discard();
        return report;
      } finally {
        leave();
      }
    },

    undoFill() {
      if (busy > 0 || journals.length === 0) return null;
      const restored = new Set<string>();
      const manual = new Set<string>();
      // The latest first, so each finds what it left.
      for (const journal of journals.reverse()) {
        const done = journal.restore();
        done.manual.forEach((id) => manual.add(id));
        done.restored.forEach((id) => restored.add(id));
      }
      const added = cards;
      journals = [];
      cards = 0;
      before.clear();
      reports.clear();
      clearHighlights();
      discard();
      return { restored: [...restored], manual: [...manual].filter((id) => !restored.has(id)), addedCards: added };
    },

    read(fieldIds, blank = false) {
      registerAllDrivers();
      return fieldIds.slice(0, 200).flatMap((fieldId) => {
        const control = controls.get(fieldId);
        const report = reports.get(fieldId);
        if (!control || !report || !control.el.isConnected || control.kind === 'file' || control.inputType === 'password') return [];
        if (/^(?:cc-|current-password|new-password|one-time-code)/.test(control.el.getAttribute('autocomplete') ?? '') || isNeverFill(report.label) || isSensitiveFieldKey(report.fieldKey)) return [];
        try {
          const value = getDriver(control)?.read(control)?.trim();
          if (!value && !blank) return [];
          return [{ fieldId, value: value?.slice(0, 8000) ?? '', ...(blank ? takes(control) : {}) }];
        } catch {
          return [];
        }
      });
    },

    captureFingerprint(fieldId) {
      const control = controls.get(fieldId);
      if (!control || !control.el.isConnected) return null;
      return captureFieldFingerprint(control, collectEvidence(control));
    },

    inspectorStart() {
      inspector.start();
    },

    inspectorStop() {
      inspector.stop();
    },
  };
}
