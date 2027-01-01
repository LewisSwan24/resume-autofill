// Report list: one ListItem per field, built on a native <details> (Accordion). The summary line is the ListItem
// (status tile, name, the value, a right-hand badge, chevron); the expanded area holds the status badge, the
// confidence bar, a human-readable source, candidate buttons, the manual edit and "Locate".
// Right-hand badge: confidence for filled rows, the outlined status badge (icon + word) for every other outcome.
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  computeLocalFieldSuggestion,
  generateReviewDraft,
  generateStarInterviewPrep,
  retrieveHybridMatches,
  type AiDraftOutcome,
  type HybridMatch,
  type StarPrepResult,
} from '../../src/ai';
import type { FieldReport } from '../../src/engine/types';
import { GroundedDraft } from './GroundedDraft';
import { useT } from '../../src/i18n';
import type { Resume, Settings } from '../../src/schema';
import { asksForSecret } from '../../src/library/askKey';
import { Icon } from '../../src/ui/Icon';
import { targetOfField } from '../../src/editor/fieldTarget';
import { openProfileAt } from '../../src/ui/pages';
import { OUTCOME_STATUS } from '../../src/ui/status';
import { confidencePercent, displayValue, fieldKey, formatConfidence, hasCandidateChoices, hasConfidence } from './model';
import { ConfidenceBadge, IconButton, StatusBadge, StatusIcon } from './parts';
import { DraftBox } from './DraftBox';
import { SavedAnswers, type AnswerLibrary } from './SavedAnswers';
import { describeSource } from './sourceLabel';
import type { ApplyInput, ApplyResult } from './useFieldActions';

export interface ReportListProps {
  fields: readonly FieldReport[];
  resume?: Resume | null;
  settings?: Settings;
  onFocus: (field: FieldReport) => void;
  onApply: (field: FieldReport, input: ApplyInput) => Promise<ApplyResult>;
  /** Fill the box with the resume's answer for a key ("fill this one", "use as"). */
  onFillOne?: (field: FieldReport, fieldKey: string) => Promise<ApplyResult>;
  onSaveCustomAnswer?: (question: string, answer: string) => Promise<void>;
  /** Answers written before, offered on rows that ask something similar. */
  library?: AnswerLibrary;
  onRecordRecipe?: (field: FieldReport, answerText: string) => Promise<void>;
  /** Called after a field was applied successfully (the app shows a Toast). */
  onApplied?: () => void;
}

/** 2026-12-09, not 2026-12: the resume had the day a box still lacks. */
const hasDay = (value: string | undefined): boolean => /^\d{4}-\d{2}-\d{2}/.test(value ?? '');

