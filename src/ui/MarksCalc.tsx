// Paste the marks, get the average for the resume. Shared by the extension's profile page and the phone app.
import { useId, useMemo, useState } from 'react';
import { POINT_RULES, averageOf, pointsOf, readMarks, type PointRule } from '../editor/marks';
import { useT } from '../i18n';

export interface MarksChange {
  averageMark?: string;
  gpa?: string;
  gpaScale?: string;
}

interface Props {
  classes: { box: string; label: string; input: string; button: string; note: string; row: string };
  onUse: (change: MarksChange) => void;
}

export function MarksCalc({ classes: c, onUse }: Props) {
  const t = useT();
  const id = useId();
  const [text, setText] = useState('');
  const list = useMemo(() => readMarks(text), [text]);
  const average = averageOf(list.rows);
  const credits = list.rows.reduce((n, r) => n + r.credits, 0);
  return (
    <details className="raf-marks">
      <summary>{t('marks.title')}</summary>
      <div className={c.box}>
        <label className={c.label} htmlFor={id}>
          {t('marks.paste')}
        </label>
        <textarea id={id} className={c.input} rows={5} value={text} placeholder={t('marks.example')} onChange={(e) => setText(e.target.value.slice(0, 20_000))} />
        <p className={c.note}>{t('marks.help')}</p>
        {average ? (
          <>
            <p role="status">{t('marks.result', { average, n: list.rows.length, credits: Math.round(credits * 100) / 100 })}</p>
            <div className={c.row}>
              <button type="button" className={c.button} onClick={() => onUse({ averageMark: average })}>
                {t('marks.useAverage', { average })}
              </button>
              {(Object.keys(POINT_RULES) as PointRule[]).map((rule) => (
                <button key={rule} type="button" className={c.button} title={t(`marks.rule.${rule}`)} onClick={() => onUse({ gpa: pointsOf(list.rows, rule), gpaScale: POINT_RULES[rule].scale })}>
                  {t('marks.usePoint', { gpa: pointsOf(list.rows, rule), scale: POINT_RULES[rule].scale })}
                </button>
              ))}
            </div>
            <p className={c.note}>
              {t('marks.rule.four')} {t('marks.rule.five')} {t('marks.rule.note')}
            </p>
          </>
        ) : null}
        {list.left.length > 0 ? <p className={c.note}>{t('marks.left', { n: list.left.length, first: list.left[0]!.slice(0, 40) })}</p> : null}
      </div>
    </details>
  );
}
