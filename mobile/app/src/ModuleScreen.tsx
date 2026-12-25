// One module of the current resume: a single card of fields, or a list of entry cards (one open at a time).
import { useEffect, useRef, useState } from 'react';
import {
  addEntry,
  setByPath,
  byUse,
  getByPath,
  insertEntry,
  moveEntry,
  removeEntry,
  type ArrayModuleName,
  type FieldMeta,
  type ModuleMeta,
} from '../../../src/editor';
import type { Resume } from '../../../src/schema';
import { MarksCalc } from '../../../src/ui/MarksCalc';
import { PayConvert } from '../../../src/ui/PayConvert';
import { WeekTimes } from '../../../src/ui/WeekTimes';
import { dayName, type Weekday } from '../../../src/editor/week';
import { WorkNotes } from '../../../src/ui/WorkNotes';
import { entryNames, takesNotes, withPoint, type WorkNote } from '../../../src/editor/workNotes';
import { wallClock } from '../../../src/tracker/events';
import { SkillYears } from '../../../src/ui/SkillYears';
import { FieldEditor, blankValue, findFieldTarget, isFilled, revealField, type ResumeEdit } from './fields';
import { Icon } from './Icon';
import { useMT } from './i18n';
import type { FocusTarget } from './navigation';
import { IconButton, Sheet, SheetAction, type ToastMessage } from './ui';

interface Props {
  meta: ModuleMeta;
  resume: Resume;
  issues: ReadonlyMap<string, string>;
  edit: ResumeEdit;
  showToast: (toast: Omit<ToastMessage, 'id'>) => void;
  /** A jump from Home: open the entry, put the cursor in the field, then call onFocusDone. */
  focus?: FocusTarget | null;
  onFocusDone?: () => void;
  /** profile.workNotes, and a change of them. */
  notes?: readonly WorkNote[] | undefined;
  onNotes?: ((notes: WorkNote[]) => void) | undefined;
}

/** First filled text field of an entry, shown on its folded card and in the module list. */
export function entrySummary(meta: ModuleMeta, entry: Record<string, unknown>): string {
  for (const field of meta.fields) {
    const v = entry[field.key];
    if (field.input === 'text' && typeof v === 'string' && v.trim()) return v.trim();
  }
  return '';
}

function Fields({ meta, base, resume, issues, edit }: Omit<Props, 'showToast' | 'focus' | 'onFocusDone' | 'notes' | 'onNotes'> & { base: string }) {
  const t = useMT();
  const { usual, seldom } = byUse(meta.fields);
  const [startOpen] = useState(() => seldom.some((f) => isFilled(getByPath(resume, base ? `${base}.${f.key}` : f.key), blankValue(meta, f))));
  const rows = (fields: readonly FieldMeta[]) => (
    <div className="m-fields">
      {fields.map((field) => (
        <FieldEditor key={field.key} meta={meta} field={field} base={base} resume={resume} issues={issues} edit={edit} />
      ))}
    </div>
  );
  if (seldom.length === 0) return rows(usual);
  return (
    <>
      {rows(usual)}
      <details open={startOpen || undefined}>
        <summary className="m-label">{t('options.rare', { n: seldom.length })}</summary>
        {rows(seldom)}
      </details>
    </>
  );
}

