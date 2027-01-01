// Messaging protocol between content scripts, the background service worker and extension pages.
// Every message is `{ type: string, ... }`; see docs/plans/2026-11-04-m1-implementation-plan.md §0.5.
import { browser } from 'wxt/browser';
import type { TypedValue } from '../editor/typed';
import type { FrameJobPage } from '../answers/jobPage';
import type { CheckedBox } from '../answers/pageCheck';
import type { FrameNeeds } from '../engine/fieldDeps';
import type { FieldReport, FillFilter, FillPreview, FillReport, FramePreview } from '../engine/types';
import type { FileData } from '../drivers/types';
import type { AnswerTemplates, Resume, SensitiveFieldMode, SiteRecipe, SiteRecipeFingerprint } from '../schema';
import type { MappingPresetId } from '../templates/presets';
import type { WizardSessionState } from '../background/wizardSession';
import type { BoxRead, FrameUndo } from '../content/handlers';
import type { CursorBox, InsertResult } from '../content/cursor';
import type { InspectorTargetInfo } from '../content/inspector';
import type { PressResult, StepState } from '../background/autoAdvance';

// ------------------------------------------------------------------ messages

/** content script → background */
export type ContentToBg =
  | { type: 'scan:result'; count: number; url: string }
  /** A frame is still filling: it adds entries and fills boxes, which can take longer than a frame's budget. */
  | { type: 'frame:alive' }
  /** A long answer the applicant is writing; sent only while they have that setting on. */
  | { type: 'draft:typed'; label: string; text: string }
  | { type: 'inspector:hover'; target: InspectorTargetInfo | null }
  | { type: 'inspector:picked'; url: string; target: InspectorTargetInfo };

/** background → a specific frame of a tab (via `tabs.sendMessage(tabId, msg, { frameId })`) */
export type BgToFrame =
  | { type: 'scan:total'; total: number }
  /** Ask what the frame could fill (no resume data attached); answered with FrameNeeds. */
  | { type: 'frame:needs' }
  | { type: 'frame:preview'; runId: string; resume: Resume; files: Record<string, FileData>; presetId?: MappingPresetId; recipes?: SiteRecipe[]; sensitiveFields?: SensitiveFieldMode; answerTemplates?: AnswerTemplates }
  | { type: 'frame:fill'; runId: string; resume: Resume; files: Record<string, FileData>; filter?: FillFilter; presetId?: MappingPresetId; recipes?: SiteRecipe[]; sensitiveFields?: SensitiveFieldMode; answerTemplates?: AnswerTemplates }
  /** What job the frame describes, read from its text; nothing on the page is changed. */
  | { type: 'frame:jobPage' }
  | { type: 'frame:cursor' }
  /** `origin`: whose page the background took the frame for; another one takes nothing. */
  | { type: 'frame:insert'; text: string; origin: string }
  | { type: 'frame:focus'; fieldId: string }
  /** Answers written in this frame's site before, for its empty boxes with the same questions. */
  | { type: 'frame:restoreDrafts'; origin: string; drafts: { label: string; text: string }[] }
  /** One box by the key the applicant chose for it, with only that key's data. */
  | { type: 'frame:fillOne'; fieldId: string; fieldKey: string; resume: Resume; files: Record<string, FileData>; answerTemplates?: AnswerTemplates }
  | { type: 'frame:apply'; fieldId: string; text?: string; optionLabel?: string; undo?: boolean }
  /** What some boxes hold now, for the applicant to keep. Read only when they ask. */
  | { type: 'frame:readFields'; fieldIds: string[]; blank?: boolean }
  /** The form as it stands, for the check before sending; read only when the applicant asks. */
  | { type: 'frame:check' }
  | { type: 'frame:checkFocus'; id: string }
  /** Take the last fill back in this frame. */
  | { type: 'frame:undoFill' }
  | { type: 'frame:captureFingerprint'; fieldId: string }
  /** Top frame: which step is showing and whether it can be left on its own (auto-advance). */
  | { type: 'frame:stepState' }
  /** Top frame: press the page's own Next button, never one that sends the application. */
  | { type: 'frame:pressNext' }
  | { type: 'frame:inspectorStart' }
  | { type: 'frame:inspectorStop' };

