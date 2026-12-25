// The to-do list of one application on the phone.
import { useState } from 'react';
import { wallClock } from '../../../../src/tracker/events';
import { TASK_SETS, changeTask, dropTask, sortedTasks, taskSetKeys, withTask, withTaskSet, type TaskSet } from '../../../../src/tracker/tasks';
import { TASKS_MAX, type ApplicationTask } from '../../../../src/tracker/schema';
import { useMT } from '../i18n';
import type { AppState, ApplicationRecord } from '../store/appStateStore';
import { IconButton } from '../ui';
import { setTasks } from './model/records';

export interface TasksSectionProps {
  record: ApplicationRecord;
  save: (change: (s: AppState) => AppState) => Promise<boolean>;
  now: () => number;
}

const COMMON = ['transcript', 'portfolio', 'reference', 'photo', 'degree', 'referral'] as const;
const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `t-${Date.now().toString(36)}`);

export function TasksSection({ record, save, now }: TasksSectionProps) {
  const t = useMT();
  const [text, setText] = useState('');
  const list = sortedTasks(record.tasks);
  const change = (next: (tasks: ApplicationTask[] | undefined) => ApplicationTask[]) => void save((s) => setTasks(s, record.id, next, now()));
  const add = (words: string) => {
    const id = newId();
    change((tasks) => withTask(tasks, words, id));
    setText('');
  };
  const common = COMMON.map((k) => t(`task.common.${k}`)).filter((words) => !list.some((x) => x.text === words));
  return (
    <section className="rt-section">
      <h2 className="rt-section__title">{t('task.title')}</h2>
      {list.length > 0 ? (
        <ul className="m-card rt-list">
          {list.map((task) => (
            <li key={task.id} className="rt-task">
              <label className="m-check">
                <input type="checkbox" checked={task.done} onChange={(e) => { const done = e.target.checked; change((tasks) => changeTask(tasks, task.id, { done })); }} />
                <span>{task.done ? <del>{task.text}</del> : task.text}</span>
              </label>
              <input
                className="m-input rt-task__due"
                type="date"
                aria-label={`${t('task.due')}: ${task.text}`}
                value={task.due ?? ''}
                disabled={task.done}
                onChange={(e) => {
                  const due = e.target.value || undefined;
                  change((tasks) => changeTask(tasks, task.id, { due }));
                }}
              />
              <IconButton icon="trash" label={t('task.drop', { name: task.text })} onClick={() => change((tasks) => dropTask(tasks, task.id))} />
            </li>
          ))}
        </ul>
      ) : null}
      {list.length >= TASKS_MAX ? (
        <p className="rt-muted">{t('task.full')}</p>
      ) : (
        <>
          <form
            className="rt-task__add"
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim()) add(text);
            }}
          >
            <input className="m-input" aria-label={t('task.new')} placeholder={t('task.new')} maxLength={120} enterKeyHint="done" value={text} onChange={(e) => setText(e.target.value)} />
            <button type="submit" className="m-button" disabled={!text.trim()}>
              {t('task.add')}
            </button>
          </form>
          <div className="rt-task__common">
            <span className="rt-muted">{t('task.sets')}</span>
            {(Object.keys(TASK_SETS) as TaskSet[]).map((set) => (
              <button
                key={set}
                type="button"
                className="rt-chip"
                onClick={() => {
                  const words = taskSetKeys(set).map((k) => t(k));
                  change((tasks) => withTaskSet({ ...record, tasks }, set, words, wallClock(now()).slice(0, 10), newId));
                }}
              >
                {t(`task.set.${set}`)}
              </button>
            ))}
          </div>
          {common.length > 0 ? (
            <div className="rt-task__common">
              {common.map((words) => (
                <button key={words} type="button" className="rt-chip" onClick={() => add(words)}>
                  {words}
                </button>
              ))}
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
