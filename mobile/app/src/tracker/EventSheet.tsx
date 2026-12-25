// One test, interview or other date of an application: what, when, where, what was asked, and how it went.
import { useId, useState } from 'react';
import { AskedList } from './InterviewSection';
import { EVENT_KINDS, EVENT_RESULTS, type ApplicationEvent, type EventResult } from '../../../../src/tracker/schema';
import { clashesWith } from '../../../../src/tracker/events';
import { useLanguage } from '../../../../src/i18n';
import { thereOf } from '../../../../src/tracker/zones';
import { ZonePick } from '../../../../src/ui/ZonePick';
import { Notice } from '../dialogs';
import { Icon } from '../Icon';
import { useMT } from '../i18n';
import type { ApplicationRecord } from '../store/appStateStore';
import { Sheet } from '../ui';
import { displayName } from './model/records';
import './tracker.css';

const LENGTHS = [15, 30, 45, 60, 90, 120, 180] as const;
const YMD = /^\d{4}-\d{2}-\d{2}$/;

export interface EventSheetProps {
  /** Null: closed. A new event has an id no record knows. */
  event: ApplicationEvent | null;
  isNew: boolean;
  records: readonly ApplicationRecord[];
  onClose: () => void;
  onSave: (event: ApplicationEvent) => void;
  onDelete: (id: string) => void;
}

export function EventSheet(props: EventSheetProps) {
  const t = useMT();
  return (
    <Sheet open={props.event !== null} title={t(props.isNew ? 'tracker.event.add' : 'tracker.event.edit')} onClose={props.onClose}>
      {props.event ? <EventBody key={props.event.id} {...props} event={props.event} /> : null}
    </Sheet>
  );
}

