// `runtime.onMessage` listener of the content script (runs in every frame, next to the FAB's listener).
// Only commands from the background are handled: same extension id, no `sender.tab`. Everything
// else (including `scan:total` / `report:updated`, which belong to the FAB) is left alone: returning
// false without responding lets other listeners answer.
import type { CursorTracker } from './cursor';
import { readJobLinks, type JobLink } from '../answers/jobLinks';
import { readJobPage } from '../answers/jobPage';
import { saysSent } from '../answers/sentPage';
import { isAttachmentKey } from '../engine/fieldDeps';
import { isFromExtension, isValidMessage, type Sender } from '../messaging';
import { getFieldKeyDef, type FieldKey } from '../schema/fieldKeys';
import type { FrameHandlers } from './handlers';
import type { StepHandlers } from './steps';
import type { PageChecker } from './pageCheck';
import type { TypedDraftWatcher } from './typedDrafts';

export type ContentListener = (message: unknown, sender: Sender, sendResponse: (response?: unknown) => void) => boolean;

/** `steps`: what step this frame shows, and its own Next button (auto-advance asks every frame). */
export function createContentListener(handlers: FrameHandlers, steps?: StepHandlers, cursor?: CursorTracker, drafts?: TypedDraftWatcher, checker?: PageChecker): ContentListener {
  return (message, sender, sendResponse) => {
    if (!isFromExtension(sender) || sender.tab != null || !isValidMessage(message)) return false;

    switch (message.type) {
      case 'frame:needs': {
        // Scan only: no resume data is involved, nothing is filled.
        Promise.resolve()
          .then(() => handlers.needs())
          .then(sendResponse, () => sendResponse(undefined));
        return true;
      }
      case 'frame:jobPage': {
        // Read only; a page that cannot be read says it has no job.
        let job = null;
        try {
          job = readJobPage(document);
        } catch {
          /* the panel then shows nothing about a job */
        }
        let links: JobLink[] = [];
        try {
          links = readJobLinks(document);
        } catch {
          /* no list then */
        }
        let sent = false;
        try {
          sent = saysSent(document);
        } catch {
          /* no question then */
        }
        sendResponse({ url: location.href, title: document.title, job, sent, ...(links.length > 0 ? { links } : {}) });
        return false;
      }
      case 'frame:cursor': {
        sendResponse(cursor?.box() ?? null);
        return false;
      }
      case 'frame:insert': {
        if (typeof message.text !== 'string') return false;
        // A blank frame has no origin of its own; the background has looked at the one around it.
        if (location.origin !== message.origin && !/^about:/.test(location.href)) {
          sendResponse(false);
          return false;
        }
        let done = false;
        try {
          done = cursor?.insert(message.text) ?? false;
        } catch {
          /* the panel then copies it instead */
        }
        sendResponse(done);
        return false;
      }
      case 'frame:check': {
        try {
          sendResponse(checker?.check() ?? []);
        } catch {
          sendResponse(null);
        }
        return false;
      }
      case 'frame:checkFocus': {
        sendResponse(typeof message.id === 'string' && (checker?.focus(message.id) ?? false));
        return false;
      }
      case 'frame:restoreDrafts': {
        const { origin, drafts: kept } = message;
        if (!Array.isArray(kept) || (location.origin !== origin && !/^about:/.test(location.href))) {
          sendResponse([]);
          return false;
        }
        let done: string[] = [];
        try {
          done = drafts?.restore(kept.filter((d) => typeof d?.label === 'string' && typeof d.text === 'string')) ?? [];
        } catch {
          /* the panel still has them to copy */
        }
        sendResponse(done);
        return false;
      }
      case 'frame:preview': {
        const { resume, files, presetId, recipes, sensitiveFields, answerTemplates } = message;
        if (typeof resume !== 'object' || resume === null || typeof files !== 'object' || files === null) return false;
        Promise.resolve()
          .then(() =>
            handlers.preview({
              resume,
              files,
              ...(presetId ? { presetId } : {}),
              ...(Array.isArray(recipes) ? { recipes } : {}),
              ...(sensitiveFields === 'fill' ? { sensitiveFields } : {}),
              ...(answerTemplates && typeof answerTemplates === 'object' ? { answerTemplates } : {}),
            }),
          )
          .then(sendResponse, () => sendResponse(undefined));
        return true;
      }
      case 'frame:fill': {
        const { resume, files, filter, presetId, recipes, sensitiveFields, answerTemplates } = message;
        if (typeof resume !== 'object' || resume === null || typeof files !== 'object' || files === null) return false;
        handlers
          .fill({
            resume,
            files,
            ...(filter ? { filter } : {}),
            ...(presetId ? { presetId } : {}),
            ...(Array.isArray(recipes) ? { recipes } : {}),
            ...(sensitiveFields === 'fill' ? { sensitiveFields } : {}),
            ...(answerTemplates && typeof answerTemplates === 'object' ? { answerTemplates } : {}),
          })
          .then(sendResponse, () => sendResponse(undefined));
        return true;
      }
      case 'frame:fillOne': {
        const { fieldId, fieldKey, resume, files, answerTemplates } = message;
        if (typeof fieldId !== 'string' || typeof fieldKey !== 'string') return false;
        if (!getFieldKeyDef(fieldKey) && !isAttachmentKey(fieldKey)) return false;
        if (typeof resume !== 'object' || resume === null || typeof files !== 'object' || files === null) return false;
        handlers
          .fillOne({
            fieldId,
            fieldKey: fieldKey as FieldKey,
            resume,
            files,
            ...(answerTemplates && typeof answerTemplates === 'object' ? { answerTemplates } : {}),
          })
          .then(sendResponse, () => sendResponse(undefined));
        return true;
      }
      case 'frame:focus': {
        if (typeof message.fieldId !== 'string') return false;
        handlers.focus(message.fieldId);
        return false;
      }
      case 'frame:readFields': {
        const { fieldIds, blank } = message;
        if (!Array.isArray(fieldIds) || !fieldIds.every((id) => typeof id === 'string')) return false;
        sendResponse(handlers.read?.(fieldIds, blank === true) ?? []);
        return false;
      }
      case 'frame:undoFill': {
        sendResponse(handlers.undoFill?.() ?? null);
        return false;
      }
      case 'frame:captureFingerprint': {
        if (typeof message.fieldId !== 'string') return false;
        Promise.resolve()
          .then(() => handlers.captureFingerprint?.(message.fieldId) ?? null)
          .then(sendResponse, () => sendResponse(null));
        return true;
      }
      case 'frame:inspectorStart': {
        handlers.inspectorStart?.();
        return false;
      }
      case 'frame:inspectorStop': {
        handlers.inspectorStop?.();
        return false;
      }
      case 'frame:apply': {
        if (typeof message.fieldId !== 'string') return false;
        const request: { fieldId: string; text?: string; optionLabel?: string; undo?: boolean } = { fieldId: message.fieldId };
        if (typeof message.text === 'string') request.text = message.text;
        if (typeof message.optionLabel === 'string') request.optionLabel = message.optionLabel;
        if (message.undo === true) request.undo = true;
        handlers.apply(request).then(sendResponse, () => sendResponse(undefined));
        return true;
      }
      case 'frame:stepState': {
        if (!steps) return false;
        sendResponse(steps.stepState());
        return false;
      }
      case 'frame:pressNext': {
        if (!steps) return false;
        sendResponse(steps.pressNext());
        return false;
      }
      default:
        return false;
    }
  };
}
