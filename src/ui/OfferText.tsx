// Paste the offer letter or the contract: the figures go into the offer's boxes, and the terms worth reading twice are
// listed with their own words. The text itself is not kept. Shared by the extension's list and the phone app.
import { useId, useMemo, useState } from 'react';
import { translate, useLanguage, useT } from '../i18n';
import { formatPay } from '../tracker/offers';
import { OFFER_TEXT_MAX, readOffer, readsNothing, type OfferReading } from '../tracker/offerText';

interface Props {
  /** Local day, YYYY-MM-DD. */
  today: string;
  /** For amounts whose currency the text does not name. */
  currency: string;
  classes: { box: string; label: string; input: string; button: string; note: string; list: string; row: string };
  /** `notes`: the terms as lines for the offer's notes, when the applicant asked for them. */
  onUse: (reading: Pick<OfferReading, 'change' | 'reply'>, notes: string) => void;
}

export function OfferText({ today, currency, classes: c, onUse }: Props) {
  const t = useT();
  const language = useLanguage();
  const id = useId();
  const [text, setText] = useState('');
  const [keepTerms, setKeepTerms] = useState(true);
  const [used, setUsed] = useState(false);
  const [asked, setAsked] = useState<'' | 'offerText.askCopied' | 'review.copyFailed'>('');
  const read = useMemo(() => (text.trim().length >= 12 ? readOffer(text, today) : null), [text, today]);
  const comma = language === 'zh' ? '、' : ', ';
  const pay = (n: number | undefined): string => (n === undefined ? '' : formatPay(n, read?.change.currency ?? currency, language));
  const found: string[] = read
    ? [
        read.change.base === undefined ? '' : `${t('offer.base')}: ${pay(read.change.base)} (${t(read.change.period === 'year' ? 'offer.period.year' : 'offer.period.month')})`,
        read.change.months === undefined ? '' : `${t('offer.months')}: ${read.change.months}`,
        read.change.bonus === undefined ? '' : `${t('offer.bonus')}: ${pay(read.change.bonus)}`,
        read.change.allowance === undefined ? '' : `${t('offer.allowance')}: ${pay(read.change.allowance)}`,
        read.change.signOn === undefined ? '' : `${t('offer.signOn')}: ${pay(read.change.signOn)}`,
        read.change.startDate ? `${t('offer.start')}: ${read.change.startDate}` : '',
        read.reply ? `${t('offer.reply')}: ${read.reply}` : '',
        read.change.hours ? `${t('offer.hours')}: ${read.change.hours}` : '',
      ].filter(Boolean)
    : [];
  const terms = read?.terms ?? [];
  const canUse = found.length > 0 || (keepTerms && terms.length > 0);
  return (
    <details className={c.box}>
      <summary>{t('offerText.title')}</summary>
      <div className={c.box}>
        <label className={c.label} htmlFor={id}>
          {t('offerText.paste')}
        </label>
        <textarea
          id={id}
          className={c.input}
          rows={6}
          value={text}
          onChange={(e) => {
            setText(e.target.value.slice(0, OFFER_TEXT_MAX));
            setUsed(false);
            setAsked('');
          }}
        />
        <p className={c.note}>{t('offerText.help')}</p>
        {read && readsNothing(read) ? <p role="status">{t('offerText.nothing')}</p> : null}
        {read && found.length > 0 ? (
          <div>
            <strong className={c.label}>{t('offerText.found')}</strong>
            <ul className={c.list}>
              {found.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {terms.length > 0 ? (
          <div>
            <strong className={c.label}>{t('offerText.terms')}</strong>
            <ul className={c.list}>
              {terms.map((x) => (
                <li key={x.id}>
                  <strong>{t(`offerTerm.${x.id}`)}</strong>
                  <div className={c.note}>{language === 'zh' ? `「${x.said}」` : `“${x.said}”`}</div>
                  {x.note ? <div className={c.note}>{t(`offerNote.${x.note}`)}</div> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {read && !readsNothing(read) && read.missing.length > 0 ? (
          <div>
            <p>{t('offerText.missing', { list: read.missing.map((m) => t(`offerMissing.${m}`)).join(comma) })}</p>
            <button
              type="button"
              className={c.button}
              onClick={() => {
                // In the letter's language, whichever the pages here are in.
                const letter = /\p{Script=Han}/u.test(text) ? 'zh' : 'en';
                const list = read.missing.map((m, i) => `${i + 1}. ${translate(letter, `offerMissing.${m}`)}`).join('\n');
                navigator.clipboard.writeText(translate(letter, 'offerText.askText', { list })).then(
                  () => setAsked('offerText.askCopied'),
                  () => setAsked('review.copyFailed'),
                );
              }}
            >
              {t('offerText.askCopy')}
            </button>
            <p role="status" className={c.note}>
              {asked ? t(asked) : ''}
            </p>
          </div>
        ) : null}
        {read && !readsNothing(read) ? (
          <>
            {terms.length > 0 ? (
              <label>
                <input type="checkbox" checked={keepTerms} onChange={(e) => setKeepTerms(e.target.checked)} /> {t('offerText.keepTerms')}
              </label>
            ) : null}
            <div className={c.row}>
              <button
                type="button"
                className={c.button}
                disabled={!canUse}
                onClick={() => {
                  onUse({ change: read.change, reply: read.reply }, keepTerms ? terms.map((x) => `${t(`offerTerm.${x.id}`)}: ${x.said}`).join('\n') : '');
                  setUsed(true);
                }}
              >
                {t('offerText.use')}
              </button>
            </div>
            <p className={c.note}>{t('offerText.notAdvice')}</p>
          </>
        ) : null}
        <p role="status" className={c.note}>
          {used ? t('offerText.used') : ''}
        </p>
      </div>
    </details>
  );
}
