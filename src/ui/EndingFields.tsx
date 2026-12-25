// How one application ended: how far it got, why, and what to do differently. Shared by both apps.
import { useId, useState } from 'react';
import { useT } from '../i18n';
import { REASONS_MINE, REASONS_THEIRS, stageOf, withEnding } from '../tracker/ending';
import { ENDING_LESSON_MAX, ENDING_STAGES, type ApplicationRecord, type Ending, type EndingReason, type EndingStage } from '../tracker/schema';

interface Props {
  record: ApplicationRecord;
  classes: { box?: string; field?: string; label?: string; input?: string; area?: string; note?: string; choices?: string; choice?: string; check?: string };
  onChange: (ending: Ending | undefined) => void;
}

export function EndingFields({ record, classes, onChange }: Props) {
  const t = useT();
  const ids = useId();
  const { ending } = record;
  const [lesson, setLesson] = useState(ending?.lesson ?? '');
  const change = (part: Parameters<typeof withEnding>[1]) => onChange(withEnding(ending, part, Date.now()));
  const chosen = ending?.reasons ?? [];
  const offered: readonly EndingReason[] = record.outcome === 'withdrawn' ? REASONS_MINE : REASONS_THEIRS;
  // One chosen before the outcome changed stays in sight, so that it can be taken off.
  const reasons = [...offered, ...chosen.filter((r) => !offered.includes(r))];
  const read = stageOf({ ...record, ending: undefined });
  return (
    <div className={classes.box}>
      <div className={classes.field}>
        <label className={classes.label} htmlFor={`${ids}-stage`}>
          {t('ending.stage')}
        </label>
        <select id={`${ids}-stage`} className={classes.input} value={ending?.stage ?? ''} onChange={(e) => change({ stage: (e.target.value || undefined) as EndingStage | undefined })}>
          <option value="">{read ? t('ending.stage.read', { stage: t(`ending.stage.${read}`) }) : t('ending.stage.unsaid')}</option>
          {ENDING_STAGES.map((s) => (
            <option key={s} value={s}>
              {t(`ending.stage.${s}`)}
            </option>
          ))}
        </select>
      </div>
      <fieldset className={classes.choices}>
        <legend className={classes.label}>{t(record.outcome === 'withdrawn' ? 'ending.whyMine' : 'ending.why')}</legend>
        {reasons.map((r) => (
          <label key={r} className={classes.choice}>
            <input type="checkbox" className={classes.check} checked={chosen.includes(r)} onChange={(e) => change({ reasons: e.target.checked ? [...chosen, r] : chosen.filter((x) => x !== r) })} />
            <span>{t(`ending.reason.${r}`)}</span>
          </label>
        ))}
      </fieldset>
      <div className={classes.field}>
        <label className={classes.label} htmlFor={`${ids}-lesson`}>
          {t('ending.lesson')}
        </label>
        <textarea
          id={`${ids}-lesson`}
          className={classes.area}
          rows={3}
          maxLength={ENDING_LESSON_MAX}
          aria-describedby={`${ids}-help`}
          value={lesson}
          onChange={(e) => setLesson(e.target.value)}
          onBlur={() => {
            if (lesson.trim() !== (ending?.lesson ?? '')) change({ lesson: lesson.trim() });
          }}
        />
        <p id={`${ids}-help`} className={classes.note}>
          {t('ending.lessonHelp')}
        </p>
      </div>
    </div>
  );
}
