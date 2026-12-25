// An application's tests, interviews and other dates: the list, and one form that adds or changes an entry.
import { useState } from 'react';
import { useLanguage, useT } from '../../../src/i18n';
import {
  EVENTS_MAX,
  EVENT_KINDS,
  EVENT_RESULTS,
  clashesWith,
  sortedEvents,
  thereOf,
  withEvent,
  withoutEvent,
  type ApplicationEvent,
  type ApplicationRecord,
  type EventKind,
  type EventResult,
} from '../../../src/tracker';
import { ZonePick } from '../../../src/ui/ZonePick';
import { Badge, Button, Field, IconButton, Input, Notice, SelectInput, Textarea } from '../ui/controls';
import { AskedEditor } from './InterviewSection';
import { AGENDA_KEY, RESULT_KEY, formatDay, isLink, nameOf } from './labels';

const LENGTHS = [15, 30, 45, 60, 90, 120, 180] as const;

interface Props {
  record: ApplicationRecord;
  all: readonly ApplicationRecord[];
  /** `added` names the kind of a new event, so that the status can follow it. */
  onChange: (events: ApplicationEvent[], added?: EventKind) => void;
}

const blank = (): ApplicationEvent => ({ id: crypto.randomUUID(), kind: 'interview', date: '', title: '', place: '', notes: '', done: false, minutes: 60 });

