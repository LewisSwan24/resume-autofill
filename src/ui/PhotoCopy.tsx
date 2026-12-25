// A copy of the stored photo in the size a form asks for, for a page the applicant uploads to themselves. The stored
// one is not changed. Shared by the extension's profile page and the phone app, which bring their own classes.
import { useId, useState } from 'react';
import { fitPicture } from '../drivers/native/fileLimits';
import { useT } from '../i18n';

export interface PhotoFile {
  name: string;
  type: string;
  bytes: Uint8Array;
}

interface Props {
  read: () => Promise<PhotoFile | null>;
  /** False when the applicant closed the save dialog. */
  save: (file: PhotoFile) => Promise<boolean> | boolean;
  classes: { box?: string; label?: string; input: string; button: string; note?: string };
}

/** Printed sizes at 300 dots to the inch, as Chinese forms name them. */
const SIZES = [
  { id: 'as_is', px: null },
  { id: 'one_inch', px: { width: 295, height: 413 } },
  { id: 'big_one_inch', px: { width: 390, height: 567 } },
  { id: 'small_two_inch', px: { width: 413, height: 531 } },
  { id: 'two_inch', px: { width: 413, height: 579 } },
  { id: 'square', px: { width: 600, height: 600 } },
] as const;
const MOST_KB = [0, 20, 50, 100, 200, 500, 1024, 2048] as const;

export function PhotoCopy({ read, save, classes }: Props) {
  const t = useT();
  const id = useId();
  const [size, setSize] = useState<(typeof SIZES)[number]['id']>('one_inch');
  const [kb, setKb] = useState(200);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);

  const make = async () => {
    setBusy(true);
    setSaid(null);
    try {
      const file = await read();
      if (!file) return setSaid(t('photoCopy.unread'));
      const px = SIZES.find((s) => s.id === size)!.px;
      const maxBytes = kb > 0 ? kb * 1024 : undefined;
      const made = await fitPicture(file, file.bytes, { accept: ['.jpg'], ...(px ? { pixels: px } : {}), ...(maxBytes ? { maxBytes } : {}) });
      // Nothing to change is a picture that fits; anything else could not be made.
      const fits = made ?? (!px && file.type === 'image/jpeg' && (!maxBytes || file.bytes.length <= maxBytes) ? file : null);
      if (!fits) return setSaid(t('photoCopy.failed'));
      const base = fits.name.replace(/\.[^.]+$/, '');
      const saved = await save({ name: `${base}${px ? `-${px.width}x${px.height}` : ''}.jpg`, type: 'image/jpeg', bytes: fits.bytes });
      if (saved) setSaid(t('photoCopy.done', { kb: Math.max(1, Math.round(fits.bytes.length / 1024)) }));
    } catch {
      setSaid(t('photoCopy.failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <details className={classes.box}>
      <summary>{t('photoCopy.title')}</summary>
      <p className={classes.note}>{t('photoCopy.lead')}</p>
      <label className={classes.label} htmlFor={`${id}-s`}>
        {t('photoCopy.size')}
      </label>
      <select id={`${id}-s`} className={classes.input} value={size} onChange={(e) => setSize(e.target.value as typeof size)}>
        {SIZES.map((s) => (
          <option key={s.id} value={s.id}>
            {t(`photoCopy.size.${s.id}`)}
            {s.px ? ` · ${s.px.width} × ${s.px.height}` : ''}
          </option>
        ))}
      </select>
      <label className={classes.label} htmlFor={`${id}-k`}>
        {t('photoCopy.most')}
      </label>
      <select id={`${id}-k`} className={classes.input} value={kb} onChange={(e) => setKb(Number(e.target.value))}>
        {MOST_KB.map((n) => (
          <option key={n} value={n}>
            {n === 0 ? t('photoCopy.noLimit') : n >= 1024 ? `${n / 1024} MB` : `${n} KB`}
          </option>
        ))}
      </select>
      <button type="button" className={classes.button} disabled={busy} onClick={() => void make()}>
        {t('photoCopy.make')}
      </button>
      <p className={classes.note} role="status">
        {said}
      </p>
    </details>
  );
}
