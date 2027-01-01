// Long answers kept while the applicant wrote them on this site: back into the empty boxes, or copied one by one.
import { useCallback, useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { useLanguage, useT } from '../../src/i18n';
import { draftsOfSite, type TypedDraft } from '../../src/library/typedDrafts';
import { sendToBackground } from '../../src/messaging';
import { TYPED_DRAFTS_KEY, TYPED_DRAFTS_ON_KEY, loadTypedDrafts, removeTypedDrafts, setTypedDraftsOn, typedDraftsOn } from '../../src/storage';

const whenText = (at: number, language: 'zh' | 'en') =>
  new Intl.DateTimeFormat(language === 'zh' ? 'zh-CN' : 'en-AU', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(at);

interface Props {
  tabId: number;
  url: string;
  /** The drafts of this site stand above the report, where they are looked for. The offer to keep them comes after the result. */
  show: 'drafts' | 'offer';
  filled: boolean;
  onToast: (text: string) => void;
}

export function TypedDraftsCard({ tabId, url, show, filled, onToast }: Props) {
  const t = useT();
  const language = useLanguage();
  const [on, setOn] = useState<boolean | null>(null);
  const [drafts, setDrafts] = useState<TypedDraft[]>([]);
  const read = useCallback(async () => {
    setOn(await typedDraftsOn());
    setDrafts(draftsOfSite(await loadTypedDrafts(), url));
  }, [url]);
  useEffect(() => {
    void read().catch(() => undefined);
    const onChanged = (changes: Record<string, unknown>) => {
      if (TYPED_DRAFTS_KEY in changes || TYPED_DRAFTS_ON_KEY in changes) void read().catch(() => undefined);
    };
    browser.storage.onChanged.addListener(onChanged);
    return () => browser.storage.onChanged.removeListener(onChanged);
  }, [read]);

  if (on === null || (!on && !filled) || on !== (show === 'drafts')) return null;
  if (!on) {
    return (
      <section className="raf-overview">
        <p className="raf-help">{t('drafts.offer')}</p>
        <div className="raf-job-actions">
          <button type="button" className="raf-btn raf-btn-small" onClick={() => void setTypedDraftsOn(true).then(() => onToast(t('drafts.turnedOn')))}>
            {t('drafts.turnOn')}
          </button>
        </div>
      </section>
    );
  }
  if (drafts.length === 0) return null;

  const restore = async () => {
    const done = await sendToBackground({ type: 'draft:restore', tabId }).catch(() => []);
    const n = Array.isArray(done) ? done.length : 0;
    onToast(n > 0 ? t('drafts.restored', { n }) : t('drafts.notRestored'));
  };
  const copy = (text: string) =>
    void navigator.clipboard.writeText(text).then(
      () => onToast(t('drafts.copied')),
      () => onToast(t('drafts.copyFailed')),
    );

  return (
    <details className="raf-overview">
      <summary>{t('drafts.title', { n: drafts.length })}</summary>
      <ul className="raf-typed">
        {drafts.map((d) => (
          <li key={`${d.origin} ${d.label}`}>
            <strong>{d.label}</strong>
            <span className="raf-typed__value">{d.text}</span>
            {d.cut ? <span className="raf-help">{t('drafts.cut')}</span> : null}
            <div className="raf-job-actions">
              <span className="raf-help">{t('drafts.when', { time: whenText(d.at, language), n: [...d.text].length })}</span>
              <button type="button" className="raf-btn raf-btn-small" onClick={() => copy(d.text)}>
                {t('drafts.copy')}
              </button>
              <button type="button" className="raf-btn raf-btn-small" onClick={() => void removeTypedDrafts([d])}>
                {t('drafts.delete')}
              </button>
            </div>
          </li>
        ))}
      </ul>
      <p className="raf-help">{t('drafts.help')}</p>
      <div className="raf-job-actions">
        <button type="button" className="raf-btn raf-btn-primary raf-btn-small" disabled={drafts.every((d) => d.cut)} onClick={() => void restore()}>
          {t('drafts.restore')}
        </button>
        <button type="button" className="raf-btn raf-btn-small" onClick={() => void removeTypedDrafts(drafts)}>
          {t('drafts.deleteAll')}
        </button>
      </div>
    </details>
  );
}
