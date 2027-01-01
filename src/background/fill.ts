// `fill:request` orchestration: ask every frame what it needs (`frame:needs`), send each frame only the
// resume subset and files that answer implies (`frame:fill` or `frame:preview`), merge the reports → store → notify.
import { browser } from 'wxt/browser';
import type { FileData } from '../drivers/types';
import { withUploadName } from '../fill/uploadName';
import { ATTACHMENT_PROP, isAttachmentKey, parseFrameNeeds, type AttachmentKey, type FrameNeeds } from '../engine/fieldDeps';
import type { FieldReport, FillFilter, FillPreview, FillReport, FramePreview } from '../engine/types';
import { getFieldKeyDef, type FieldKey } from '../schema/fieldKeys';
import { sendToFrame, type BgToFrame, type FillRequestResponse } from '../messaging';
import { isSample, materializeResume, type AnswerTemplates, type Resume, type SensitiveFieldMode, type SiteRecipe } from '../schema';
import { BUILTIN_SITE_RECIPES, matchRecipesForPage } from '../recipes';
import { isValidPresetId, type MappingPresetId } from '../templates/presets';
import { VaultLockedError, fileToFileData, getFile, loadProfile } from '../storage';
import { FRAME_TIMEOUT_MS, NEEDS_TIMEOUT_MS, collectFrameReports, collectFrames, listFrameIds, watchFrame, withTimeout } from './frames';
import { isFieldReport, isFramePreview, isSectionRow, mergeFramePreviews, mergeFrameReports, sameField } from './merge';
import { withPageAnswers } from '../library/siteAnswers';
import { buildResumeSubset, nothingFor } from './subset';
import { isRetryable } from '../fill/report';
import { clearPreview, loadPreview, loadReport, patchStoredField, patchStoredFields, savePreview, saveReport } from './tabState';
import { loadApplications } from '../tracker/store';
import { viaOfPage, withVia } from '../tracker/via';
import { recordWizardStep, type WizardSessionState } from './wizardSession';

export interface PreviewApproval {
  excludedByFrame?: Record<number, string[]>;
  overridesByFrame?: Record<number, Record<string, string>>;
}

export interface FillDeps {
  /** Frame ids to ask, top frame first. Default: `webNavigation.getAllFrames`. */
  listFrameIds?: (tabId: number) => Promise<number[]>;
  /** Send `frame:needs` (no resume data). Default: `tabs.sendMessage(tabId, { type: 'frame:needs' }, { frameId })`. */
  sendNeeds?: (tabId: number, frameId: number) => Promise<unknown>;
  /** Send `frame:preview`. Default: `tabs.sendMessage(tabId, msg, { frameId })`. */
  sendPreview?: (tabId: number, frameId: number, payload: FramePayload) => Promise<unknown>;
  /** Send `frame:fill`. Default: `tabs.sendMessage(tabId, msg, { frameId })`. */
  sendFill?: (tabId: number, frameId: number, payload: FramePayload) => Promise<unknown>;
  /** Budget of `frame:fill` per frame. */
  timeoutMs?: number;
  /** Budget of `frame:needs` per frame. */
  needsTimeoutMs?: number;
  /** Bypass `previewBeforeFill` (set when committing a preview). */
  forceFill?: boolean;
  /** User exclusions / overrides from preview confirmation. */
  approval?: PreviewApproval;
  /**
   * Fill only while the tab is on this origin (auto-advance, where no one watches each step). Checked before any
   * frame is asked anything, and again before each frame gets resume data; a mismatch answers `origin_changed`.
   */
  expectOrigin?: string;
  /**
   * A retry: per frame, the boxes to fill again. Other frames are not asked; no cards are added; the stored report keeps
   * its other rows and only these are replaced.
   */
  only?: Record<number, string[]>;
}

class OriginChangedError extends Error {}

async function tabOrigin(tabId: number): Promise<string | null> {
  const tab = await browser.tabs.get(tabId).catch(() => null);
  try {
    const o = typeof tab?.url === 'string' ? new URL(tab.url).origin : 'null';
    return o === 'null' ? null : o;
  } catch {
    return null;
  }
}

export interface FramePayload {
  runId: string;
  resume: Resume;
  files: Record<string, FileData>;
  filter?: FillFilter;
  presetId?: MappingPresetId;
  recipes?: SiteRecipe[];
  /** Sent only as 'fill': a frame told nothing reminds, which is the default. */
  sensitiveFields?: SensitiveFieldMode;
  /** settings.answerTemplates: the applicant's own long-text templates. */
  answerTemplates?: AnswerTemplates;
}