/** FAB / side panel / options → background */
export type UiToBg =
  | { type: 'fill:request' }
  | {
      type: 'fill:commitPreview';
      tabId: number;
      excludedByFrame?: Record<number, string[]>;
      overridesByFrame?: Record<number, Record<string, string>>;
    }
  | { type: 'fill:cancelPreview'; tabId: number }
  /** Fill again the boxes of the stored report that failed or were not recognised, and only those. */
  | { type: 'fill:retry'; tabId: number }
  /** Take the last fill back: boxes the applicant changed since keep what they hold. */
  | { type: 'fill:undo'; tabId: number }
  /** FAB → background: re-send the current scan:total (the first push can arrive before the FAB listens). */
  | { type: 'scan:query' }
  | { type: 'wizard:query'; tabId?: number }
  | { type: 'wizard:clear'; tabId?: number }
  /** Move through the remaining steps on its own, stopping before the final submit. */
  | { type: 'wizard:autoAdvance'; tabId?: number }
  | { type: 'wizard:stopAdvance'; tabId?: number }
  /** FAB or side panel → background: what moving on from this step would take, across every frame of the tab. */
  | { type: 'wizard:stepAction'; tabId?: number }
  /** Side panel: the job the tab describes, across its frames. */
  | { type: 'job:read'; tabId: number }
  /** Text chosen in the side panel, for the box the applicant was last in. */
  | { type: 'cursor:insert'; tabId: number; text: string; allowed?: string }
  | { type: 'draft:restore'; tabId: number }
  | { type: 'page:check'; tabId: number }
  | { type: 'page:checkFocus'; tabId: number; frameId: number; id: string }
  | { type: 'inspector:start'; tabId: number }
  | { type: 'inspector:stop'; tabId: number }
  | { type: 'field:focus'; tabId?: number; frameId: number; fieldId: string }
  | { type: 'field:apply'; tabId: number; frameId: number; fieldId: string; text?: string; optionLabel?: string; undo?: boolean }
  /** Fill one box with the resume's answer for a key (the row's own, or a candidate the applicant chose). */
  | { type: 'field:fill'; tabId: number; frameId: number; fieldId: string; fieldKey: string }
  /** `blank`: the empty ones as well, each with what it takes. */
  | { type: 'fields:read'; tabId: number; fields: { frameId: number; fieldId: string }[]; blank?: boolean }
  | { type: 'field:captureFingerprint'; tabId: number; frameId: number; fieldId: string }
  /** Open the profile page; with a field key (and its source path), at that field's input. */
  | { type: 'ui:openOptions'; fieldKey?: string; source?: string }
  | { type: 'ui:openSidePanel' };

/** background → top frame and extension pages (runtime broadcast; no response expected) */
export type BgBroadcast =
  | { type: 'report:updated'; tabId: number; report: FillReport }
  | { type: 'preview:updated'; tabId: number; preview: FillPreview | null }
  | { type: 'wizard:updated'; tabId: number; session: WizardSessionState | null }
  | { type: 'inspector:hover'; target: InspectorTargetInfo | null }
  | { type: 'inspector:picked'; tabId: number; url: string; target: InspectorTargetInfo };

export type Message = ContentToBg | BgToFrame | UiToBg | BgBroadcast;
export type MessageType = Message['type'];
/** Messages accepted by the background's `runtime.onMessage` listener. */
export type BgInbound = ContentToBg | UiToBg;

// ------------------------------------------------------------------ responses

/** `manual`: names of the boxes only the applicant can put back. Null instead: no frame remembers a fill. */
export interface UndoFillResult {
  restored: number;
  manual: string[];
  addedCards: number;
}

export interface FillRequestResponse {
  ok: boolean;
  preview?: boolean;
  error?: string;
}