function EventBody({ event, isNew, records, onSave, onDelete }: EventSheetProps & { event: ApplicationEvent }) {
  const t = useMT();
  const ids = useId();
  const language = useLanguage();
  const [draft, setDraft] = useState(event);
  const [invalid, setInvalid] = useState(false);
  const set = (change: Partial<ApplicationEvent>) => setDraft((d) => ({ ...d, ...change }));
  const clashes = draft.date && draft.time ? clashesWith(records, draft) : [];

  const save = () => {
    if (!YMD.test(draft.date)) {
      setInvalid(true);
      document.getElementById(`${ids}-date`)?.focus();
      return;
    }
    const { time, minutes, result, asked, there, ...rest } = draft;
    const questions = (asked ?? []).map((a) => ({ question: a.question.trim(), note: a.note.trim() })).filter((a) => a.question);
    onSave({
      ...rest,
      title: draft.title.trim(),
      place: draft.place.trim(),
      notes: draft.notes.trim(),
      done: result !== undefined,
      ...(time ? { time, minutes: minutes ?? 60 } : {}),
      ...(time && there ? { there } : {}),
      ...(result ? { result } : {}),
      ...(questions.length > 0 ? { asked: questions } : {}),
    });
  };

  return (
    <form
      className="m-sheet-stack"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div className="rt-quick" role="group" aria-label={t('tracker.event.kind')}>
        {EVENT_KINDS.map((kind) => (
          <button key={kind} type="button" className="rt-chip" aria-pressed={draft.kind === kind} onClick={() => set({ kind })}>
            {t(`tracker.kind.${kind}`)}
          </button>
        ))}
      </div>
      <div className="m-field">
        <label className="m-label" htmlFor={`${ids}-title`}>
          {t('tracker.event.title')}
        </label>
        <input id={`${ids}-title`} className="m-input" maxLength={80} placeholder={t('tracker.event.titleHint')} value={draft.title} onChange={(e) => set({ title: e.target.value })} />
      </div>
      <div className="m-field">
        <label className="m-label" htmlFor={`${ids}-date`}>
          {t('tracker.event.date')}
        </label>
        <input
          id={`${ids}-date`}
          className="m-input"
          type="date"
          required
          value={draft.date}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? `${ids}-date-help` : undefined}
          onChange={(e) => {
            set({ date: e.target.value, there: undefined });
            setInvalid(false);
          }}
        />
        {invalid ? (
          <p id={`${ids}-date-help`} className="m-help m-help--error" role="alert">
            <Icon name="exclamation-circle" />
            <span>{t('tracker.event.needsDate')}</span>
          </p>
        ) : null}
      </div>
      <div className="m-field">
        <label className="m-label" htmlFor={`${ids}-time`}>
          {t('tracker.event.time')}
        </label>
        <input id={`${ids}-time`} className="m-input" type="time" value={draft.time ?? ''} onChange={(e) => set({ time: e.target.value || undefined, there: undefined })} />
      </div>
      {draft.time ? (
        <div className="m-field">
          <label className="m-label" htmlFor={`${ids}-length`}>
            {t('tracker.event.length')}
          </label>
          <select id={`${ids}-length`} className="m-input" value={String(draft.minutes ?? 60)} onChange={(e) => set({ minutes: Number(e.target.value) })}>
            {[...new Set([...LENGTHS, draft.minutes ?? 60])].sort((a, b) => a - b).map((n) => (
              <option key={n} value={n}>
                {t('tracker.event.minutes', { n })}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      {draft.there ? (
        <p className="m-help">{t('zone.there', { time: thereOf(draft, language) ?? '' })}</p>
      ) : draft.time ? (
        <ZonePick date={draft.date} time={draft.time} classes={{ box: 'm-field', label: 'm-label', select: 'm-input', button: 'm-button m-button--small', note: 'm-help' }} onUse={set} />
      ) : null}
      {clashes.length > 0 ? (
        <Notice tone="warning">{t('tracker.event.clash', { list: clashes.map((c) => `${displayName(c.record)} ${c.event.time}`).join(', ') })}</Notice>
      ) : null}
      <div className="m-field">
        <label className="m-label" htmlFor={`${ids}-place`}>
          {t('tracker.event.place')}
        </label>
        <input id={`${ids}-place`} className="m-input" maxLength={500} placeholder={t('tracker.event.placeHint')} value={draft.place} onChange={(e) => set({ place: e.target.value })} />
      </div>
      <div className="m-field">
        <label className="m-label" htmlFor={`${ids}-notes`}>
          {t('tracker.event.notes')}
        </label>
        <textarea
          id={`${ids}-notes`}
          className="m-input m-textarea"
          maxLength={4000}
          aria-describedby={`${ids}-notes-help`}
          value={draft.notes}
          onChange={(e) => set({ notes: e.target.value })}
        />
        <p id={`${ids}-notes-help`} className="m-help">
          {t('tracker.event.notesHelp')}
        </p>
      </div>
      {draft.kind === 'interview' || draft.kind === 'test' ? (
        <details className="rt-section" open={(event.asked?.length ?? 0) > 0}>
          <summary className="rt-section__title">{t('interview.askedTitle')}</summary>
          <AskedList value={draft.asked ?? []} onChange={(asked) => set({ asked })} />
        </details>
      ) : null}
      <div className="m-field">
        <label className="m-label" htmlFor={`${ids}-result`}>
          {t('tracker.event.result')}
        </label>
        <select id={`${ids}-result`} className="m-input" value={draft.result ?? ''} onChange={(e) => set({ result: (e.target.value || undefined) as EventResult | undefined })}>
          <option value="">{t('tracker.result.none')}</option>
          {EVENT_RESULTS.map((r) => (
            <option key={r} value={r}>
              {t(`tracker.result.${r}`)}
            </option>
          ))}
        </select>
      </div>
      <button type="submit" className="m-button m-button--primary m-button--wide">
        {t('tracker.event.save')}
      </button>
      {isNew ? null : (
        <button type="button" className="m-button m-button--wide" onClick={() => onDelete(event.id)}>
          {t('tracker.event.delete')}
        </button>
      )}
    </form>
  );
}
