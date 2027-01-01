// 记住的改法: what the applicant asked to have done their way on every form, to look through and to drop, with a way back.
// Shared by the extension and the phone app.
import { useState } from 'react';
import { useT } from '../i18n';
import { forgetTaught, type TaughtRule } from '../library/taught';

interface Props {
  list: readonly TaughtRule[] | undefined;
  classes: { box: string; title?: string; note: string; row: string; button: string; list: string; item: string };
  onChange: (list: TaughtRule[]) => void;
}

export function TaughtList({ list = [], classes: c, onChange }: Props) {
  const t = useT();
  const [undo, setUndo] = useState<readonly TaughtRule[] | null>(null);
  if (list.length === 0 && !undo) return null;
  const change = (next: TaughtRule[], before: readonly TaughtRule[] | null) => {
    onChange(next);
    setUndo(before);
  };
  return (
    <details className={c.box}>
      <summary className={c.title}>{t('taught.title', { n: list.length })}</summary>
      <div className={c.box}>
        <p className={c.note}>{t('taught.lead')}</p>
        <div role="status">
          {undo ? (
            <p className={c.note}>
              {t('shortq.gone')}{' '}
              <button type="button" className={c.button} onClick={() => change([...undo], null)}>
                {t('options.undo')}
              </button>
            </p>
          ) : null}
        </div>
        <ul className={c.list}>
          {list.map((r) => (
            <li key={r.id} className={c.item}>
              <div className={c.box}>
                <strong style={{ overflowWrap: 'anywhere' }}>{r.question}</strong>
                <span style={{ overflowWrap: 'anywhere' }}>{r.to === null ? t('taught.empty') : t('taught.instead', { was: r.wasShort, to: r.to })}</span>
                <div className={c.row}>
                  <button type="button" className={c.button} aria-label={t('shortq.dropOne', { question: r.question })} onClick={() => change(forgetTaught(list, r.id), list)}>
                    {t('shortq.drop')}
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
        {list.length > 1 ? (
          <div className={c.row}>
            <button type="button" className={c.button} onClick={() => change([], list)}>
              {t('shortq.clear')}
            </button>
          </div>
        ) : null}
      </div>
    </details>
  );
}