/** Response payload per message type; messages not listed are fire-and-forget (`void`). */
export interface ResponseMap {
  'fill:request': FillRequestResponse;
  'fill:commitPreview': FillRequestResponse;
  'frame:needs': FrameNeeds;
  'frame:preview': FramePreview;
  'frame:jobPage': FrameJobPage;
  'job:read': FrameJobPage | null;
  'cursor:insert': InsertResult;
  'frame:cursor': CursorBox | null;
  'draft:restore': string[];
  'frame:check': CheckedBox[];
  'frame:checkFocus': boolean;
  'page:check': (CheckedBox & { frameId: number })[] | null;
  'page:checkFocus': boolean;
  'frame:restoreDrafts': string[];
  'frame:insert': boolean;
  'frame:fill': FillReport;
  'field:apply': FieldReport;
  'frame:apply': FieldReport;
  'field:fill': FieldReport;
  'frame:fillOne': FieldReport;
  'fill:retry': FillRequestResponse;
  'frame:undoFill': FrameUndo | null;
  'fill:undo': UndoFillResult | null;
  'frame:captureFingerprint': SiteRecipeFingerprint | null;
  'field:captureFingerprint': SiteRecipeFingerprint | null;
  'frame:readFields': BoxRead[];
  'fields:read': TypedValue[];
  'wizard:query': WizardSessionState | null;
  'wizard:autoAdvance': FillRequestResponse;
  'frame:stepState': StepState | null;
  'frame:pressNext': PressResult;
}

export type ResponseFor<M extends { type: string }> = M['type'] extends keyof ResponseMap
  ? ResponseMap[M['type']]
  : void;

/**
 * Runtime list of known message types. The `satisfies` clause below makes the compiler
 * reject a type that is missing from, or not part of, the `Message` union.
 */
const TYPE_TABLE = {
  'scan:result': true,
  'frame:alive': true,
  'scan:total': true,
  'fill:request': true,
  'fill:commitPreview': true,
  'fill:cancelPreview': true,
  'fill:retry': true,
  'scan:query': true,
  'wizard:query': true,
  'wizard:clear': true,
  'wizard:updated': true,
  'wizard:autoAdvance': true,
  'wizard:stopAdvance': true,
  'wizard:stepAction': true,
  'frame:stepState': true,
  'frame:pressNext': true,
  'inspector:start': true,
  'inspector:stop': true,
  'inspector:hover': true,
  'inspector:picked': true,
  'frame:inspectorStart': true,
  'frame:inspectorStop': true,
  'frame:needs': true,
  'frame:preview': true,
  'frame:jobPage': true,
  'job:read': true,
  'cursor:insert': true,
  'frame:cursor': true,
  'draft:typed': true,
  'draft:restore': true,
  'frame:check': true,
  'frame:checkFocus': true,
  'page:check': true,
  'page:checkFocus': true,
  'frame:restoreDrafts': true,
  'frame:insert': true,
  'frame:fill': true,
  'report:updated': true,
  'preview:updated': true,
  'field:focus': true,
  'frame:focus': true,
  'field:apply': true,
  'frame:apply': true,
  'field:fill': true,
  'frame:fillOne': true,
  'fields:read': true,
  'fill:undo': true,
  'frame:undoFill': true,
  'frame:readFields': true,
  'field:captureFingerprint': true,
  'frame:captureFingerprint': true,
  'ui:openOptions': true,
  'ui:openSidePanel': true,
} as const satisfies Record<MessageType, true>;

export const MESSAGE_TYPES = Object.keys(TYPE_TABLE) as MessageType[];

// ------------------------------------------------------------------ typed senders

/** Send a message to the background service worker (`runtime.sendMessage`). */
export async function sendToBackground<M extends BgInbound>(msg: M): Promise<ResponseFor<M>> {
  return (await browser.runtime.sendMessage(msg)) as ResponseFor<M>;
}

/** Send a message to one frame of one tab (`tabs.sendMessage(tabId, msg, { frameId })`). */
export async function sendToFrame<M extends BgToFrame>(
  tabId: number,
  frameId: number,
  msg: M,
): Promise<ResponseFor<M>> {
  return (await browser.tabs.sendMessage(tabId, msg, { frameId })) as ResponseFor<M>;
}