export function EventsEditor({ record, all, onChange }: Props) {
  const t = useT();
  const language = useLanguage();
  const [draft, setDraft] = useState<ApplicationEvent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const events = sortedEvents(record);
  const isNew = draft !== null && !events.some((e) => e.id === draft.id);
  const clashes = draft && draft.date && draft.time ? clashesWith(all, draft) : [];
  const set = (change: Partial<ApplicationEvent>) => setDraft((d) => (d ? { ...d, ...change } : d));

  const save = () => {
    if (!draft) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date)) {
      setError(t('tracker.event.needsDate'));
      return;
    }
    const { time, minutes, result, asked, there, ...rest } = draft;
    const questions = (asked ?? []).map((a) => ({ question: a.question.trim(), note: a.note.trim() })).filter((a) => a.question);
    const clean: ApplicationEvent = {
      ...rest,
      title: draft.title.trim().slice(0, 80),
      place: draft.place.trim().slice(0, 500),
      notes: draft.notes.trim().slice(0, 4000),
      ...(time ? { time, minutes: minutes ?? 60 } : {}),
      ...(time && there ? { there } : {}),
      ...(result ? { result, done: true } : {}),
      ...(questions.length > 0 ? { asked: questions } : {}),
    };
    onChange(withEvent(record.events, clean), isNew ? clean.kind : undefined);
    setDraft(null);
    setError(null);
  };

  return (
    <div className="raf-events">
      {events.length > 0 ? (
        <ul className="raf-events__list">
          {events.map((e) => (
            <li key={e.id} className={`raf-events__row${e.done ? ' is-done' : ''}`}>
              <div className="raf-events__text">
                <strong>
                  {formatDay(e.date, language)}
                  {e.time ? ` ${e.time}` : ''} · {e.title || t(AGENDA_KEY[e.kind])}
                </strong>
                {thereOf(e, language) ? <span className="raf-caption">{t('zone.there', { time: thereOf(e, language)! })}</span> : null}
                {e.place ? (
                  isLink(e.place) ? (
                    <a className="raf-caption" href={e.place.trim()} target="_blank" rel="noreferrer">
                      {e.place}
                    </a>
                  ) : (
                    <span className="raf-caption">{e.place}</span>
                  )
                ) : null}
                {e.notes ? <span className="raf-events__notes">{e.notes}</span> : null}
                {e.asked?.length ? <span className="raf-caption">{t('interview.askedCount', { n: e.asked.length })}</span> : null}
              </div>
              <Badge>{t(e.result ? RESULT_KEY[e.result] : AGENDA_KEY[e.kind])}</Badge>
              <IconButton icon="pencil" label={t('tracker.event.edit')} onClick={() => setDraft(e)} />
              <IconButton icon="trash" danger label={t('tracker.event.delete')} onClick={() => onChange(withoutEvent(record.events, e.id))} />
            </li>
          ))}
        </ul>
      ) : null}
      {draft ? (
        <form
          className="raf-events__form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <div className="raf-pair raf-pair--3">
            <Field label={t('tracker.event.kind')}>
              {(ctrl) => (
                <SelectInput {...ctrl} value={draft.kind} onChange={(e) => set({ kind: e.target.value as EventKind })}>
                  {EVENT_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {t(AGENDA_KEY[k])}
                    </option>
                  ))}
                </SelectInput>
              )}
            </Field>
            <Field label={t('tracker.event.date')} error={error}>
              {(ctrl) => (
                <Input
                  {...ctrl}
                  type="date"
                  value={draft.date}
                  onChange={(e) => {
                    set({ date: e.target.value, there: undefined });
                    setError(null);
                  }}
                />
              )}
            </Field>
            <Field label={t('tracker.event.time')}>
              {(ctrl) => <Input {...ctrl} type="time" value={draft.time ?? ''} onChange={(e) => set({ time: e.target.value || undefined, there: undefined })} />}
            </Field>
            <Field label={t('tracker.event.length')}>
              {(ctrl) => (
                <SelectInput {...ctrl} disabled={!draft.time} value={String(draft.minutes ?? 60)} onChange={(e) => set({ minutes: Number(e.target.value) })}>
                  {[...new Set([...LENGTHS, draft.minutes ?? 60])].sort((a, b) => a - b).map((n) => (
                    <option key={n} value={n}>
                      {t('tracker.event.minutes', { n })}
                    </option>
                  ))}
                </SelectInput>
              )}
            </Field>
          </div>
          {draft.there ? (
            <p className="raf-caption">{t('zone.there', { time: thereOf(draft, language) ?? '' })}</p>
          ) : (
            <details className="raf-tracker-job">
              <summary>{t('zone.label')}</summary>
              <ZonePick date={draft.date} time={draft.time} classes={{ box: 'raf-form-stack', select: 'raf-input', button: 'raf-btn', note: 'raf-caption', label: 'raf-caption' }} onUse={set} />
            </details>
          )}
          <div className="raf-pair">
            <Field label={t('tracker.event.title')}>
              {(ctrl) => <Input {...ctrl} maxLength={80} placeholder={t('tracker.event.titleHint')} value={draft.title} onChange={(e) => set({ title: e.target.value })} />}
            </Field>
            <Field label={t('tracker.event.place')}>
              {(ctrl) => <Input {...ctrl} maxLength={500} placeholder={t('tracker.event.placeHint')} value={draft.place} onChange={(e) => set({ place: e.target.value })} />}
            </Field>
          </div>
          <Field label={t('tracker.event.notes')} help={t('tracker.event.notesHelp')}>
            {(ctrl) => <Textarea {...ctrl} rows={3} maxLength={4000} value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />}
          </Field>
          {draft.kind === 'interview' || draft.kind === 'test' ? (
            <details className="raf-tracker-job" open={(draft.asked?.length ?? 0) > 0}>
              <summary>{t('interview.askedTitle')}</summary>
              <AskedEditor value={draft.asked ?? []} onChange={(asked) => set({ asked })} />
            </details>
          ) : null}
          <Field label={t('tracker.event.result')}>
            {(ctrl) => (
              <SelectInput
                {...ctrl}
                value={draft.result ?? ''}
                onChange={(e) => set(e.target.value ? { result: e.target.value as EventResult } : { result: undefined, done: false })}
              >
                <option value="">{t('tracker.result.none')}</option>
                {EVENT_RESULTS.map((r) => (
                  <option key={r} value={r}>
                    {t(RESULT_KEY[r])}
                  </option>
                ))}
              </SelectInput>
            )}
          </Field>
          {clashes.length > 0 ? (
            <Notice>
              {t('tracker.event.clash', {
                list: clashes.map((c) => `${nameOf(c.record)} ${c.event.time}`).join(language === 'zh' ? '、' : ', '),
              })}
            </Notice>
          ) : null}
          <div className="raf-row">
            <Button type="submit" variant="primary">
              {t('tracker.event.save')}
            </Button>
            <Button
              onClick={() => {
                setDraft(null);
                setError(null);
              }}
            >
              {t('options.notNow')}
            </Button>
          </div>
        </form>
      ) : (
        <div>
          <Button icon="plus-lg" disabled={events.length >= EVENTS_MAX} onClick={() => setDraft(blank())}>
            {t('tracker.event.add')}
          </Button>
        </div>
      )}
    </div>
  );
}
