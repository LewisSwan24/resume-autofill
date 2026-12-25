// How many applications the applicant means to send a week, and how far this week is. Shared by the extension and the
// phone app. No goal, no pressure: it says nothing until one is set.
import { useId, useState } from 'react';
import { useT } from '../i18n';

interface Props {
  goal: number | undefined;
  sent: number;
  classes: { box?: string; label?: string; input: string; button: string; note?: string; row?: string };
  onGoal: (goal: number | undefined) => void;
}

const GOAL_MAX = 200;

export function WeekGoal({ goal, sent, classes, onGoal }: Props) {
  const t = useT();
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  if (draft !== null) {
    const n = Math.floor(Number(draft));
    const ok = draft.trim() === '' || (Number.isFinite(n) && n >= 1 && n <= GOAL_MAX);
    return (
      <form
        className={classes.box}
        onSubmit={(e) => {
          e.preventDefault();
          if (!ok) return;
          onGoal(draft.trim() === '' ? undefined : n);
          setDraft(null);
        }}
      >
        <label className={classes.label} htmlFor={id}>
          {t('goal.label')}
        </label>
        <input id={id} className={classes.input} type="number" inputMode="numeric" min={1} max={GOAL_MAX} autoFocus value={draft} aria-describedby={`${id}-help`} onChange={(e) => setDraft(e.target.value)} />
        <p id={`${id}-help`} className={classes.note}>
          {t('goal.help')}
        </p>
        <div className={classes.row}>
          <button type="submit" className={classes.button} disabled={!ok}>
            {t('goal.save')}
          </button>
          <button type="button" className={classes.button} onClick={() => setDraft(null)}>
            {t('common.cancel')}
          </button>
        </div>
      </form>
    );
  }
  return (
    <div className={classes.box}>
      {goal ? (
        <>
          <p className={classes.label}>{t(sent >= goal ? 'goal.done' : 'goal.sofar', { n: sent, goal })}</p>
          <progress max={goal} value={Math.min(sent, goal)} aria-label={t('goal.label')} style={{ width: '100%', accentColor: 'var(--raf-color-primary)' }} />
        </>
      ) : null}
      <div className={classes.row}>
        <button type="button" className={classes.button} onClick={() => setDraft(goal ? String(goal) : '')}>
          {t(goal ? 'goal.change' : 'goal.set')}
        </button>
      </div>
    </div>
  );
}