export function ModuleBody({ meta, resume, issues, edit, showToast, focus, onFocusDone, notes, onNotes }: Props) {
  const t = useMT();
  const module = meta.module as ArrayModuleName;
  const entries = meta.repeatable ? (resume[module] as unknown as Record<string, unknown>[]) : [];
  const [openIndex, setOpenIndex] = useState<number | null>(entries.length === 1 ? 0 : null);
  const [menuIndex, setMenuIndex] = useState<number | null>(null);
  const rootRef = useRef<HTMLElement | null>(null);
  const setRoot = (el: HTMLElement | null) => {
    rootRef.current = el;
  };
  const addRef = useRef<HTMLButtonElement>(null);
  const doneRef = useRef(onFocusDone);
  doneRef.current = onFocusDone;

  // A jump: open the entry first (the next render shows its fields), then find the field and put the cursor in it.
  const nonce = focus && focus.module === meta.module ? focus.nonce : null;
  useEffect(() => {
    if (nonce === null || !focus) return;
    let path: string;
    if (meta.repeatable) {
      const index = focus.entry;
      if (index === undefined || index < 0 || index >= entries.length) {
        if (addRef.current) revealField(addRef.current);
        doneRef.current?.();
        return;
      }
      if (openIndex !== index) {
        setOpenIndex(index);
        return;
      }
      path = `${module}.${index}.${focus.field}`;
    } else {
      path = meta.container === 'root' ? focus.field : `${meta.module}.${focus.field}`;
    }
    const target = findFieldTarget(rootRef.current, path);
    if (target) revealField(target);
    doneRef.current?.();
    // Runs again only for a new jump or once the entry has opened.
  }, [nonce, openIndex]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!meta.repeatable) {
    const base = meta.container === 'root' ? '' : meta.module;
    return (
      <section ref={setRoot} className="m-card m-card--padded">
        <Fields meta={meta} base={base} resume={resume} issues={issues} edit={edit} />
        {meta.module === 'jobIntention' ? (
        <WeekTimes
          week={resume.jobIntention.week}
          studentVisa={/student|学生|\b500\b/i.test(`${resume.workRights.visaType} ${resume.workRights.status}`)}
          classes={{ box: 'm-sheet-stack', field: 'm-field', label: 'm-label', input: 'm-input', button: 'm-button m-button--small', note: 'm-help', row: 'm-row-actions', list: 'm-sheet-stack' }}
          onChange={(week) => edit((r) => setByPath(r, 'jobIntention.week', week))}
          onAnswers={(a) =>
            edit((r) =>
              [
                ['availableDays', a.availableDays.map((d) => dayName(d as Weekday, r.locale === 'zh-CN' ? 'zh' : 'en'))],
                ['hoursPerWeek', a.hoursPerWeek],
                ['weekendWork', a.weekendWork],
              ].reduce((next, [key, v]) => setByPath(next, `questions.${key as string}`, v), r),
            )
          }
        />
        ) : null}
        {meta.module === 'jobIntention' ? (
          <PayConvert
            currency={resume.jobIntention.salaryCurrency ?? (resume.locale === 'zh-CN' ? 'CNY' : 'AUD')}
            china={(resume.jobIntention.salaryCurrency ?? (resume.locale === 'zh-CN' ? 'CNY' : 'AUD')) === 'CNY'}
            classes={{ box: 'm-sheet-stack', field: 'm-field', label: 'm-label', input: 'm-input', button: 'm-button m-button--small', note: 'm-help', row: 'm-row-actions', list: 'rt-sources' }}
            onUse={(amount, period) => {
              edit((r) => [['salaryMin', amount], ['salaryMax', null], ['salaryPeriod', period], ['salaryCurrency', r.jobIntention.salaryCurrency ?? (r.locale === 'zh-CN' ? 'CNY' : 'AUD')]].reduce((next, [key, v]) => setByPath(next, `jobIntention.${key}`, v), r));
              showToast({ text: t('pay.used') });
            }}
          />
        ) : null}
      </section>
    );
  }

  const name = t(meta.labelKey);
  const entryName = (index: number) => t('options.entry', { name, n: index + 1 });

  const add = () => {
    edit((r) => addEntry(r, module));
    setOpenIndex(entries.length);
  };
  const move = (index: number, delta: -1 | 1) => {
    edit((r) => moveEntry(r, module, index, delta));
    if (openIndex === index) setOpenIndex(index + delta);
    else if (openIndex === index + delta) setOpenIndex(index);
    setMenuIndex(null);
  };
  const remove = (index: number) => {
    const removed = entries[index] as never;
    edit((r) => removeEntry(r, module, index));
    if (openIndex === index) setOpenIndex(null);
    else if (openIndex !== null && openIndex > index) setOpenIndex(openIndex - 1);
    setMenuIndex(null);
    showToast({
      text: t('options.entryRemoved', { name: entryName(index) }),
      action: { label: t('options.undo'), onClick: () => edit((r) => insertEntry(r, module, index, removed)) },
    });
  };

  return (
    <div className="m-entries" ref={setRoot}>
      {entries.length === 0 ? <p className="m-empty">{t('options.noEntries', { name })}</p> : null}
      {entries.map((entry, index) => {
        const open = openIndex === index;
        const summary = entrySummary(meta, entry);
        return (
          // Entries have no stable id; the whole list re-renders on every edit, so index keys are fine.
          <section key={index} className="m-card m-entry" aria-label={entryName(index)}>
            <div className="m-entry__head">
              <button
                type="button"
                className="m-entry__toggle"
                aria-expanded={open}
                onClick={() => setOpenIndex(open ? null : index)}
              >
                <span className="m-entry__name">{entryName(index)}</span>
                {summary ? <span className="m-entry__summary">{summary}</span> : null}
                <Icon name={open ? 'chevron-up' : 'chevron-down'} />
              </button>
              <IconButton icon="three-dots" label={t('m.more', { name: entryName(index) })} onClick={() => setMenuIndex(index)} />
            </div>
            {open ? (
              <div className="m-entry__body">
                <Fields meta={meta} base={`${module}.${index}`} resume={resume} issues={issues} edit={edit} />
                {module === 'education' ? (
                  <MarksCalc
                    classes={{ box: 'm-sheet-stack', label: 'm-label', input: 'm-input m-textarea', button: 'm-button m-button--small', note: 'm-help', row: 'm-row-actions' }}
                    onUse={(change) => {
                      edit((r) => Object.entries(change).reduce((next, [key, v]) => setByPath(next, `${module}.${index}.${key}`, v), r));
                      showToast({ text: t('marks.used') });
                    }}
                  />
                ) : null}
              </div>
            ) : null}
          </section>
        );
      })}
      {module === 'skills' ? (
        <SkillYears
          resume={resume}
          classes={{ box: 'm-sheet-stack', button: 'm-button m-button--small', note: 'm-help', row: 'm-row-actions' }}
          onUse={(years) => {
            edit((r) => years.reduce((next, y) => setByPath(next, `${module}.${y.index}.years`, y.years), r));
            showToast({ text: t('skillYears.used') });
          }}
        />
      ) : null}
      {takesNotes(module) && onNotes ? (
        <WorkNotes
          notes={notes}
          entries={entryNames(entries, module)}
          today={wallClock().slice(0, 10)}
          classes={{ box: 'm-sheet-stack', field: 'm-field', label: 'm-label', input: 'm-input', area: 'm-input m-textarea', button: 'm-button m-button--small', note: 'm-help', row: 'm-row-actions', list: 'm-sheet-stack' }}
          onChange={onNotes}
          onUse={(entry, text) => edit((r) => {
            const path = `${module}.${entry}.description`;
            return setByPath(r, path, withPoint(String(getByPath(r, path) ?? ''), text));
          })}
        />
      ) : null}
      <button ref={addRef} type="button" className="m-button m-button--wide" onClick={add}>
        <Icon name="plus-lg" />
        <span>{t('options.add', { name })}</span>
      </button>
      <Sheet open={menuIndex !== null} title={menuIndex !== null ? entryName(menuIndex) : ''} onClose={() => setMenuIndex(null)}>
        {menuIndex !== null ? (
          <div className="m-actions">
            {menuIndex > 0 ? <SheetAction icon="arrow-up" label={t('options.moveUp')} onClick={() => move(menuIndex, -1)} /> : null}
            {menuIndex < entries.length - 1 ? (
              <SheetAction icon="arrow-down" label={t('options.moveDown')} onClick={() => move(menuIndex, 1)} />
            ) : null}
            <SheetAction icon="trash" label={t('options.removeEntry')} danger onClick={() => remove(menuIndex)} />
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}
