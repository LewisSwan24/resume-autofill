// The week looked back on, as lines to read and to copy into notes or a message. Shared by both apps.
import { useMemo, useState } from 'react';
import { useLanguage, useT } from '../i18n';
import type { ApplicationRecord } from '../tracker/schema';
import { emptyWeek, reviewWeek, type ReviewLine } from '../tracker/weekReview';

interface Props {
  records: readonly ApplicationRecord[];
  classes: { box: string; title: string; list: string; note: string; button: string; row: string };
}

export function WeekReview({ records, classes: c }: Props) {
  const t = useT();
  const language = useLanguage();
  const [open, setOpen] = useState(false);
  const [back, setBack] = useState(0);
  const [copied, setCopied] = useState<'' | 'done' | 'failed'>('');
  const week = useMemo(() => (open ? reviewWeek(records, back) : null), [open, records, back]);
  if (records.length === 0) return null;
  const day = (date: string): string => (language === 'zh' ? `${Number(date.slice(5, 7))}月${Number(date.slice(8))}日` : new Date(`${date}T12:00`).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }));
  const who = (x: Pick<ReviewLine, 'name' | 'position'>): string => [x.name, x.position].filter(Boolean).join(' · ');
  const parts: { title: string; lines: string[] }[] = week
    ? [
        { title: t('review.sent', { n: week.sent.length, before: week.before }), lines: week.sent.map(who) },
        { title: t('review.answers', { n: week.answers.length }), lines: week.answers.map((a) => t(`review.answer.${a.answer}`, { who: who(a), n: a.days })) },
        { title: t('review.held', { n: week.held.length }), lines: week.held.map((h) => `${day(h.date)} ${who(h)} · ${h.title || t(`tracker.kind.${h.kind}`)}`) },
        { title: t('review.missed', { n: week.missed.length }), lines: week.missed.map((m) => `${day(m.date)} ${who(m)}`) },
        { title: t('review.next', { n: week.next.length }), lines: week.next.map((i) => `${day(i.date)}${i.time ? ` ${i.time}` : ''} ${who(i)} · ${i.title || t(`tracker.kind.${i.kind}`)}`) },
      ].filter((p, i) => i === 0 || p.lines.length > 0)
    : [];
  const heading = week ? t('review.range', { from: day(week.monday), to: day(week.sunday) }) : '';
  const text = [heading, ...parts.flatMap((p) => ['', p.title, ...p.lines.map((l) => `- ${l}`)])].join('\n');
  const show = (n: number) => {
    setBack(n);
    setCopied('');
  };
  return (
    <details className={c.box} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className={c.title}>{t('review.title')}</summary>
      {week ? (
        <>
          <div className={c.row}>
            {[0, 1].map((n) => (
              <button key={n} type="button" className={c.button} aria-pressed={back === n} onClick={() => show(n)}>
                {t(n === 0 ? 'review.this' : 'review.last')}
              </button>
            ))}
          </div>
          <p className={c.note}>{heading}</p>
          {emptyWeek(week) ? (
            <p className={c.note}>{t('review.empty')}</p>
          ) : (
            <>
              {parts.map((p) => (
                <div key={p.title}>
                  <strong className={c.title}>{p.title}</strong>
                  {p.lines.length > 0 ? (
                    <ul className={c.list}>
                      {p.lines.map((l, i) => (
                        <li key={i} className={c.note}>
                          {l}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ))}
              <button
                type="button"
                className={c.button}
                onClick={() => {
                  navigator.clipboard.writeText(text).then(
                    () => setCopied('done'),
                    () => setCopied('failed'),
                  );
                }}
              >
                {t('review.copy')}
              </button>
              <p role="status" className={c.note}>
                {copied ? t(copied === 'done' ? 'review.copied' : 'review.copyFailed') : ''}
              </p>
            </>
          )}
        </>
      ) : null}
    </details>
  );
}
