// Look something up in the resume or the answer library and put it where the cursor is on the page. For boxes the fill
// did not know, and for sites it does not know at all.
import { useMemo, useState } from 'react';
import { findPieces, getModule, piecesOf, type Piece } from '../../src/editor';
import { useLanguage, useT } from '../../src/i18n';
import { searchAnswers, usedAnswer, type SavedAnswer } from '../../src/library';
import { sendToBackground } from '../../src/messaging';
import type { Resume } from '../../src/schema';
import { loadProfile, saveProfile } from '../../src/storage';
import { Icon } from '../../src/ui/Icon';

interface Props {
  tabId: number;
  /** With what it inherits. */
  resume: Resume;
  answers: readonly SavedAnswer[];
  startOpen: boolean;
  onToast: (text: string) => void;
}

const SHOWN = 12;
/** What forms ask most, before anything is typed. */
const FIRST = ['basics.name', 'contact.phone', 'contact.email', 'education.0.school', 'education.0.major', 'contact.address.city', 'contact.linkedin', 'contact.portfolio'];

export function PickCard({ tabId, resume, answers, startOpen, onToast }: Props) {
  const t = useT();
  const language = useLanguage();
  const [open, setOpen] = useState<boolean | null>(null);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  /** The box is in a frame of another site: asked first, for this once. */
  const [ask, setAsk] = useState<{ text: string; answerId?: string | undefined; origin: string; label: string } | null>(null);
  const shown = open ?? startOpen;

  const pieces = useMemo(() => {
    // Codes in the words of the resume's language: that is what the page is filled with.
    const zh = resume.locale === 'zh-CN';
    const words = { language: zh ? ('zh' as const) : ('en' as const), yes: '', no: '', present: zh ? '至今' : 'Present' };
    return piecesOf(resume, words).map((p) => ({ ...p, label: t(p.labelKey) }));
  }, [resume, t]);
  const found = query.trim() ? findPieces(pieces, query).slice(0, SHOWN) : FIRST.flatMap((id) => pieces.find((p) => p.id === id) ?? []);
  const saved = useMemo(() => (query.trim() ? searchAnswers(answers, query).slice(0, SHOWN) : []), [answers, query]);

  const put = async (text: string, answerId?: string, allowed?: string) => {
    setBusy(true);
    setAsk(null);
    try {
      const went = await sendToBackground({ type: 'cursor:insert', tabId, text, ...(allowed ? { allowed } : {}) }).catch(() => null);
      if (went?.status === 'ask') {
        setAsk({ text, answerId, origin: went.origin, label: went.label });
        return;
      }
      if (went?.status === 'done') {
        onToast(went.label ? t('pick.done', { label: went.label }) : t('pick.donePlain'));
        if (answerId) {
          const current = await loadProfile();
          if (current.answerLibrary) await saveProfile({ ...current, answerLibrary: usedAnswer(current.answerLibrary, answerId) });
        }
        return;
      }
      // Not lost: it can still be pasted.
      await navigator.clipboard.writeText(text).then(
        () => onToast(t('pick.copied')),
        () => onToast(t('pick.noBox')),
      );
    } finally {
      setBusy(false);
    }
  };
  const nameOf = (p: Piece & { label: string }) => [p.of && p.of !== p.value ? p.of : t(getModule(p.module).labelKey), p.label].filter((x, i, all) => all.indexOf(x) === i).join(' · ');

  return (
    <section className="raf-overview" aria-label={t('pick.title')}>
      <button type="button" className="raf-pick__head" aria-expanded={shown} onClick={() => setOpen(!shown)}>
        <strong>{t('pick.title')}</strong>
        <Icon name={shown ? 'chevron-up' : 'chevron-down'} size={14} />
      </button>
      {shown ? (
        <>
          <p className="raf-help">{t('pick.lead')}</p>
          <input className="raf-input" type="search" aria-label={t('pick.search')} placeholder={t('pick.search')} value={query} onChange={(e) => setQuery(e.target.value)} />
          {ask ? (
            <div role="alert">
              <p className="raf-summary">{t('pick.otherSite', { label: ask.label || t('pick.thisBox'), site: ask.origin.replace(/^https?:\/\//, '') })}</p>
              <div className="raf-job-actions">
                <button type="button" className="raf-btn raf-btn-small" disabled={busy} onClick={() => void put(ask.text, ask.answerId, ask.origin)}>
                  {t('pick.otherSiteYes')}
                </button>
                <button type="button" className="raf-btn raf-btn-small" onClick={() => setAsk(null)}>
                  {t('common.cancel')}
                </button>
              </div>
            </div>
          ) : null}
          <ul className="raf-pick__list">
            {found.map((p) => (
              <li key={p.id}>
                <button type="button" className="raf-pick__row" disabled={busy} onClick={() => void put(p.value)}>
                  <span className="raf-help">{nameOf(p)}</span>
                  <span className="raf-pick__value">{p.value}</span>
                </button>
              </li>
            ))}
            {saved.map((a) => (
              <li key={a.id}>
                <button type="button" className="raf-pick__row" disabled={busy} onClick={() => void put(a.answer, a.id)}>
                  <span className="raf-help">
                    {t('pick.answer')} · {a.question}
                  </span>
                  <span className="raf-pick__value">{a.answer}</span>
                </button>
              </li>
            ))}
          </ul>
          {query.trim() && found.length + saved.length === 0 ? (
            <p className="raf-help" lang={language}>
              {t('pick.none')}
            </p>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
