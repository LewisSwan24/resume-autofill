// The pages the applicant goes back to for new openings, the ones due first. Shared by the extension and the phone app.
import { useId, useState } from 'react';
import { useT } from '../i18n';
import { WATCH_EVERY, asAddress, daysLeft, dropWatch, inTurn, seenWatch, withWatch, type WatchPage } from '../watch/pages';

interface Props {
  pages: readonly WatchPage[] | undefined;
  classes: { box?: string; title?: string; label?: string; input: string; button: string; note?: string; row?: string };
  onChange: (pages: WatchPage[]) => void;
  onOpen: (url: string) => void;
}

export function WatchList({ pages, classes, onChange, onOpen }: Props) {
  const t = useT();
  const id = useId();
  const [adding, setAdding] = useState(false);
  const [address, setAddress] = useState('');
  const [name, setName] = useState('');
  const [every, setEvery] = useState(7);
  const now = Date.now();
  const list = inTurn(pages, now);
  const due = list.filter((p) => daysLeft(p, now) <= 0).length;
  const url = asAddress(address);
  const rhythm = (days: number) => t(days === 1 ? 'watch.daily' : 'watch.every', { n: days });
  const hostOf = (page: WatchPage) => new URL(page.url).host.replace(/^www\./, '');
  return (
    <details className={classes.box} open={due > 0 || undefined}>
      <summary className={classes.title}>{due > 0 ? t('watch.titleDue', { n: due }) : t('watch.title')}</summary>
      <p className={classes.note}>{t('watch.lead')}</p>
      {list.map((p) => {
        const left = daysLeft(p, now);
        return (
          <div key={p.id} className={classes.row}>
            <button
              type="button"
              className={classes.button}
              onClick={() => {
                onChange(seenWatch(pages, p.id, Date.now()));
                onOpen(p.url);
              }}
            >
              {p.name || hostOf(p)}
            </button>
            <span className={classes.note}>{[p.name ? hostOf(p) : '', left <= 0 ? t('watch.due') : t('watch.left', { n: left }), rhythm(p.every)].filter(Boolean).join(' · ')}</span>
            <button type="button" className={classes.button} aria-label={t('watch.dropOne', { name: p.name || hostOf(p) })} onClick={() => onChange(dropWatch(pages, p.id))}>
              {t('watch.drop')}
            </button>
          </div>
        );
      })}
      {adding ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!url) return;
            onChange(withWatch(pages, { url, name, every }, crypto.randomUUID(), Date.now()));
            setAddress('');
            setName('');
            setAdding(false);
          }}
        >
          <label className={classes.label} htmlFor={`${id}-url`}>
            {t('watch.url')}
          </label>
          <input id={`${id}-url`} className={classes.input} type="text" inputMode="url" autoComplete="off" value={address} maxLength={2048} onChange={(e) => setAddress(e.target.value)} />
          <label className={classes.label} htmlFor={`${id}-name`}>
            {t('watch.name')}
          </label>
          <input id={`${id}-name`} className={classes.input} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          <label className={classes.label} htmlFor={`${id}-every`}>
            {t('watch.how')}
          </label>
          <select id={`${id}-every`} className={classes.input} value={every} onChange={(e) => setEvery(Number(e.target.value))}>
            {WATCH_EVERY.map((n) => (
              <option key={n} value={n}>
                {rhythm(n)}
              </option>
            ))}
          </select>
          <div className={classes.row}>
            <button type="submit" className={classes.button} disabled={!url}>
              {t('watch.save')}
            </button>
            <button type="button" className={classes.button} onClick={() => setAdding(false)}>
              {t('common.cancel')}
            </button>
          </div>
        </form>
      ) : (
        <div className={classes.row}>
          <button type="button" className={classes.button} onClick={() => setAdding(true)}>
            {t('watch.add')}
          </button>
        </div>
      )}
    </details>
  );
}
