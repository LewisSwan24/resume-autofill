// The 简历 tab: the profile page (简历资料). Pick a resume, pick a module, edit it. Two screens, the module list and
// one module; which module is open lives in the app's navigation state, so it survives a trip to another tab.
import { StaleList } from '../../../src/ui/StaleList';
import { ProofList } from '../../../src/ui/ProofList';
import { defaultTimeZone, localDate } from './tracker/model/dates';
import { useMemo, type ReactNode } from 'react';
import { auditResume } from '../../../src/audit';
import {
  MODULES,
  gapsOf,
  getByPath,
  issuesForResume,
  updateResume,
  type ArrayModuleName,
  type MetGaps,
  type ModuleMeta,
  type ModuleName,
} from '../../../src/editor';
import { materializeResume, type Profile, type Resume } from '../../../src/schema';
import type { JumpTarget } from './home/summary';
import { AttachmentsBody, WorkFileField, attachedCount } from './AttachmentsScreen';
import { FileFieldContext, blankValue, isFilled, type ResumeEdit } from './fields';
import { Icon, MODULE_ICONS } from './Icon';
import { useMT } from './i18n';
import { ModuleBody, entrySummary } from './ModuleScreen';
import type { FocusTarget } from './navigation';
import { ResumeChecks } from './ResumeChecks';
import { ResumeSwitcher, startResume } from './ResumeSwitcher';
import type { FileStore } from './store/fileStore';
import type { HistoryStore } from './store/historyStore';
import type { SaveDocument } from './settings/ExportSheet';
import { IconButton, SaveStatusLine, type ToastMessage } from './ui';
import type { ProfileEditor } from './useProfileEditor';

const GAPS_SHOWN = 10;

/** The modules this page edits: all of the extension editor's, in its order (attachments last). */
export const PROFILE_MODULES: readonly ModuleMeta[] = MODULES;

function moduleCaption(meta: ModuleMeta, resume: Resume, t: ReturnType<typeof useMT>): string {
  if (meta.container === 'attachments') {
    const n = attachedCount(resume);
    return n === 0 ? t('m.notFilled') : t('m.attached', { n });
  }
  if (meta.repeatable) {
    const entries = resume[meta.module as ArrayModuleName] as unknown as Record<string, unknown>[];
    if (entries.length === 0) return t('m.notFilled');
    const summary = entrySummary(meta, entries[0]!);
    const count = t('m.entries', { n: entries.length });
    return summary ? `${count} · ${summary}` : count;
  }
  const base = meta.container === 'root' ? '' : `${meta.module}.`;
  const filled = meta.fields.filter((f) => isFilled(getByPath(resume, `${base}${f.key}`), blankValue(meta, f))).length;
  return filled === 0 ? t('m.notFilled') : t('m.filled', { n: filled });
}

export interface ResumeTabProps {
  editor: ProfileEditor;
  files: FileStore;
  module: ModuleName | null;
  onModule: (module: ModuleName | null) => void;
  focus: FocusTarget | null;
  onFocusDone: () => void;
  showToast: (toast: Omit<ToastMessage, 'id'>) => void;
  /** A file was just stored and is not yet in the resume: keep the sweep away from it. */
  onStored: (id: string) => void;
  /** Read a PDF or Word resume (the resume import's picker). */
  onImportResume?: () => void;
  /** Read the resume PDF stored in a resume's attachment slot. */
  onReadStored?: (fileId: string, resumeId: string) => void;
  /** Earlier versions of the resumes. */
  history?: HistoryStore;
  /** Fields the fills on this phone found empty. */
  metGaps?: MetGaps | undefined;
  onJump?: (resumeId: string, target: JumpTarget) => void;
  saveDocument?: SaveDocument | undefined;
}