const defaultSendFill = (tabId: number, frameId: number, p: FramePayload): Promise<unknown> =>
  sendToFrame(tabId, frameId, { type: 'frame:fill', ...p });

const defaultSendPreview = (tabId: number, frameId: number, p: FramePayload): Promise<unknown> =>
  sendToFrame(tabId, frameId, {
    type: 'frame:preview',
    runId: p.runId,
    resume: p.resume,
    files: p.files,
    ...(p.presetId ? { presetId: p.presetId } : {}),
    ...(p.recipes ? { recipes: p.recipes } : {}),
    ...(p.sensitiveFields ? { sensitiveFields: p.sensitiveFields } : {}),
    ...(p.answerTemplates ? { answerTemplates: p.answerTemplates } : {}),
  });

const defaultSendNeeds = (tabId: number, frameId: number): Promise<unknown> =>
  sendToFrame(tabId, frameId, { type: 'frame:needs' });

const ALL_ATTACHMENT_KEYS = Object.keys(ATTACHMENT_PROP) as AttachmentKey[];

/** Ids of the files a resume references for the given attachment keys (default: all of them). */
export function attachmentIds(resume: Resume, keys: readonly AttachmentKey[] = ALL_ATTACHMENT_KEYS): string[] {
  return keys.map((k) => resume.attachments[ATTACHMENT_PROP[k]]).filter((id): id is string => !!id);
}

/** A work's own files, sent when the frame has a works upload (the portfolio file goes as attachments.portfolio). */
export function worksFileIds(resume: Resume, needs: Pick<FrameNeeds, 'fieldKeys'>): string[] {
  if (!needs.fieldKeys.includes('works.fileId')) return [];
  return resume.works.map((w) => w.fileId).filter((id): id is string => !!id);
}

/**
 * Load the resume's attachments as driver-ready data, only for the given attachment keys (default: all).
 * Missing / unreadable files are left out.
 */
export async function loadAttachmentFiles(
  resume: Resume,
  keys: readonly AttachmentKey[] = ALL_ATTACHMENT_KEYS,
  extraIds: readonly string[] = [],
): Promise<Record<string, FileData>> {
  const files: Record<string, FileData> = {};
  for (const id of new Set([...attachmentIds(resume, keys), ...extraIds])) {
    try {
      const record = await getFile(id);
      if (record) files[id] = await fileToFileData(record);
    } catch {
      /* unreadable attachment: the field simply reports no_data */
    }
  }
  return files;
}

/** Metadata-only attachment entries for preview (no binary payload crosses IPC during preview). */
export async function loadAttachmentMeta(
  resume: Resume,
  keys: readonly AttachmentKey[] = ALL_ATTACHMENT_KEYS,
  extraIds: readonly string[] = [],
): Promise<Record<string, FileData>> {
  const files: Record<string, FileData> = {};
  for (const id of new Set([...attachmentIds(resume, keys), ...extraIds])) {
    try {
      const record = await getFile(id);
      if (record) files[id] = { name: record.name, type: record.type, dataUrl: '' };
    } catch {
      /* unreadable attachment */
    }
  }
  return files;
}

/** Deliver `report:updated` to the top frame (FAB) and to extension pages (side panel). */
export async function broadcastReport(tabId: number, report: FillReport): Promise<void> {
  const message = { type: 'report:updated', tabId, report } as const;
  await Promise.allSettled([
    browser.tabs.sendMessage(tabId, message, { frameId: 0 }),
    browser.runtime.sendMessage(message),
  ]);
}

/** Deliver `preview:updated` to the top frame (FAB) and extension pages (side panel). */
export async function broadcastPreview(tabId: number, preview: FillPreview | null): Promise<void> {
  const message = { type: 'preview:updated', tabId, preview } as const;
  await Promise.allSettled([
    browser.tabs.sendMessage(tabId, message, { frameId: 0 }),
    browser.runtime.sendMessage(message),
  ]);
}

export async function broadcastWizard(tabId: number, session: WizardSessionState | null): Promise<void> {
  const message = { type: 'wizard:updated', tabId, session } as const;
  await Promise.allSettled([
    browser.tabs.sendMessage(tabId, message, { frameId: 0 }),
    browser.runtime.sendMessage(message),
  ]);
}

