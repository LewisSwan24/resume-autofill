// One question at a time, said aloud against the clock, then compared with the answer written before.
import { useEffect, useMemo, useState } from 'react';
import { useT } from '../../../src/i18n';
import { LONG_ANSWER_S, clockOf, countGood, practiceDeck, withMark, type InterviewSheet, type PracticeCard as Card } from '../../../src/interview';
import type { PracticeLevel, PracticeMark } from '../../../src/tracker';
import { Button } from '../ui/controls';

const LEVELS: readonly PracticeLevel[] = ['again', 'close', 'good'];

interface Props {
  sheet: InterviewSheet;
  marks: readonly PracticeMark[] | undefined;
  onMarks: (next: PracticeMark[]) => void;
}

export function PracticeCard({ sheet, marks, onMarks }: Props) {
  const t = useT();
  const ready = useMemo(() => practiceDeck(sheet, marks), [sheet, marks]);
  /** The order is fixed when a round starts, so that rating a question does not shuffle the rest. */
  const [round, setRound] = useState<Card[] | null>(null);
  const [at, setAt] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [seconds, setSeconds] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (startedAt === null) return;
    const tick = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(tick);
  }, [startedAt]);

  const running = startedAt === null ? 0 : Math.max(0, Math.floor((now - startedAt) / 1000));
  const card = round?.[at];
  const next = () => {
    setStartedAt(null);
    setSeconds(null);
    setAt((n) => n + 1);
  };
  const stop = () => {
    if (startedAt === null) return;
    setSeconds(Math.max(1, Math.round((Date.now() - startedAt) / 1000)));
    setStartedAt(null);
  };

  if (!round || !card) {
    return (
      <section className="raf-form-stack">
        <h5 className="raf-subheading">{t('practice.title')}</h5>
        <p className="raf-caption" role="status">
          {round ? `${t('practice.finish')} · ` : ''}
          {t('practice.done', { n: countGood(ready), total: ready.length })}
        </p>
        <p className="raf-caption">{t('practice.lead')}</p>
        <div className="raf-row">
          <Button
            icon="chat-left-text"
            onClick={() => {
              setRound(ready);
              setAt(0);
            }}
          >
            {t('practice.start')}
          </Button>
        </div>
      </section>
    );
  }
  return (
    <section className="raf-form-stack raf-answer">
      <p className="raf-caption">
        {t('practice.of', { n: at + 1, total: round.length })}
        {card.company ? ` · ${t('practice.askedBy', { company: card.company })}` : ''}
        {card.mark?.seconds ? ` · ${t('practice.last', { time: clockOf(card.mark.seconds) })}` : ''}
      </p>
      <h5 className="raf-answer__question">{card.question}</h5>
      {seconds === null ? (
        <>
          {startedAt !== null ? (
            <p className="raf-practice__clock" role="timer">
              {clockOf(running)}
            </p>
          ) : null}
          {running > LONG_ANSWER_S ? <p className="raf-caption">{t('practice.long')}</p> : null}
          <div className="raf-row">
            {startedAt === null ? (
              <Button
                variant="primary"
                onClick={() => {
                  setNow(Date.now());
                  setStartedAt(Date.now());
                }}
              >
                {t('practice.go')}
              </Button>
            ) : (
              <Button variant="primary" onClick={stop}>
                {t('practice.stop')}
              </Button>
            )}
            <Button onClick={next}>{t('practice.skip')}</Button>
            <Button onClick={() => setRound(null)}>{t('common.close')}</Button>
          </div>
        </>
      ) : (
        <>
          <p className="raf-practice__clock">{clockOf(seconds)}</p>
          {card.answer ? (
            <>
              <span className="raf-caption">{t('practice.own')}</span>
              <p className="raf-answer__text">{card.answer}</p>
            </>
          ) : (
            <p className="raf-caption">{t('practice.noOwn')}</p>
          )}
          <div className="raf-row" role="group" aria-label={t('practice.how')}>
            <span>{t('practice.how')}</span>
            {LEVELS.map((level) => (
              <Button
                key={level}
                onClick={() => {
                  onMarks(withMark(marks, { question: card.question, level, seconds: Math.min(seconds, 3600), at: Date.now() }));
                  next();
                }}
              >
                {t(`practice.${level}`)}
              </Button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
