// Side panel: toolbar (title, active resume, the way to the profile and help pages, refresh) + fill report of the current tab.
// Layout follows DESIGN-SYSTEM §6.2-B: a `paper` page with `surface` islands, no shadows.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FieldReport } from '../../src/engine/types';
import { resolveLanguage, setLanguage, useLanguage, useT } from '../../src/i18n';
import { systemName, systemOf } from '../../src/sites/systems';
import { addAskedShort, addMetGaps, addOpenQuestions, loadProfile, saveProfile, setUiLanguage } from '../../src/storage';
import { Icon } from '../../src/ui/Icon';
import { LanguageToggle } from '../../src/ui/LanguageToggle';
import { HELP_PAGE, openExtensionPage, openProfilePage } from '../../src/ui/pages';
import { groupOf, type StatusGroupId } from '../../src/ui/status';
import { isHeldAnswer, isRetryable } from '../../src/fill/report';
import { FilterChips } from './FilterChips';
import { countGroups, filterByGroups, sortBySeverity, toggleGroup } from './model';
import { EmptyState, IconButton, LoadingList, Notice, Toast } from './parts';
import { PreviewList, type PreviewCommitPayload } from './PreviewList';
import { EntryOverview } from './EntryOverview';
import { JobCard } from './JobCard';
import { JobLinksCard } from './JobLinksCard';
import { PickCard } from './PickCard';
import { ReportList } from './ReportList';
import { KeepSentCard, recordFor } from './KeepSentCard';
import { KeepTypedCard } from './KeepTypedCard';
import { NextCard } from './NextCard';
import { SentCard } from './SentCard';
import { TypedDraftsCard } from './TypedDraftsCard';
import { ResumeSwitcher } from './ResumeSwitcher';
import { useActiveTab } from './useActiveTab';
import { useApplications, useJobPage } from './useJobPage';
import { useFieldActions } from './useFieldActions';
import { usePreview } from './usePreview';
import { useProfile } from './useProfile';
import { useReport } from './useReport';
import { browser } from 'wxt/browser';
import type { InspectorTargetInfo } from '../../src/content/inspector';
import { FIELD_KEYS, isSample, materializeResume, type SiteRecipe, type SiteRecipeFingerprint } from '../../src/schema';
import { wizardKey, type WizardSessionState } from '../../src/background/wizardSession';
import { isFromExtension, isValidMessage, sendToBackground, type UndoFillResult } from '../../src/messaging';
import { keepAnswer, questionsLeft, usedAnswer } from '../../src/library';
import { guessCompany, isHttpUrl, leftHere, recordFillApplication, saveJobApplication, updateApplication } from '../../src/tracker';
import { keepTyped, resumeToKeep, updateResume } from '../../src/editor';
import { shortQuestionsLeft } from '../../src/library/askedShort';
import { withFamily } from '../../src/editor/askFamily';
import { jobOfForm } from '../../src/tailor/answersVsJob';
import { FamilyAsk } from '../../src/ui/FamilyAsk';
import { AskOnce } from '../../src/ui/AskOnce';
import { LeftForms } from '../../src/ui/LeftForms';
import { PauseFill } from '../../src/ui/PauseFill';
import { CompareSent } from '../../src/ui/CompareSent';
import { OtherLanguage } from '../../src/ui/OtherLanguage';
import { SendCheck } from '../../src/ui/SendCheck';
import '../../src/ui/fonts.css';
import '../../src/ui/theme.css';
import './sidepanel.css';

const NO_FIELDS: readonly FieldReport[] = [];

/** The way to the profile editor (the options page), with its word: an icon alone was not found. */
function ProfileButton({ label }: { label: string }) {
  return (
    <button type="button" className="raf-btn raf-profile-btn" onClick={openProfilePage}>
      <Icon name="person-vcard" />
      <span className="raf-btn-text">{label}</span>
    </button>
  );
}

