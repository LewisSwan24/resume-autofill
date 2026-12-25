// The name the resume goes up under: as stored, one of the usual orders, or the applicant's own. Shared by the
// extension's settings and the phone app, which bring their own classes.
import { useId, useState } from 'react';
import { UPLOAD_NAME_TOKENS, uploadName } from '../fill/uploadName';
import { useT } from '../i18n';
import type { Resume } from '../schema';

const USUAL = ['{{name}}-{{school}}-{{major}}', '{{name}}-{{school}}-{{role}}', '{{name}}-{{role}}', '{{school}}-{{degree}}-{{major}}-{{name}}', '{{name}} - {{role}}'] as const;

interface Props {
  value: string | undefined;
  /** For the example; the one in use. */
  resume: Resume | null;
  onChange: (pattern: string | undefined) => void;
  classes: { box?: string; label?: string; input: string; button: string; note?: string; row?: string };
}

export function UploadNamePick({ value, resume, onChange, classes }: Props) {
  const t = useT();
  const id = useId();
  const [own, setOwn] = useState(value !== undefined && !(USUAL as readonly string[]).includes(value));
  const inWords = (pattern: string) => pattern.replace(/\{\{([a-z]+)\}\}/g, (_, token: string) => t(`uploadName.token.${token}`));
  const example = value && resume ? uploadName(value, resume) : '';
  return (
    <div className={classes.box}>
      <label className={classes.label} htmlFor={id}>
        {t('uploadName.label')}
      </label>
      <select
        id={id}
        className={classes.input}
        value={own ? 'own' : (value ?? '')}
        onChange={(e) => {
          const next = e.target.value;
          setOwn(next === 'own');
          if (next === 'own') onChange(value ?? USUAL[0]);
          else onChange(next || undefined);
        }}
      >
        <option value="">{t('uploadName.asStored')}</option>
        {USUAL.map((p) => (
          <option key={p} value={p}>
            {inWords(p)}
          </option>
        ))}
        <option value="own">{t('uploadName.own')}</option>
      </select>
      {own ? (
        <>
          <input className={classes.input} aria-label={t('uploadName.own')} maxLength={120} value={value ?? ''} onChange={(e) => onChange(e.target.value || undefined)} />
          <div className={classes.row} role="group" aria-label={t('uploadName.add')}>
            {UPLOAD_NAME_TOKENS.map((token) => (
              <button key={token} type="button" className={classes.button} onClick={() => onChange(`${value ?? ''}{{${token}}}`)}>
                + {t(`uploadName.token.${token}`)}
              </button>
            ))}
          </div>
        </>
      ) : null}
      <p className={classes.note}>{value && resume ? (example ? t('uploadName.example', { name: `${example}.pdf` }) : t('uploadName.nothing')) : t('uploadName.help')}</p>
    </div>
  );
}
