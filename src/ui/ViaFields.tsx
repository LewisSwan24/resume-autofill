// Where one job was found and who referred the applicant. A form that asks gets these. Shared by the extension and the
// phone app; saved when a box is left.
import { useId, useState } from 'react';
import { useT } from '../i18n';
import type { Via } from '../tracker/schema';
import { VIA_SOURCES, cleanVia, referralCodeIn } from '../tracker/via';

interface Props {
  via: Via | undefined;
  /** The job's own text, which may hold a code: offered, never taken over by itself. */
  jobText?: string | undefined;
  classes: { box?: string; label?: string; input: string; note?: string; field?: string; button?: string };
  onChange: (via: Via | undefined) => void;
}

export function ViaFields({ via, jobText, classes, onChange }: Props) {
  const t = useT();
  const id = useId();
  const [draft, setDraft] = useState<Via>({ source: '', code: '', name: '', ...via });
  const found = jobText ? referralCodeIn(jobText) : '';
  const store = () => {
    const next = cleanVia(draft);
    if (JSON.stringify(next ?? null) !== JSON.stringify(cleanVia(via ?? {}) ?? null)) onChange(next);
  };
  return (
    <div className={classes.box}>
      <p className={classes.note}>{t('via.lead')}</p>
      {(['source', 'code', 'name'] as const).map((key) => (
        <div key={key} className={classes.field}>
          <label className={classes.label} htmlFor={`${id}-${key}`}>
            {t(`via.${key}`)}
          </label>
          <input id={`${id}-${key}`} className={classes.input} maxLength={40} autoComplete="off" list={key === 'source' ? `${id}-list` : undefined} value={draft[key]} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} onBlur={store} />
        </div>
      ))}
      {found && !draft.code.trim() ? (
        <button
          type="button"
          className={classes.button}
          onClick={() => {
            const next = { ...draft, code: found };
            setDraft(next);
            onChange(cleanVia(next));
          }}
        >
          {t('via.useCode', { code: found })}
        </button>
      ) : null}
      <datalist id={`${id}-list`}>
        {VIA_SOURCES.map((s) => (
          <option key={s} value={t(`via.from.${s}`)} />
        ))}
      </datalist>
    </div>
  );
}