export default function App() {
  const t = useT();
  const language = useLanguage();
  const { profile, vaultLocked } = useProfile();
  const tabId = useActiveTab();
  const preview = usePreview(tabId, Boolean(profile?.settings.previewBeforeFill));
  const { report, loading, error, reload, patchField } = useReport(tabId);
  const { page: jobPage, reread } = useJobPage(tabId);
  const applications = useApplications();
  const { focus, apply, fillOne } = useFieldActions(tabId, patchField);
  const [retryBusy, setRetryBusy] = useState(false);
  /** What the last undo could not put back; shown until the next fill or the applicant closes it. */
  const [undone, setUndone] = useState<UndoFillResult | null>(null);
  const [replaceBusy, setReplaceBusy] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<StatusGroupId>>(new Set());
  const [switchFailed, setSwitchFailed] = useState(false);
  const [inspectorActive, setInspectorActive] = useState(false);
  const [pickedState, setPickedState] = useState<{ url: string; target: InspectorTargetInfo } | null>(null);
  const [pickedFieldKey, setPickedFieldKey] = useState<string>(FIELD_KEYS[0]?.key ?? 'basics.familyName');
  const [previewBusy, setPreviewBusy] = useState(false);
  const [wizard, setWizard] = useState<WizardSessionState | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);

  // UI language follows the stored setting. Until the profile is read the panel keeps the language it has,
  // so a Chinese setting does not flash the browser's English first.
  const uiLanguage = profile?.settings.uiLanguage;
  useEffect(() => {
    if (!uiLanguage) return;
    const language = resolveLanguage(uiLanguage, navigator.language);
    setLanguage(language);
    document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en';
  }, [uiLanguage]);
  useEffect(() => {
    document.title = t('panel.title');
  }, [t]);

  const fields = report?.fields ?? NO_FIELDS;
  const counts = useMemo(() => countGroups(fields), [fields]);
  const rows = useMemo(() => sortBySeverity(filterByGroups(fields, selected)), [fields, selected]);

  const dismissToast = useCallback(() => setToast(null), []);
  const onApplied = useCallback(() => setToast({ id: Date.now(), text: t('panel.applied') }), [t]);

  // One sentence in the same groups as the chips (and the FAB card): filled, to review, not filled.
  // "No data" is neutral and never counted as something to look at.
  const system = useMemo(() => (report ? systemOf(report.url) : null), [report]);
  const { filled, review, failed } = counts;
  const summary =
    review > 0 && failed > 0
      ? t('panel.summaryBoth', { filled, review, failed })
      : review > 0
        ? t('panel.summaryReview', { filled, review })
        : failed > 0
          ? t('panel.summaryFailed', { filled, failed })
          : t('panel.summaryClear', { filled });

  const retryCount = useMemo(() => fields.filter(isRetryable).length, [fields]);
  const retry = useCallback(async () => {
    if (tabId === null) return;
    setRetryBusy(true);
    try {
      const res = await sendToBackground({ type: 'fill:retry', tabId });
      setToast({ id: Date.now(), text: res?.ok ? t('panel.retryDone') : t('panel.retryFailed', { message: res?.error ?? t('panel.noResponse') }) });
    } catch (error) {
      setToast({ id: Date.now(), text: t('panel.retryFailed', { message: error instanceof Error ? error.message : String(error) }) });
    } finally {
      setRetryBusy(false);
    }
  }, [tabId, t]);

  const undoFill = useCallback(async () => {
    if (tabId === null) return;
    setRetryBusy(true);
    const result = await sendToBackground({ type: 'fill:undo', tabId }).catch(() => null);
    setRetryBusy(false);
    if (!result) return setToast({ id: Date.now(), text: t('panel.undoFailed') });
    reload();
    setUndone(result.manual.length > 0 || result.addedCards > 0 ? result : null);
    setToast({ id: Date.now(), text: t('panel.undone', { n: result.restored }) });
  }, [tabId, reload, t]);
  useEffect(() => setUndone(null), [tabId]);
  useEffect(() => {
    if (report?.finishedAt) setUndone(null);
  }, [report?.finishedAt]);

  // A page holding an earlier resume (a site's own resume, being updated): the resume's answers over every box that
  // kept its own, one box after another, the way "fill this one" writes one.
  const heldRows = useMemo(() => fields.filter(isHeldAnswer), [fields]);
  const replaceHeld = useCallback(async () => {
    setReplaceBusy(true);
    try {
      let done = 0;
      for (const field of heldRows) if ((await fillOne(field, field.fieldKey!)).ok) done += 1;
      setToast({ id: Date.now(), text: done === heldRows.length ? t('panel.replaceHeldDone', { done }) : t('panel.replaceHeldPartial', { done, left: heldRows.length - done }) });
    } finally {
      setReplaceBusy(false);
    }
  }, [heldRows, fillOne, t]);

  const commitPreview = useCallback(
    async (payload: PreviewCommitPayload) => {
      if (tabId === null) return;
      setPreviewBusy(true);
      try {
        await sendToBackground({ type: 'fill:commitPreview', tabId, ...payload });
      } finally {
        setPreviewBusy(false);
      }
    },
    [tabId],
  );

  const cancelPreview = useCallback(() => {
    if (tabId === null) return;
    void sendToBackground({ type: 'fill:cancelPreview', tabId }).catch(() => undefined);
  }, [tabId]);

  const activeResume = useMemo(() => {
    const raw = profile?.resumes.find((r) => r.id === profile.activeResumeId) ?? null;
    return raw && profile ? materializeResume(raw, profile.resumes) : raw;
  }, [profile]);

  useEffect(() => setWizard(null), [tabId]);
  // One page of a form is no reason to speak of several: the first page says so only when it has a Next button.
  const [hasNext, setHasNext] = useState(false);
  const firstPage = wizard?.stepCount === 1 && !wizard.advance;
  useEffect(() => {
    setHasNext(false);
    if (!firstPage || tabId === null) return;
    let live = true;
    void sendToBackground({ type: 'wizard:stepAction', tabId })
      .then((res) => live && setHasNext((res as { action?: unknown } | undefined)?.action === 'next'))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [firstPage, tabId, report?.finishedAt]);
  // A new report has it read again; until then the buttons stay where they are.
  useEffect(() => {
    if (tabId === null) return;
    const key = wizardKey(tabId);
    void browser.storage.session
      .get(key)
      .then((stored) => {
        const res = stored[key] as WizardSessionState | undefined;
        setWizard(res && typeof res.stepCount === 'number' ? res : null);
      })
      .catch(() => undefined);
  }, [tabId, report?.finishedAt]);

  const persistLearnedSiteRule = useCallback(
    async (
      url: string,
      opts: { fingerprint: SiteRecipeFingerprint; fieldKey?: string | null; constantValue?: string },
    ): Promise<string | null> => {
      let host = '';
      try {
        host = new URL(url).hostname;
      } catch {
        return null;
      }
      if (!host) return null;
      const current = await loadProfile();
      const recipeId = `user-${host.replace(/[^a-z0-9.-]/gi, '_')}`;
      const existing = current.recipes ?? [];
      const idx = existing.findIndex((r) => r.id === recipeId);
      const newRule = {
        id: `rule-${Date.now()}`,
        fingerprint: opts.fingerprint,
        ...(opts.fieldKey ? { fieldKey: opts.fieldKey } : {}),
        ...(opts.constantValue?.trim() ? { constantValue: opts.constantValue.trim() } : {}),
        transformPreset: 'trim' as const,
      };
      const baseRecipe: SiteRecipe =
        idx >= 0
          ? existing[idx]!
          : {
              id: recipeId,
              name: host,
              hostPattern: host,
              enabled: true,
              updatedAt: Date.now(),
              rules: [],
            };
      const updatedRecipe: SiteRecipe = {
        ...baseRecipe,
        updatedAt: Date.now(),
        rules: [...baseRecipe.rules, newRule].slice(-100),
      };
      const nextRecipes = idx >= 0 ? existing.map((r, i) => (i === idx ? updatedRecipe : r)) : [...existing, updatedRecipe];
      await saveProfile({ ...current, recipes: nextRecipes });
      return host;
    },
    [],
  );

  useEffect(() => {
    setInspectorActive(false);
    setPickedState(null);
    if (tabId === null) return;
    const pickKey = `inspectorPick:${tabId}`;
    browser.storage.session
      .get(pickKey)
      .then((stored) => {
        const val = stored[pickKey] as { url?: string; target?: InspectorTargetInfo } | undefined;
        if (val?.target && typeof val.url === 'string') {
          setPickedState({ url: val.url, target: val.target });
          setPickedFieldKey(val.target.fieldKey ?? FIELD_KEYS[0]?.key ?? 'basics.familyName');
        }
      })
      .catch(() => undefined);

    const onMessage = (message: unknown, sender: { id?: string; tab?: unknown }) => {
      if (!isFromExtension(sender) || sender.tab != null || !isValidMessage(message)) return;
      if (message.type === 'wizard:updated' && message.tabId === tabId) {
        const next = message.session;
        setWizard(next && typeof next.stepCount === 'number' ? next : null);
        return;
      }
      if (message.type === 'inspector:picked' && 'tabId' in message && message.tabId === tabId) {
        setInspectorActive(false);
        setPickedState({ url: message.url, target: message.target });
        setPickedFieldKey(message.target.fieldKey ?? FIELD_KEYS[0]?.key ?? 'basics.familyName');
      }
    };
    browser.runtime.onMessage.addListener(onMessage);
    return () => {
      browser.runtime.onMessage.removeListener(onMessage);
    };
  }, [tabId]);

  const recordFieldRecipe = useCallback(
    async (field: FieldReport, answerText: string) => {
      if (tabId === null || field.frameId === undefined || !report?.url) return;
      const fp = await sendToBackground({
        type: 'field:captureFingerprint',
        tabId,
        frameId: field.frameId,
        fieldId: field.fieldId,
      }).catch(() => null);
      if (!fp) {
        setToast({ id: Date.now(), text: t('panel.recipe.failed') });
        return;
      }
      const savedHost = await persistLearnedSiteRule(report.url, {
        fingerprint: fp,
        fieldKey: field.fieldKey,
        constantValue: answerText,
      });
      if (savedHost) setToast({ id: Date.now(), text: t('panel.recipe.recorded') });
    },
    [tabId, report?.url, persistLearnedSiteRule, t],
  );

  const savePickedInspectorRule = useCallback(async () => {
    if (!pickedState) return;
    const host = await persistLearnedSiteRule(pickedState.url, {
      fingerprint: pickedState.target.fingerprint,
      fieldKey: pickedFieldKey,
    });
    if (host) {
      setToast({ id: Date.now(), text: t('panel.inspector.saved', { host, fieldKey: pickedFieldKey }) });
      if (tabId !== null) {
        void browser.storage.session.remove(`inspectorPick:${tabId}`).catch(() => undefined);
      }
      setPickedState(null);
    }
  }, [pickedState, pickedFieldKey, persistLearnedSiteRule, tabId, t]);

  const pageCompany = jobPage?.job?.company || (report ? guessCompany(jobPage?.title, report.url) : '');
  const answerLibrary = useMemo(
    () => ({
      list: profile?.answerLibrary ?? [],
      company: pageCompany,
      onUsed: async (id: string) => {
        const current = await loadProfile();
        if (current.answerLibrary) await saveProfile({ ...current, answerLibrary: usedAnswer(current.answerLibrary, id) });
      },
    }),
    [profile?.answerLibrary, pageCompany],
  );
  const saveCustomAnswer = useCallback(
    async (question: string, answer: string) => {
      const current = await loadProfile();
      // An answer that names the company is for that company only.
      const company = pageCompany && answer.toLowerCase().includes(pageCompany.toLowerCase()) ? pageCompany : '';
      await saveProfile({ ...current, answerLibrary: keepAnswer(current.answerLibrary ?? [], { question, answer, company }) });
    },
    [pageCompany],
  );

  // What this form asked and nothing here could answer waits in the library, once for each fill.
  const notedReport = useRef<unknown>(null);
  useEffect(() => {
    if (!report || !profile || preview || notedReport.current === report) return;
    notedReport.current = report;
    let host = '';
    try {
      host = new URL(report.url).host;
    } catch {
      return;
    }
    void addMetGaps(fields).catch(() => undefined);
    void addAskedShort(shortQuestionsLeft(fields)).catch(() => undefined);
    void addOpenQuestions(questionsLeft(fields, profile.answerLibrary ?? []), host).catch(() => undefined);
  }, [report, profile, preview, fields]);

  const saveReport = useCallback(async () => {
    if (!report || !isHttpUrl(report.url)) return null;
    const activeResume = profile?.resumes.find((r) => r.id === profile.activeResumeId);
    const record = await recordFillApplication({
      url: report.url,
      filled: counts.filled,
      attention: counts.review + counts.failed,
      skipped: Math.max(0, fields.length - counts.filled - counts.review - counts.failed),
      ...(profile?.activeResumeId ? { resumeId: profile.activeResumeId } : {}),
      ...(activeResume ? { variantId: activeResume.id, variantTitle: activeResume.title } : {}),
      locale: activeResume?.locale,
      ...(jobPage?.url === report.url ? { title: jobPage.title } : {}),
    });
    if (jobPage?.job && jobPage.url === report.url) await saveJobApplication({ url: jobPage.url, title: jobPage.title, ...jobPage.job });
    return record;
  }, [report, counts, fields.length, profile, jobPage]);
  const saveReportToTracker = useCallback(async () => {
    if (await saveReport()) setToast({ id: Date.now(), text: t('panel.savedTracker') });
  }, [saveReport, t]);
  /** The application this form belongs to, also when it was opened days ago. */
  const pageRecord = jobPage ? (leftHere(applications, jobPage.url) ?? recordFor(jobPage.url, applications)) : undefined;
  const formLeft = jobPage && fields.length === 0 ? leftHere(applications, jobPage.url) : null;

  return (
    <div className="raf-panel-app">
      <header className="raf-header">
        <div className="raf-toolbar raf-toolbar--rows">
          <div className="raf-toolbar-row">
            <h1 className="raf-toolbar-title">{t('panel.title')}</h1>
            <div className="raf-toolbar-end">
              {/* A failed write leaves the language as it was, which the toggle then still shows: nothing else to say. */}
              <LanguageToggle onChange={(language) => void setUiLanguage(language).catch(() => undefined)} />
              <IconButton icon="book" label={t('common.help')} onClick={() => openExtensionPage(HELP_PAGE)} />
              <IconButton icon="arrow-clockwise" label={t('panel.refresh')} onClick={() => (reload(), reread())} />
            </div>
          </div>
          {profile ? (
            <>
              {profile.resumes.length > 0 ? (
                <div className="raf-toolbar-row">
                  <ResumeSwitcher profile={profile} onError={(message) => setSwitchFailed(message !== null)} />
                </div>
              ) : null}
              <div className="raf-toolbar-row">
                <ProfileButton label={t('common.editProfile')} />
                {tabId !== null ? (
                  <button
                    type="button"
                    className={`raf-btn${inspectorActive ? ' raf-btn-primary' : ''}`}
                    aria-pressed={inspectorActive}
                    onClick={() => {
                      const next = !inspectorActive;
                      setInspectorActive(next);
                      void sendToBackground({
                        type: next ? 'inspector:start' : 'inspector:stop',
                        tabId,
                      }).catch(() => undefined);
                    }}
                  >
                    <Icon name="search" size={14} />
                    <span>{t(inspectorActive ? 'panel.inspector.stop' : 'panel.inspector.start')}</span>
                  </button>
                ) : null}
              </div>
            </>
          ) : (
            <div className="raf-toolbar-row">
              <span className="raf-skeleton raf-skeleton-select" aria-hidden="true" />
            </div>
          )}
        </div>
      </header>

      <main className="raf-main">
        {inspectorActive ? <p className="raf-help">{t('panel.inspector.activeHint')}</p> : null}
        {pickedState ? (
          <section className="raf-inspector-panel" aria-label={t('panel.inspector.pickedTitle', { label: pickedState.target.label })}>
            <strong>{t('panel.inspector.pickedTitle', { label: pickedState.target.label })}</strong>
            <div className="raf-inspector-form">
              <select
                className="raf-inspector-select"
                aria-label={t('panel.inspector.fieldKeyLabel')}
                value={pickedFieldKey}
                onChange={(e) => setPickedFieldKey(e.target.value)}
              >
                {FIELD_KEYS.map((k) => (
                  <option key={k.key} value={k.key}>
                    {k.key}
                  </option>
                ))}
              </select>
              <button type="button" className="raf-btn raf-btn-primary raf-btn-small" onClick={() => void savePickedInspectorRule()}>
                {t('panel.inspector.saveRule')}
              </button>
              <button type="button" className="raf-btn raf-btn-small" aria-label={t('common.close')} onClick={() => setPickedState(null)}>
                <Icon name="x-lg" size={14} />
              </button>
            </div>
          </section>
        ) : null}
        {vaultLocked ? (
          <Notice
            tone="danger"
            title={t('panel.vaultLockedTitle')}
            action={<ProfileButton label={t('panel.vaultUnlockBtn')} />}
          >
            {t('panel.vaultLockedText')}
          </Notice>
        ) : null}
        {wizard && (wizard.stepCount > 1 || wizard.advance || hasNext) ? (
          <Notice
            action={
              <>
                {wizard.advance?.running ? (
                  <button
                    type="button"
                    className="raf-btn raf-btn-small"
                    onClick={() => {
                      if (tabId !== null) void sendToBackground({ type: 'wizard:stopAdvance', tabId }).catch(() => undefined);
                    }}
                  >
                    {t('common.advance.stop')}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="raf-btn raf-btn-primary raf-btn-small"
                    onClick={() => {
                      if (tabId !== null) void sendToBackground({ type: 'wizard:autoAdvance', tabId }).catch(() => undefined);
                    }}
                  >
                    {t('common.advance.start')}
                  </button>
                )}
                <button
                  type="button"
                  className="raf-btn raf-btn-small"
                  onClick={() => {
                    if (tabId !== null) void sendToBackground({ type: 'wizard:clear', tabId }).catch(() => undefined);
                    setWizard(null);
                  }}
                >
                  {t('panel.wizard.reset')}
                </button>
              </>
            }
          >
            {t('panel.wizard.banner', { step: wizard.stepCount, title: wizard.resumeTitle })}
            {wizard.advance?.running ? (
              <>
                <br />
                <span data-testid="panel-wizard-advance">{t('common.advance.running', { n: wizard.advance.steps })}</span>
              </>
            ) : wizard.advance?.stopReason ? (
              <>
                <br />
                <span data-testid="panel-wizard-advance">{t(`common.advance.stop.${wizard.advance.stopReason}`)}</span>
              </>
            ) : (
              <>
                <br />
                <span data-testid="panel-wizard-advance">{t('common.advance.hint')}</span>
              </>
            )}
          </Notice>
        ) : null}
        {profile && profile.resumes.length === 0 ? (
          <Notice action={<ProfileButton label={t('common.fillProfile')} />}>{t('panel.noResume')}</Notice>
        ) : null}
        {(report?.sample && !undone) || (activeResume && isSample(activeResume)) ? (
          <Notice tone="danger" title={t(report?.sample && !undone ? 'sample.filled.title' : 'sample.title')} action={<ProfileButton label={t('common.fillProfile')} />}>
            {t(report?.sample && !undone ? 'sample.filled.text' : 'sample.panel')}
          </Notice>
        ) : null}
        {switchFailed ? <Notice tone="danger">{t('panel.switchError')}</Notice> : null}
        {error ? (
          <Notice
            tone="danger"
            title={t('panel.error.title')}
            action={
              <button type="button" className="raf-btn" onClick={reload}>
                {t('panel.retry')}
              </button>
            }
          >
            {t('panel.error.text')}
          </Notice>
        ) : null}

        {undone ? (
          <Notice
            action={
              <button type="button" className="raf-btn" onClick={() => setUndone(null)}>
                {t('common.close')}
              </button>
            }
          >
            {undone.manual.length > 0 ? <p>{t('panel.undone.manual', { names: undone.manual.slice(0, 12).join(language === 'zh' ? '、' : ', ') })}</p> : null}
            {undone.addedCards > 0 ? <p>{t('panel.undone.cards', { n: undone.addedCards })}</p> : null}
          </Notice>
        ) : null}

        {jobPage ? (
          <SentCard key={`sent:${jobPage.url}`} page={jobPage} records={applications} onToast={(text) => setToast({ id: Date.now(), text })} />
        ) : null}
        {formLeft && tabId !== null && jobPage ? (
          <LeftForms
            forms={[formLeft]}
            title={false}
            onOpen={formLeft.paused.url === jobPage.url ? undefined : (form) => void browser.tabs.update(tabId, { url: form.paused.url })}
            onForget={(form) => void updateApplication(form.id, { paused: undefined }).catch(() => setToast({ id: Date.now(), text: t('job.failed') }))}
            classes={{ box: 'raf-overview', title: 'raf-summary', note: 'raf-help', list: 'raf-typed', row: 'raf-job-actions', button: 'raf-btn raf-btn-small', open: 'raf-btn raf-btn-primary raf-btn-small' }}
          />
        ) : null}
        {jobPage && tabId !== null ? <NextCard key={`next:${jobPage.url}`} tabId={tabId} url={jobPage.url} records={applications} /> : null}
        {jobPage && tabId !== null ? (
          <TypedDraftsCard key={`drafts:${jobPage.url}`} tabId={tabId} url={jobPage.url} show="drafts" filled={fields.length > 0} onToast={(text) => setToast({ id: Date.now(), text })} />
        ) : null}
        {jobPage?.links ? <JobLinksCard key={`links:${jobPage.url}`} page={jobPage} profile={profile} records={applications} onToast={(text) => setToast({ id: Date.now(), text })} /> : null}
        {jobPage ? (
          <JobCard
            key={jobPage.url}
            page={jobPage}
            profile={profile}
            resume={activeResume}
            records={applications}
            startOpen={fields.length === 0 && !preview}
            onToast={(text) => setToast({ id: Date.now(), text })}
          />
        ) : null}

        {activeResume && tabId !== null && !preview ? (
          <PickCard
            tabId={tabId}
            resume={activeResume}
            answers={profile?.answerLibrary ?? []}
            startOpen={false}
            onToast={(text) => setToast({ id: Date.now(), text })}
          />
        ) : null}

        {preview && tabId !== null ? (
          <PreviewList
            preview={preview}
            busy={previewBusy}
            onFocus={(frameId, fieldId) => focus({ frameId, fieldId } as FieldReport)}
            onCommit={(payload) => void commitPreview(payload)}
            onCancel={cancelPreview}
          />
        ) : loading && tabId !== null ? (
          <LoadingList />
        ) : fields.length === 0 ? (
          error ? null : (
            <EmptyState
              icon="file-earmark-text"
              title={t('panel.emptyTitle')}
              text={t('panel.empty')}
              action={<ProfileButton label={t('common.fillProfile')} />}
            />
          )
        ) : (
          <>
            <section className="raf-overview">
              <div className="raf-overview-head">
                <p className="raf-summary">{summary}</p>
                {retryCount > 0 ? (
                  <button type="button" className="raf-btn" disabled={retryBusy} onClick={() => void retry()}>
                    <Icon name="arrow-clockwise" size={14} />
                    <span>{t('panel.retryRows', { n: retryCount })}</span>
                  </button>
                ) : null}
                {heldRows.length > 0 ? (
                  <button type="button" className="raf-btn" disabled={replaceBusy} onClick={() => void replaceHeld()}>
                    <Icon name="arrow-clockwise" size={14} />
                    <span>{t('panel.replaceHeld', { n: heldRows.length })}</span>
                  </button>
                ) : null}
                {counts.filled + counts.review > 0 ? (
                  <button type="button" className="raf-btn" disabled={retryBusy || replaceBusy} onClick={() => void undoFill()}>
                    <Icon name="arrow-counterclockwise" size={14} />
                    <span>{t('panel.undo')}</span>
                  </button>
                ) : null}
                {report && isHttpUrl(report.url) ? (
                  <button type="button" className="raf-btn" onClick={() => void saveReportToTracker()}>
                    <Icon name="check-circle" size={14} />
                    <span>{t('panel.saveTracker')}</span>
                  </button>
                ) : null}
              </div>
              {system && system.status !== 'recorded' ? <p className="raf-help">{t(`site.${system.status}`, { name: systemName(system, language) })}</p> : null}
              {report?.entries?.length ? <EntryOverview entries={report.entries} fields={report.fields} /> : null}
              <FilterChips
                counts={counts}
                total={fields.length}
                selected={selected}
                onToggle={(g) => setSelected((prev) => toggleGroup(prev, g))}
                onClear={() => setSelected(new Set())}
                asTold={fields.every((f) => groupOf(f.outcome) !== 'nodata' || f.note === 'told_empty')}
              />
            </section>
            {tabId !== null ? (
              <SendCheck
                key={`check:${tabId}:${report?.finishedAt ?? 0}`}
                check={() => sendToBackground({ type: 'page:check', tabId })}
                focus={async (frameId, id) => (await sendToBackground({ type: 'page:checkFocus', tabId, frameId, id })) === true}
                resume={activeResume}
                fileText={async (id) => {
                  const [{ getFile }, { readFileText }] = await Promise.all([import('../../src/storage'), import('../../src/import/read')]);
                  const rec = await getFile(id);
                  const got = rec ? await readFileText(new File([rec.blob], rec.name, { type: rec.type })) : null;
                  return got?.ok ? got.text : null;
                }}
                job={jobOfForm(applications, report?.url ?? '', pageCompany) ?? (jobPage?.job && jobPage.job.text ? { name: [jobPage.job.company, jobPage.job.position].filter(Boolean).join(' · ') || new URL(jobPage.url).host, job: jobPage.job } : null)}
                fields={fields}
                read={async (asked) => {
                  const values = await sendToBackground({ type: 'fields:read', tabId, fields: [...asked] });
                  return Array.isArray(values) ? values : null;
                }}
                show={focus}
                company={pageCompany}
                records={applications}
                classes={{ box: 'raf-overview', title: 'raf-summary', note: 'raf-help', list: 'raf-typed', link: 'raf-link', button: 'raf-btn raf-btn-small', row: 'raf-job-actions' }}
                onSay={(text) => setToast({ id: Date.now(), text })}
              />
            ) : null}
            {tabId !== null && profile && profile.resumes.length > 0 ? (
              <AskOnce
                key={`ask:${tabId}:${report?.finishedAt ?? 0}`}
                fields={fields}
                read={async (asked) => {
                  const values = await sendToBackground({ type: 'fields:read', tabId, fields: [...asked], blank: true });
                  return Array.isArray(values) ? values : null;
                }}
                fill={async (field, text) => (await apply(field, { text })).ok}
                show={focus}
                profile={loadProfile}
                resumeId={profile.activeResumeId}
                url={report?.url ?? ''}
                keep={async (kept) => {
                  const now = await loadProfile();
                  await saveProfile(keepTyped(now, kept, now.activeResumeId, pageCompany));
                  return true;
                }}
                classes={{ box: 'raf-overview', note: 'raf-help', row: 'raf-job-actions', button: 'raf-btn raf-btn-small', primary: 'raf-btn raf-btn-primary raf-btn-small', field: 'raf-field raf-ask-field', label: 'raf-field-label', input: 'raf-input raf-ask-input', area: 'raf-input raf-textarea', link: 'raf-link raf-ask-show', list: 'raf-typed', check: '' }}
                onSay={(text) => setToast({ id: Date.now(), text })}
              />
            ) : null}
            {tabId !== null && profile ? (
              <FamilyAsk
                key={`family:${tabId}:${report?.finishedAt ?? 0}`}
                keys={fields.filter((f) => f.outcome === 'no_data' || f.outcome === 'unmatched').map((f) => f.fieldKey)}
                resume={resumeToKeep(profile, profile.activeResumeId)}
                onSave={async (answers) => {
                  const now = await loadProfile();
                  const base = resumeToKeep(now, now.activeResumeId);
                  if (!base) return false;
                  await saveProfile(updateResume(now, base.id, (r) => withFamily(r, answers)));
                  return true;
                }}
                after="refill"
                classes={{ box: 'raf-overview', note: 'raf-help', row: 'raf-job-actions', button: 'raf-btn raf-btn-small', primary: 'raf-btn raf-btn-primary raf-btn-small', area: 'raf-input raf-textarea', label: 'raf-field-label', list: 'raf-typed', check: 'raf-family-who' }}
                onSay={(text) => setToast({ id: Date.now(), text })}
              />
            ) : null}
            {tabId !== null && profile ? (
              <OtherLanguage
                key={`lang:${tabId}:${report?.finishedAt ?? 0}`}
                fields={fields}
                resume={activeResume ?? null}
                all={profile.resumes}
                read={async (asked) => {
                  const values = await sendToBackground({ type: 'fields:read', tabId, fields: [...asked], blank: true });
                  return Array.isArray(values) ? values : null;
                }}
                fill={async (field, text) => (await apply(field, { text })).ok}
                show={focus}
                classes={{ box: 'raf-overview', note: 'raf-help', row: 'raf-job-actions', button: 'raf-btn raf-btn-small', list: 'raf-typed raf-diff', link: 'raf-link' }}
                onSay={(text) => setToast({ id: Date.now(), text })}
              />
            ) : null}
            {tabId !== null && profile && profile.resumes.length > 0 ? (
              <KeepTypedCard key={`typed:${report?.finishedAt ?? 0}`} tabId={tabId} url={report?.url ?? ''} fields={fields} company={pageCompany} onToast={(text) => setToast({ id: Date.now(), text })} />
            ) : null}
            {tabId !== null && jobPage ? (
              <TypedDraftsCard key={`drafts-offer:${jobPage.url}`} tabId={tabId} url={jobPage.url} show="offer" filled={fields.length > 0} onToast={(text) => setToast({ id: Date.now(), text })} />
            ) : null}
            {tabId !== null && jobPage ? (
              <CompareSent
                key={`diff:${tabId}:${report?.finishedAt ?? 0}`}
                fields={fields}
                url={jobPage.url}
                company={pageCompany}
                position={jobPage.job?.position}
                titles={profile?.resumes.flatMap((r) => r.work.map((w) => w.position)) ?? []}
                records={applications}
                read={async (asked, blank) => {
                  const values = await sendToBackground({ type: 'fields:read', tabId, fields: [...asked], ...(blank ? { blank } : {}) });
                  return Array.isArray(values) ? values : null;
                }}
                fill={async (field, text) => (await apply(field, { text })).ok}
                show={focus}
                classes={{ box: 'raf-overview', note: 'raf-help', row: 'raf-job-actions', button: 'raf-btn raf-btn-small', list: 'raf-typed raf-diff', link: 'raf-link' }}
                onSay={(text) => setToast({ id: Date.now(), text })}
              />
            ) : null}
            {tabId !== null && report && isHttpUrl(report.url) && (!pageRecord || pageRecord.status === 'wish' || pageRecord.status === 'filling') ? (
              <PauseFill
                key={`pause:${tabId}:${report.finishedAt}`}
                fields={fields}
                url={jobPage?.url ?? report.url}
                // Counted in this visit; on the page they had come back to, the earlier count still stands.
                page={Math.max(wizard?.stepCount ?? 1, pageRecord?.paused?.url === report.url ? pageRecord.paused.page : 1)}
                read={async (asked) => {
                  const values = await sendToBackground({ type: 'fields:read', tabId, fields: [...asked], blank: true });
                  return Array.isArray(values) ? values : null;
                }}
                onKeep={async (paused) => {
                  const record = pageRecord ?? (await saveReport());
                  if (!record) return false;
                  await updateApplication(record.id, { status: 'filling', paused });
                  return true;
                }}
                classes={{ box: 'raf-overview', note: 'raf-help', row: 'raf-job-actions', button: 'raf-btn raf-btn-small' }}
                onSay={(text) => setToast({ id: Date.now(), text })}
              />
            ) : null}
            {tabId !== null && jobPage ? (
              <KeepSentCard key={`copy:${report?.finishedAt ?? 0}`} tabId={tabId} url={jobPage.url} fields={fields} records={applications} onToast={(text) => setToast({ id: Date.now(), text })} />
            ) : null}
            {rows.length === 0 ? (
              <EmptyState compact icon="search" text={t('panel.filter.none')} />
            ) : (
              <ReportList
                fields={rows}
                resume={activeResume}
                settings={profile?.settings}
                onFocus={focus}
                onApply={apply}
                onFillOne={fillOne}
                library={answerLibrary}
                onSaveCustomAnswer={saveCustomAnswer}
                onRecordRecipe={report?.url ? recordFieldRecipe : undefined}
                onApplied={onApplied}
              />
            )}
          </>
        )}
      </main>

      <div className="raf-toast-stack" role="status">
        {toast ? <Toast key={toast.id} text={toast.text} onDismiss={dismissToast} /> : null}
      </div>
    </div>
  );
}