/** Keep the service worker alive while a long fill runs (any extension API call resets the idle timer). */
export function keepAlive(): () => void {
  const timer = setInterval(() => {
    browser.storage.session.get('keepalive').catch(() => undefined);
  }, 20_000);
  return () => clearInterval(timer);
}

const inFlight = new Set<number>();

/** Test hook. */
export const isFillRunning = (tabId: number): boolean => inFlight.has(tabId);

function frameFilter(approval: PreviewApproval | undefined, frameId: number): FillFilter | undefined {
  if (!approval) return undefined;
  const excluded = approval.excludedByFrame?.[frameId];
  const overrides = approval.overridesByFrame?.[frameId];
  if (!excluded?.length && !overrides) return undefined;
  return {
    ...(excluded?.length ? { excludedFieldIds: excluded } : {}),
    ...(overrides ? { overrides } : {}),
  };
}

async function runPreviewInternal(
  tabId: number,
  resume: Resume,
  presetId: MappingPresetId | undefined,
  recipes: SiteRecipe[] | undefined,
  deps: FillDeps,
  sensitiveFields?: SensitiveFieldMode,
  answerTemplates?: AnswerTemplates,
  uploadFileName?: string,
): Promise<FillRequestResponse> {
  const runId = crypto.randomUUID();
  const frameIds = await (deps.listFrameIds ?? listFrameIds)(tabId);
  const sendNeeds = deps.sendNeeds ?? defaultSendNeeds;
  const sendPreview = deps.sendPreview ?? defaultSendPreview;
  const parts = await collectFrames<FrameNeeds, FramePreview>(
    frameIds,
    async (frameId, needs) => {
      const payload: FramePayload = {
        runId,
        resume: buildResumeSubset(resume, needs, sensitiveFields ? { sensitiveFields } : {}),
        files: withUploadName(await loadAttachmentMeta(resume, needs.attachmentKeys, worksFileIds(resume, needs)), resume, uploadFileName),
        ...(presetId ? { presetId } : {}),
        ...(sensitiveFields ? { sensitiveFields } : {}),
        ...(answerTemplates ? { answerTemplates } : {}),
        ...(recipes && recipes.length > 0 ? { recipes } : {}),
      };
      if (deps.expectOrigin !== undefined && (await tabOrigin(tabId)) !== deps.expectOrigin) throw new OriginChangedError();
      return sendPreview(tabId, frameId, payload);
    },
    isFramePreview,
    {
      timeoutMs: deps.timeoutMs ?? FRAME_TIMEOUT_MS,
      prepareTimeoutMs: deps.needsTimeoutMs ?? NEEDS_TIMEOUT_MS,
      prepare: async (frameId) => {
        const needs = parseFrameNeeds(await sendNeeds(tabId, frameId));
        if (!needs) throw new Error('Malformed frame needs');
        return nothingFor(resume, needs) ? null : needs;
      },
    },
  );
  if (deps.expectOrigin !== undefined && (await tabOrigin(tabId)) !== deps.expectOrigin) return { ok: false, error: 'origin_changed' };
  if (parts.length === 0) return { ok: false, error: 'no_frames' };

  const preview = mergeFramePreviews(
    tabId,
    parts.map(({ frameId, result }) => ({ frameId, preview: result })),
  );
  await savePreview(tabId, preview);
  await broadcastPreview(tabId, preview);
  return { ok: true, preview: true };
}

/**
 * Fill one tab (or generate a dry-run preview when `settings.previewBeforeFill` is enabled).
 */
