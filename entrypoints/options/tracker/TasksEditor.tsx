// The to-do list of one application. A line with a day also shows in the agenda and is reminded of.
import { useState } from 'react';
import { useT, type MessageKey } from '../../../src/i18n';
import { TASKS_MAX, TASK_SETS, changeTask, dropTask, sortedTasks, taskSetKeys, wallClock, withTask, withTaskSet, type ApplicationRecord, type ApplicationTask, type TaskSet } from '../../../src/tracker';
import { Button, Checkbox, IconButton, Input } from '../ui/controls';

/** Papers and steps forms ask for again and again. */
export const COMMON_TASKS = ['transcript', 'portfolio', 'reference', 'photo', 'degree', 'referral'] as const;

export function TasksEditor({ record, onChange }: { record: ApplicationRecord; onChange: (next: ApplicationTask[]) => void }) {
  const { tasks } = record;
  const t = useT();
  const [text, setText] = useState('');
  const list = sortedTasks(tasks);
  const full = list.length >= TASKS_MAX;
  const add = (words: string) => {
    onChange(withTask(tasks, words, crypto.randomUUID()));
    setText('');
  };
  const common = COMMON_TASKS.map((k) => t(`task.common.${k}` as MessageKey)).filter((words) => !list.some((x) => x.text === words));
  return (
    <div className="raf-form-stack">
      {list.length > 0 ? (
        <ul className="raf-layout-list">
          {list.map((task) => (
            <li key={task.id} className="raf-layout-row">
              <Checkbox label={task.done ? <del>{task.text}</del> : task.text} checked={task.done} onChange={(done) => onChange(changeTask(tasks, task.id, { done }))} />
              <span className="raf-row">
                <Input
                  type="date"
                  aria-label={`${t('task.due')}: ${task.text}`}
                  value={task.due ?? ''}
                  disabled={task.done}
                  onChange={(e) => onChange(changeTask(tasks, task.id, { due: e.target.value || undefined }))}
                />
                <IconButton icon="trash" label={t('task.drop', { name: task.text })} onClick={() => onChange(dropTask(tasks, task.id))} />
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {full ? (
        <p className="raf-caption">{t('task.full')}</p>
      ) : (
        <>
          <form
            className="raf-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim()) add(text);
            }}
          >
            <Input aria-label={t('task.new')} placeholder={t('task.new')} maxLength={120} value={text} onChange={(e) => setText(e.target.value)} />
            <Button type="submit" icon="plus-lg" disabled={!text.trim()}>
              {t('task.add')}
            </Button>
          </form>
          <div className="raf-tracker-chips">
            <span className="raf-caption">{t('task.sets')}</span>
            {(Object.keys(TASK_SETS) as TaskSet[]).map((set) => (
              <button
                key={set}
                type="button"
                className="raf-tracker-chip"
                onClick={() =>
                  onChange(
                    withTaskSet(
                      record,
                      set,
                      taskSetKeys(set).map((k) => t(k)),
                      wallClock().slice(0, 10),
                      () => crypto.randomUUID(),
                    ),
                  )
                }
              >
                {t(`task.set.${set}`)}
              </button>
            ))}
          </div>
          {common.length > 0 ? (
            <div className="raf-tracker-chips">
              <span className="raf-caption">{t('task.common')}</span>
              {common.map((words) => (
                <button key={words} type="button" className="raf-tracker-chip" onClick={() => add(words)}>
                  {words}
                </button>
              ))}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