function FieldItem({
  field,
  resume,
  settings,
  onFocus,
  onApply,
  onFillOne,
  library,
  onSaveCustomAnswer,
  onRecordRecipe,
  onApplied,
}: { field: FieldReport } & Omit<ReportListProps, 'fields'>) {
  const t = useT();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(field.value ?? field.observed ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiDraft, setAiDraft] = useState<AiDraftOutcome | null>(null);
  const [aiEmpty, setAiEmpty] = useState(false);
  const [hybridHit, setHybridHit] = useState<HybridMatch | null>(null);
  const [starBusy, setStarBusy] = useState(false);
  const [starPrep, setStarPrep] = useState<StarPrepResult | null>(null);
  const [saveCustom, setSaveCustom] = useState(false);

  // Follow the field when the page reports a new value (e.g. after a refresh), checked while rendering rather than in
  // an effect: an effect also runs once after the row first appears, and an edit typed before it ran was overwritten.
  const [shown, setShown] = useState({ value: field.value, observed: field.observed });
  if (field.value !== shown.value || field.observed !== shown.observed) {
    setShown({ value: field.value, observed: field.observed });
    setDraft(field.value ?? field.observed ?? '');
  }

  const isDraft = field.note === 'draft';
  const supportsAiDraft =
    !isDraft &&
    Boolean(resume) &&
    Boolean(field.label.trim()) &&
    !asksForSecret(field.label) &&
    (field.outcome === 'unmatched' || field.outcome === 'needs_review' || field.outcome === 'no_data');

  const localSuggestion = useMemo(() => {
    if (!supportsAiDraft || !resume) return null;
    return computeLocalFieldSuggestion(field.label, resume).matches[0] ?? null;
  }, [supportsAiDraft, resume, field.label]);

  useEffect(() => {
    setHybridHit(null);
    if (!supportsAiDraft || !resume) return;
    let active = true;
    void retrieveHybridMatches(field.label, resume, {
      limit: 1,
      useOllamaEmbeddings: false,
    }).then((hits) => {
      if (active && hits[0]) setHybridHit(hits[0]);
    });
    return () => {
      active = false;
    };
  }, [supportsAiDraft, resume, field.label]);

  const label = field.label || field.fieldKey || field.fieldId;
  // A name a search box picked under another wording shows as the page has it.
  const picked = field.note === 'picked_other_name' && field.observed ? field.observed : null;
  const value = picked ?? displayValue(field);
  // The meta line is the entry (two fields of one name) and the value; the source is explained in the expanded area.
  const meta = [field.entry !== undefined ? t('common.entry.number', { n: field.entry + 1 }) : '', value || t('panel.noValue')]
    .filter(Boolean)
    .join(' · ');
  const sourceLabel = field.source ? (describeSource(field.source, t) ?? field.source) : null;
  // Plain-words source ("Basics › Family name + Given name"); the raw resume path is only the tooltip.
  const sourceNode =
    field.source && sourceLabel ? (
      <p className="raf-help raf-source" title={field.source}>
        {t('panel.source', { source: sourceLabel })}
      </p>
    ) : null;
  const choices = hasCandidateChoices(field) ? (field.candidates ?? []).filter((c) => c.label.trim() !== '') : [];
  // A candidate with a key is a field the box may be, filled by that key; one without is an option of the box's list.
  const keyChoices = onFillOne ? choices.filter((c) => c.fieldKey) : [];
  const candidates = choices.filter((c) => !c.fieldKey);
  // Confidence only where it means something (filled / needs_review with a number): badge + bar.
  const percent = hasConfidence(field) ? confidencePercent(field.confidence) : null;
  // A card the page already held keeps its outcome for the counts, and says what happened in its own word.
  const held = field.note === 'entry_held';
  const word = held ? ('status.entry_held' as const) : picked ? ('panel.picked.word' as const) : field.note === 'told_empty' ? ('taught.word' as const) : undefined;
  const statusWord = t(word ?? OUTCOME_STATUS[field.outcome].labelKey);

  // A box left alone that the resume answers (one that held its own answer, a sensitive one, one that failed).
  const canFillThis =
    Boolean(onFillOne && field.fieldKey) &&
    !isDraft &&
    !held &&
    keyChoices.length === 0 &&
    (field.outcome === 'needs_review' || field.outcome === 'action_failed') &&
    field.note !== 'same_file_held';

  const run = (input: ApplyInput) => perform(() => onApply(field, input), input);
  const fillBy = (key: string) => perform(() => onFillOne!(field, key));

  const perform = async (action: () => Promise<ApplyResult>, input?: ApplyInput): Promise<boolean> => {
    setBusy(true);
    setError(null);
    const result = await action();
    setBusy(false);
    if (result.ok) {
      if (saveCustom && onSaveCustomAnswer && input && 'text' in input && input.text.trim() && field.label.trim()) {
        await onSaveCustomAnswer(field.label.trim(), input.text.trim());
      }
      onApplied?.();
      return true;
    }
    const reason = result.outcome ? t(OUTCOME_STATUS[result.outcome].labelKey) : (result.message ?? t('panel.noResponse'));
    setError(t('panel.applyFailed', { message: reason }));
    return false;
  };

  return (
    <li>
      <details className="raf-item" data-outcome={field.outcome}>
        {/* Opening or closing a row also points at the field on the page. */}
        <summary className="raf-item-head" onClick={() => onFocus(field)}>
          <span className="raf-tile" title={statusWord}>
            <StatusIcon outcome={field.outcome} labelled word={word} />
          </span>
          <span className="raf-item-text">
            <span className="raf-item-name" title={label}>
              {label}
            </span>
            <span className={value ? 'raf-item-meta' : 'raf-item-meta raf-item-meta-empty'} title={meta}>
              {meta}
            </span>
          </span>
          <span className="raf-item-end">
            {field.outcome === 'filled' ? (
              percent !== null ? <ConfidenceBadge confidence={field.confidence} /> : null
            ) : (
              <StatusBadge outcome={field.outcome} word={word} />
            )}
            <span className="raf-chevron">
              <Icon name="chevron-down" />
            </span>
          </span>
        </summary>

        <div className="raf-item-body">
          <div className="raf-body-top">
            {/* Filled rows show confidence in the head, so the status word lives here; other rows already carry it in the head. */}
            {field.outcome === 'filled' ? <StatusBadge outcome={field.outcome} /> : sourceNode}
            <IconButton icon="search" label={t('panel.locate')} onClick={() => onFocus(field)} />
          </div>

          {field.note === 'same_file_held' ? <p className="raf-help raf-field-note">{t('panel.note.sameFileHeld')}</p> : null}
          {field.limit ? <p className="raf-help raf-field-note">{t(field.limit.unit === 'words' ? 'panel.note.textCut.words' : 'panel.note.textCut', field.limit)}</p> : null}
          {field.note === 'photo_fitted' ? <p className="raf-help raf-field-note">{t('panel.note.photoFitted')}</p> : null}
          {field.note === 'file_over_limit' ? <p className="raf-help raf-field-note">{t('panel.note.fileOverLimit')}</p> : null}
          {field.note === 'answer_held' ? <p className="raf-help raf-field-note">{t('panel.note.answerHeld')}</p> : null}
          {field.note === 'sensitive_held' ? <p className="raf-help raf-field-note">{t('panel.note.sensitiveHeld')}</p> : null}
          {field.note === 'sensitive_filled' ? <p className="raf-help raf-field-note">{t('panel.note.sensitiveFilled')}</p> : null}
          {field.note === 'day_missing' ? (
            <p className="raf-help raf-field-note">
              {t(hasDay(field.value) ? 'panel.note.dayNotTaken' : 'panel.note.dayMissing', { value: field.value ?? '' })}
              {field.fieldKey === 'education.endDate' && !hasDay(field.value) ? ` ${t('panel.note.dayMissingAdd')}` : null}
            </p>
          ) : null}
          {held ? <p className="raf-help raf-field-note">{t('panel.note.entryHeld')}</p> : null}
          {field.note === 'as_taught' ? <p className="raf-help raf-field-note">{t('taught.note.done')}</p> : null}
          {field.note === 'told_empty' ? <p className="raf-help raf-field-note">{t('taught.note.empty')}</p> : null}

          {canFillThis ? (
            <button type="button" className="raf-btn raf-btn-small" disabled={busy} onClick={() => void fillBy(field.fieldKey!)}>
              <Icon name="check-circle" size={14} />
              <span className="raf-btn-text">{t('panel.fillThis')}</span>
            </button>
          ) : null}

          {keyChoices.length > 0 ? (
            <div className="raf-field" role="group" aria-label={t('panel.keyCandidates')}>
              <span className="raf-field-label">{t('panel.keyCandidates')}</span>
              <div className="raf-chips">
                {keyChoices.map((c) => (
                  <button
                    key={c.fieldKey}
                    type="button"
                    className="raf-btn raf-btn-small"
                    disabled={busy}
                    title={c.label}
                    onClick={() => void fillBy(c.fieldKey!)}
                  >
                    <span className="raf-btn-text">{t('panel.useKey', { field: c.label })}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {picked ? (
            <div className="raf-picked">
              <dl className="raf-picked-pairs">
                <dt>{t('panel.picked.resume')}</dt>
                <dd>{field.value}</dd>
                <dt>{t('panel.picked.page')}</dt>
                <dd>{picked}</dd>
              </dl>
              <p className="raf-help raf-picked-help">{t('panel.picked.help')}</p>
            </div>
          ) : null}

          {field.outcome === 'no_data' && !held ? (
            <button
              type="button"
              className="raf-btn raf-btn-small raf-add-missing"
              onClick={() => openProfileAt(field.fieldKey ? targetOfField(field.fieldKey, field.source) : null)}
            >
              <Icon name="person-vcard" />
              <span className="raf-btn-text">{t('panel.addMissing')}</span>
            </button>
          ) : null}

          {percent !== null ? (
            <div className="raf-confidence">
              <span className="raf-help">{t('panel.confidence')}</span>
              <div
                className="raf-progress"
                role="progressbar"
                aria-label={t('panel.confidence')}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
              >
                <span className="raf-progress-bar" style={{ width: `${percent}%` }} />
              </div>
              <span className="raf-progress-value">{formatConfidence(field.confidence)}</span>
            </div>
          ) : null}

          {field.outcome === 'filled' ? sourceNode : null}

          {candidates.length > 0 ? (
            <div className="raf-field" role="group" aria-label={t('panel.candidates')}>
              <span className="raf-field-label">{t('panel.candidates')}</span>
              <div className="raf-chips">
                {candidates.map((c, i) => (
                  <button
                    key={`${i}:${c.label}`}
                    type="button"
                    className="raf-btn raf-btn-small"
                    disabled={busy}
                    title={c.label}
                    onClick={() => void run({ optionLabel: c.label })}
                  >
                    <span className="raf-btn-text">{t('panel.useOption', { option: c.label })}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {library && (isDraft || supportsAiDraft) ? (
            <SavedAnswers
              question={field.label}
              library={library}
              busy={busy}
              onEdit={isDraft ? undefined : setDraft}
              onFill={(text) => run({ text })}
            />
          ) : null}

          {supportsAiDraft ? (
            <div className="raf-ai-box">
              {hybridHit || localSuggestion ? (
                <div className="raf-ai-preview">
                  <span className="raf-help">
                    {hybridHit
                      ? t('panel.ai.hybridHint', { source: hybridHit.sourceLabel })
                      : t('panel.ai.suggestion', { source: localSuggestion!.sourceLabel })}
                  </span>
                  <p className="raf-ai-text">{hybridHit?.text ?? localSuggestion!.text}</p>
                  <button
                    type="button"
                    className="raf-btn raf-btn-small"
                    onClick={() => setDraft(hybridHit?.text ?? localSuggestion!.text)}
                  >
                    {t('panel.ai.useDraft')}
                  </button>
                </div>
              ) : null}

              <div className="raf-ai-actions">
                <button
                  type="button"
                  className="raf-btn raf-btn-small"
                  disabled={aiBusy}
                  onClick={async () => {
                    if (!resume) return;
                    setAiBusy(true);
                    setAiEmpty(false);
                    try {
                      const outcome = await generateReviewDraft({
                        questionLabel: field.label,
                        sectionHint: field.section,
                        resume,
                        settings,
                      });
                      setAiDraft(outcome);
                      setAiEmpty(outcome === null);
                    } finally {
                      setAiBusy(false);
                    }
                  }}
                >
                  <Icon name="info-circle" size={14} />
                  <span>{aiBusy ? t('panel.ai.generating') : t('panel.ai.generate')}</span>
                </button>
                {resume && (resume.work.length > 0 || resume.projects.length > 0) ? (
                  <button
                    type="button"
                    className="raf-btn raf-btn-small"
                    disabled={starBusy}
                    onClick={async () => {
                      setStarBusy(true);
                      try {
                        // The role comes from the resume, never from the page label: a form question is not a role.
                        const res = await generateStarInterviewPrep({
                          resume,
                          targetRole: resume.variantMeta?.targetRole || resume.jobIntention.positions[0] || '',
                          settings,
                        });
                        setStarPrep(res);
                      } finally {
                        setStarBusy(false);
                      }
                    }}
                  >
                    <span>{t('panel.star.button')}</span>
                  </button>
                ) : null}
              </div>

              {starPrep ? (
                <div className="raf-star-box">
                  <span className="raf-help">{t('panel.star.title', { title: starPrep.entryTitle })}</span>
                  <span className="raf-help">
                    {starPrep.source === 'bm25'
                      ? t('panel.star.source.template')
                      : t('panel.star.source.ai', { source: t(`panel.ai.source.${starPrep.source}`) })}
                  </span>
                  {starPrep.fallbackUsed && starPrep.factCheck.ok ? (
                    <span className="raf-help">
                      {starPrep.source === 'bm25'
                        ? t('panel.star.fallbackNotice')
                        : t(`panel.ai.fallbackNotice.${starPrep.source}`)}
                    </span>
                  ) : null}
                  {!starPrep.factCheck.ok ? (
                    <span className="raf-help">
                      {t('panel.star.factWarn', { metrics: starPrep.factCheck.inventedMetrics.join(', ') })}
                    </span>
                  ) : null}
                  <pre className="raf-star-pre">{starPrep.formattedText}</pre>
                  <button
                    type="button"
                    className="raf-btn raf-btn-small"
                    onClick={() => setDraft(starPrep.formattedText)}
                  >
                    {t('panel.ai.useDraft')}
                  </button>
                </div>
              ) : null}

              {aiDraft ? (
                <div className="raf-ai-preview">
                  <span className="raf-help">
                    {t('panel.ai.suggestion', {
                      source: t(`panel.ai.source.${aiDraft.source}`),
                    })}
                  </span>
                  {aiDraft.fallbackUsed ? (
                    <span className="raf-help">{t(`panel.ai.fallbackNotice.${aiDraft.source}`)}</span>
                  ) : null}
                  {aiDraft.injectionDetected ? (
                    <span className="raf-help raf-help-error" role="alert">
                      {t('panel.ai.injectionWarn')}
                    </span>
                  ) : null}
                  <GroundedDraft outcome={aiDraft} onUse={setDraft} />
                  <button
                    type="button"
                    className="raf-btn raf-btn-small"
                    onClick={() => setDraft(aiDraft.text)}
                  >
                    {t('panel.ai.useDraft')}
                  </button>
                </div>
              ) : aiEmpty ? (
                <p className="raf-help">{t('panel.ai.noDraft')}</p>
              ) : null}
            </div>
          ) : null}

          {isDraft ? (
            <>
              <DraftBox field={field} label={label} resume={resume} settings={settings} busy={busy} run={async (input) => void (await run(input))} />
              {error ? (
                <span className="raf-help raf-help-error" role="alert">
                  <Icon name="exclamation-triangle" size={14} />
                  {error}
                </span>
              ) : null}
            </>
          ) : (
          <form
            className="raf-field"
            onSubmit={(event) => {
              event.preventDefault();
              const submitted = inputRef.current?.value ?? draft;
              if (!busy) void run({ text: submitted });
            }}
          >
            <label className="raf-field-label" htmlFor={inputId}>
              {t('panel.editLabel')}
            </label>
            <div className="raf-edit">
              <input
                ref={inputRef}
                id={inputId}
                type="text"
                className="raf-input"
                aria-label={t('panel.editInput', { label })}
                autoComplete="off"
                spellCheck={false}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
              />
              <button type="submit" className="raf-btn" disabled={busy}>
                {t('panel.save')}
              </button>
              {onRecordRecipe && field.frameId !== undefined ? (
                <button
                  type="button"
                  className="raf-btn raf-btn-small"
                  disabled={busy}
                  onClick={() => void onRecordRecipe(field, draft)}
                >
                  {t('panel.recipe.record')}
                </button>
              ) : null}
            </div>
            {supportsAiDraft && onSaveCustomAnswer ? (
              <label className="raf-save-custom">
                <input type="checkbox" checked={saveCustom} onChange={(e) => setSaveCustom(e.target.checked)} />
                <span className="raf-help">{t('panel.ai.saveCustom')}</span>
              </label>
            ) : null}
            <span className="raf-help">{t('panel.editHelp')}</span>
            {error ? (
              <span className="raf-help raf-help-error" role="alert">
                <Icon name="exclamation-triangle" size={14} />
                {error}
              </span>
            ) : null}
          </form>
          )}
        </div>
      </details>
    </li>
  );
}

export function ReportList({ fields, resume, settings, onFocus, onApply, onFillOne, library, onSaveCustomAnswer, onRecordRecipe, onApplied }: ReportListProps) {
  return (
    <ul className="raf-list" role="list">
      {fields.map((field) => (
        <FieldItem
          key={fieldKey(field)}
          field={field}
          resume={resume}
          settings={settings}
          onFocus={onFocus}
          onApply={onApply}
          {...(onFillOne ? { onFillOne } : {})}
          library={library}
          onSaveCustomAnswer={onSaveCustomAnswer}
          onRecordRecipe={onRecordRecipe}
          onApplied={onApplied}
        />
      ))}
    </ul>
  );
}