export async function runFillRequest(tabId: number, deps: FillDeps = {}): Promise<FillRequestResponse> {
  if (inFlight.has(tabId)) return { ok: false, error: 'busy' };
  inFlight.add(tabId);
  const stop = keepAlive();
  try {
    let profile;
    try {
      profile = await loadProfile();
    } catch (error) {
      if (error instanceof VaultLockedError) return { ok: false, error: 'vault_locked' };
      throw error;
    }
    const rawActive = profile.resumes.find((r) => r.id === profile.activeResumeId) ?? null;
    if (!rawActive) return { ok: false, error: 'no_resume' };

    const presetId = isValidPresetId(profile.settings.mappingPresetId) && profile.settings.mappingPresetId !== 'default'
      ? profile.settings.mappingPresetId
      : undefined;
    const sensitiveFields = profile.settings.sensitiveFields === 'fill' ? ('fill' as const) : undefined;
    const answerTemplates = profile.settings.answerTemplates;

    const tabInfo = await browser.tabs.get(tabId).catch(() => null);
    const tabUrl = typeof tabInfo?.url === 'string' ? tabInfo.url : '';
    const resume = withPageAnswers(await withPageVia(materializeResume(rawActive, profile.resumes), tabUrl), profile.siteAnswers, tabUrl);
    const expected = deps.expectOrigin;
    if (expected !== undefined && (await tabOrigin(tabId)) !== expected) return { ok: false, error: 'origin_changed' };
    /** Throws before a frame gets resume data if the tab has moved to another site meanwhile. */
    const stillOnSite = async () => {
      if (expected !== undefined && (await tabOrigin(tabId)) !== expected) throw new OriginChangedError();
    };
    const allRecipes = [...(profile.recipes ?? []), ...BUILTIN_SITE_RECIPES];
    const pageRecipes = tabUrl ? matchRecipesForPage(allRecipes, tabUrl) : undefined;

    if (profile.settings.previewBeforeFill && !deps.forceFill) {
      return await runPreviewInternal(tabId, resume, presetId, pageRecipes, deps, sensitiveFields, answerTemplates, profile.settings.uploadFileName);
    }

    const runId = crypto.randomUUID();
    const only = deps.only;
    const frameIds = (await (deps.listFrameIds ?? listFrameIds)(tabId)).filter((id) => !only || (only[id]?.length ?? 0) > 0);
    const sendNeeds = deps.sendNeeds ?? defaultSendNeeds;
    const sendFill = deps.sendFill ?? defaultSendFill;
    const parts = await collectFrameReports<FrameNeeds>(
      frameIds,
      // Each frame gets the minimum it asked for: a resume subset and only the files its upload controls take.
      async (frameId, needs) => {
        await stillOnSite();
        const filter: FillFilter | undefined = only ? { onlyFieldIds: only[frameId]! } : frameFilter(deps.approval, frameId);
        const payload: FramePayload = {
          runId,
          resume: buildResumeSubset(resume, needs, sensitiveFields ? { sensitiveFields } : {}),
          files: withUploadName(await loadAttachmentFiles(resume, needs.attachmentKeys, worksFileIds(resume, needs)), resume, profile.settings.uploadFileName),
          ...(filter ? { filter } : {}),
          ...(presetId ? { presetId } : {}),
          ...(sensitiveFields ? { sensitiveFields } : {}),
          ...(answerTemplates ? { answerTemplates } : {}),
          ...(pageRecipes && pageRecipes.length > 0 ? { recipes: pageRecipes } : {}),
        };
        return sendFill(tabId, frameId, payload);
      },
      {
        timeoutMs: deps.timeoutMs ?? FRAME_TIMEOUT_MS,
        // A form that adds many entries fills for longer than the budget: it says so as it goes.
        alive: (frameId, touch) => watchFrame(tabId, frameId, touch),
        prepareTimeoutMs: deps.needsTimeoutMs ?? NEEDS_TIMEOUT_MS,
        // Frames without a content script reject; frames with nothing recognisable get nothing at all.
        prepare: async (frameId) => {
          const needs = parseFrameNeeds(await sendNeeds(tabId, frameId));
          if (!needs) throw new Error('Malformed frame needs');
          return nothingFor(resume, needs) ? null : needs;
        },
      },
    );
    if (expected !== undefined && (await tabOrigin(tabId)) !== expected) return { ok: false, error: 'origin_changed' };
    if (parts.length === 0) return { ok: false, error: 'no_frames' };

    const report: FillReport = { ...mergeFrameReports(parts), ...(isSample(resume) ? { sample: true } : {}) };
    if (only) {
      const patched = await patchStoredFields(tabId, report.fields);
      if (patched) await broadcastReport(tabId, patched).catch(() => undefined);
      return { ok: true };
    }
    const hadPreview = deps.forceFill || (await loadPreview(tabId)) !== null;
    if (hadPreview) await clearPreview(tabId);
    await saveReport(tabId, report);
    const wizard = report.counts.filled > 0 ? await recordWizardStep(tabId, report.url || tabUrl, resume) : null;
    await Promise.allSettled([
      ...(hadPreview ? [broadcastPreview(tabId, null)] : []),
      ...(wizard ? [broadcastWizard(tabId, wizard)] : []),
      broadcastReport(tabId, report),
    ]);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  } finally {
    stop();
    inFlight.delete(tabId);
  }
}

