// Slips in the resume's words, each shown as it is and as it would be, put right one at a time or together. Shared by the
// extension and the phone app.
import { useMemo } from 'react';
import type { ProfileTarget } from '../editor/fieldTarget';
import { mend, mendAll, slipsIn, type Slip } from '../editor/proof';
import { useT } from '../i18n';
import type { Resume } from '../schema';

const SHOWN = 8;

interface Props {
  /** As it is stored: what a version inherits is put right in its base. */
  resume: Resume;
  classes: { box?: string; title?: string; note?: string; list?: string; row?: string; button: string };
  onChange: (edit: (resume: Resume) => Resume, count: number) => void;
  onJump: (target: ProfileTarget) => void;
}

export function ProofList({ resume, classes: c, onChange, onJump }: Props) {
  const t = useT();
  const slips = useMemo(() => slipsIn(resume), [resume]);
  if (slips.length === 0) return null;
  const mark = (words: string) => (words.trim() === '' ? '␣'.repeat(Math.min(words.length, 4)) : words);
  return (
    <details className={c.box}>
      <summary className={c.title}>{t('proof.title', { n: slips.length })}</summary>
      <p className={c.note}>{t('proof.lead')}</p>
      <ul className={c.list}>
        {slips.slice(0, SHOWN).map((s: Slip) => (
          <li key={s.id}>
            {s.kind === 'ending' ? (
              t('proof.ending')
            ) : (
              <>
                {s.before}
                <del>{mark(s.was)}</del>
                <ins>{mark(s.is)}</ins>
                {s.after}
              </>
            )}{' '}
            <span className={c.row}>
              <button type="button" className={c.button} onClick={() => onChange((r) => mend(r, s), 1)}>
                {t('proof.fix')}
              </button>
              <button type="button" className={c.button} onClick={() => onJump(s.target)}>
                {t('proof.show')}
              </button>
            </span>
          </li>
        ))}
      </ul>
      {slips.length > 1 ? (
        <button type="button" className={c.button} onClick={() => onChange((r) => mendAll(r, slips), slips.length)}>
          {t('proof.fixAll', { n: slips.length })}
        </button>
      ) : null}
    </details>
  );
}