export function ResumeTab({
  editor,
  files,
  module: moduleName,
  onModule,
  focus,
  onFocusDone,
  showToast,
  onStored,
  onImportResume,
  onReadStored,
  history,
  metGaps,
  onJump,
  saveDocument,
}: ResumeTabProps) {
  const t = useMT();
  const { profile, edit } = editor;
  const index = profile ? profile.resumes.findIndex((r) => r.id === profile.activeResumeId) : -1;
  const resume = index >= 0 ? profile!.resumes[index] : undefined;
  const audit = useMemo(() => (resume ? auditResume(resume) : null), [resume]);
  const gaps = useMemo(() => (resume ? gapsOf(materializeResume(resume, profile!.resumes), metGaps ?? {}) : []), [resume, profile, metGaps]);
  const topFinding = audit?.findings.find((f) => f.target) ?? null;

  if (editor.loadError) {
    return (
      <ListHeader title={t('m.title')}>
        <p className="m-empty">{t('m.loadFailed', { message: editor.loadError })}</p>
      </ListHeader>
    );
  }
  if (!profile) return null;

  if (!resume || !audit) {
    return (
      <ListHeader title={t('m.title')}>
        <div className="m-card m-card--padded m-start">
          <p className="m-empty">{t('m.empty')}</p>
          {onImportResume ? (
            <button type="button" className="m-button m-button--primary m-button--wide" onClick={onImportResume}>
              <Icon name="file-earmark-pdf" />
              <span>{t('m.ri.entry')}</span>
            </button>
          ) : null}
          <button
            type="button"
            className={onImportResume ? 'm-button m-button--wide' : 'm-button m-button--primary m-button--wide'}
            onClick={() => edit((p) => startResume(p, 'zh-CN', t('m.defaultTitle.zh')), { immediate: true })}
          >
            <Icon name="plus-lg" />
            <span>{t('m.newZh')}</span>
          </button>
          <button
            type="button"
            className="m-button m-button--wide"
            onClick={() => edit((p) => startResume(p, 'en-AU', t('m.defaultTitle.en')), { immediate: true })}
          >
            <Icon name="plus-lg" />
            <span>{t('m.newEn')}</span>
          </button>
        </div>
      </ListHeader>
    );
  }

  const issues = issuesForResume(editor.issues, index);
  const editResume: ResumeEdit = (change) => edit((p: Profile) => updateResume(p, resume.id, change));
  const editResumeNow: ResumeEdit = (change) => edit((p: Profile) => updateResume(p, resume.id, change), { immediate: true });
  const meta = moduleName ? PROFILE_MODULES.find((m) => m.module === moduleName) : undefined;

  if (meta) {
    return (
      <>
        <header className="m-header m-header--module">
          <IconButton icon="arrow-left" label={t('m.back')} onClick={() => onModule(null)} />
          <h1 className="m-title" tabIndex={-1}>
            {t(meta.labelKey)}
          </h1>
        </header>
        <SaveStatusLine status={editor.status} />
        {meta.container === 'attachments' ? (
          <AttachmentsBody
            key={resume.id}
            resume={resume}
            files={files}
            edit={editResumeNow}
            showToast={showToast}
            onStored={onStored}
            onReadStored={onReadStored}
            saveDocument={saveDocument}
            focus={focus}
            onFocusDone={onFocusDone}
          />
        ) : (
          <FileFieldContext.Provider value={(f) => <WorkFileField {...f} files={files} onStored={onStored} />}>
            <ModuleBody
              key={`${resume.id}:${meta.module}`}
              meta={meta}
              resume={resume}
              issues={issues}
              edit={editResume}
              showToast={showToast}
              focus={focus}
              onFocusDone={onFocusDone}
              notes={profile?.workNotes}
              onNotes={(workNotes) => edit((p) => ({ ...p, workNotes }), { immediate: true })}
            />
          </FileFieldContext.Provider>
        )}
      </>
    );
  }

  return (
    <ListHeader title={t('m.title')}>
      <ResumeSwitcher profile={profile} edit={edit} showToast={showToast} onImportResume={onImportResume} />
      <SaveStatusLine status={editor.status} />
      <section className="m-card m-card--padded" aria-label={t('m.audit.title')}>
        <div className="m-row__text">
          <span className="m-row__name">{t('m.audit.title')}</span>
          <span className="m-row__caption">
            {t('m.audit.score', { score: audit.overallScore, grade: audit.grade })}
            {audit.findings.length === 0 ? ` · ${t('m.audit.clean')}` : ''}
          </span>
        </div>
        {topFinding?.target ? (
          <button
            type="button"
            className="m-button"
            style={{ marginTop: 8 }}
            onClick={() => onModule(topFinding.target!.module)}
          >
            <span>{t(topFinding.messageKey, topFinding.messageParams)}</span>
          </button>
        ) : null}
      </section>
      {onJump ? (
        <StaleList
          resume={materializeResume(resume, profile.resumes)}
          today={localDate(Date.now(), defaultTimeZone())}
          classes={{ box: 'm-card m-card--padded', title: 'm-label', note: 'm-help', row: 'm-library__actions', button: 'm-button m-button--small' }}
          onJump={(target) => onJump(resume.id, target)}
          onSave={
            saveDocument
              ? (name, text) =>
                  void saveDocument({ name, mimeType: 'text/calendar', bytes: new TextEncoder().encode(text) }).then(
                    (r) => (r === 'saved' ? showToast({ text: t('m.export.done') }) : undefined),
                    () => showToast({ text: t('m.list.saveFailed') }),
                  )
              : undefined
          }
        />
      ) : null}
      {onJump ? (
        <ProofList
          resume={resume}
          classes={{ box: 'm-card m-card--padded', title: 'm-label', note: 'm-help', list: 'm-sheet-stack', row: 'm-row-actions', button: 'm-button m-button--small' }}
          onChange={(change, n) => {
            const old = resume;
            editResumeNow(change);
            showToast({ text: t('proof.fixed', { n }), action: { label: t('options.undo'), onClick: () => editResumeNow(() => old) } });
          }}
          onJump={(target) => onJump(resume.id, target)}
        />
      ) : null}
      {gaps.length > 0 && onJump ? (
        <details className="m-card m-card--padded" open={gaps.some((g) => g.times > 0) || undefined}>
          <summary className="m-label">{t('gaps.title', { n: gaps.length })}</summary>
          <p className="m-help">{t('gaps.lead')}</p>
          <div className="m-library__actions">
            {gaps.slice(0, GAPS_SHOWN).map((g) => (
              <button key={g.key} type="button" className="m-button m-button--small" onClick={() => onJump(resume.id, g.target)}>
                {t(g.labelKey)}
                {g.times > 0 ? ` · ${t('gaps.times', { n: g.times })}` : ''}
              </button>
            ))}
          </div>
        </details>
      ) : null}
      <ul className="m-card m-modules" aria-label={t('m.modules')}>
        {PROFILE_MODULES.map((m) => (
          <li key={m.module}>
            <button type="button" className="m-row" onClick={() => onModule(m.module)}>
              <span className="m-row__tile">
                <Icon name={MODULE_ICONS[m.module]} />
              </span>
              <span className="m-row__text">
                <span className="m-row__name">{t(m.labelKey)}</span>
                <span className="m-row__caption">{moduleCaption(m, resume, t)}</span>
              </span>
              <Icon name="chevron-right" />
            </button>
          </li>
        ))}
      </ul>
      <ResumeChecks key={resume.id} profile={profile} resume={resume} files={files} history={history} edit={edit} showToast={showToast} />
    </ListHeader>
  );
}

/** Title row of the module list. The interface language switch moved to Settings. */
function ListHeader({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <header className="m-header">
        <h1 className="m-title" tabIndex={-1}>
          {title}
        </h1>
      </header>
      {children}
    </>
  );
}