/** Fill again, frame by frame, the boxes of the stored report that failed or were not recognised. */
export async function retryRequest(tabId: number, deps: FillDeps = {}): Promise<FillRequestResponse> {
  const stored = await loadReport(tabId);
  const only: Record<number, string[]> = {};
  for (const f of stored?.fields ?? []) {
    if (!isRetryable(f)) continue;
    (only[f.frameId ?? 0] ??= []).push(f.fieldId);
  }
  if (Object.keys(only).length === 0) return { ok: false, error: 'nothing_to_retry' };
  return runFillRequest(tabId, { ...deps, forceFill: true, only });
}

/** Where this job was found and its referral code, when its record says so, stand in for the resume's general answers. */
async function withPageVia(resume: Resume, url: string): Promise<Resume> {
  if (!url) return resume;
  try {
    return withVia(resume, viaOfPage(await loadApplications(), url));
  } catch {
    return resume;
  }
}

export interface FillOneInput {
  tabId: number;
  frameId: number;
  fieldId: string;
  fieldKey: string;
}

type FillOneMessage = Extract<BgToFrame, { type: 'frame:fillOne' }>;

export interface FillOneDeps {
  sendFillOne?: (tabId: number, frameId: number, msg: FillOneMessage) => Promise<unknown>;
  timeoutMs?: number;
}

/**
 * The side panel's "fill this one" / "use selected": the frame gets the resume's data for that one key (and the file
 * it uploads, if it is an upload) and fills that one box. The stored row is patched; resolves to it, or null when the
 * key is unknown, the vault is locked or the frame did not answer with a row. The applicant chose the box, so a
 * sensitive key's value goes too.
 */
export async function fillOneRequest(input: FillOneInput, deps: FillOneDeps = {}): Promise<FieldReport | null> {
  const { tabId, frameId, fieldId, fieldKey } = input;
  const attachment = isAttachmentKey(fieldKey);
  if (isSectionRow(fieldId) || (!attachment && !getFieldKeyDef(fieldKey))) return null;
  let profile;
  try {
    profile = await loadProfile();
  } catch (error) {
    if (error instanceof VaultLockedError) return null;
    throw error;
  }
  const raw = profile.resumes.find((r) => r.id === profile.activeResumeId);
  if (!raw) return null;
  const tab = await browser.tabs.get(tabId).catch(() => null);
  const full = await withPageVia(materializeResume(raw, profile.resumes), tab?.url ?? '');
  const needs: FrameNeeds = {
    fieldKeys: attachment ? [] : [fieldKey as FieldKey],
    repeatSections: [],
    attachmentKeys: attachment ? [fieldKey] : [],
  };
  const answerTemplates = profile.settings.answerTemplates;
  const msg: FillOneMessage = {
    type: 'frame:fillOne',
    fieldId,
    fieldKey,
    resume: buildResumeSubset(full, needs, { sensitiveFields: 'fill' }),
    files: withUploadName(await loadAttachmentFiles(full, needs.attachmentKeys, worksFileIds(full, needs)), full, profile.settings.uploadFileName),
    ...(answerTemplates ? { answerTemplates } : {}),
  };
  const send = deps.sendFillOne ?? ((t: number, f: number, m: FillOneMessage) => sendToFrame(t, f, m));
  const answer: unknown = await withTimeout(send(tabId, frameId, msg), deps.timeoutMs ?? FRAME_TIMEOUT_MS);
  if (!isFieldReport(answer)) return null;
  const field: FieldReport = { ...answer, fieldId, frameId };
  const patched = await patchStoredField(tabId, frameId, field);
  return patched?.fields.find((f) => sameField(f, frameId, fieldId)) ?? field;
}

export async function commitPreviewRequest(
  tabId: number,
  approval: PreviewApproval,
  deps: FillDeps = {},
): Promise<FillRequestResponse> {
  return runFillRequest(tabId, { ...deps, forceFill: true, approval });
}

export async function cancelPreviewRequest(tabId: number): Promise<void> {
  await clearPreview(tabId);
  await broadcastPreview(tabId, null);
}
