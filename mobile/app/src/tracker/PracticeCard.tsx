// One question at a time on the phone, said aloud against the clock, then compared with the answer written before.
import { useEffect, useMemo, useState } from 'react';
import { LONG_ANSWER_S, clockOf, countGood, practiceDeck, withMark, type InterviewSheet, type PracticeCard as Card } from '../../../../src/interview';
import type { PracticeLevel, PracticeMark } from '../../../../src/tracker/schema';
import { useMT } from '../i18n';

const LEVELS: readonly PracticeLevel[] = ['again', 'close', 'good'];

export interface PracticeCardProps {
  sheet: InterviewSheet;
  marks: readonly PracticeMark[] | undefined;
  onMarks: (change: (marks: PracticeMark[] | undefined) => PracticeMark[]) => void;
  now: () => number;
}

export function PracticeCard({ sheet, marks, onMarks, now }: PracticeCardProps) {
  const t = useMT();
  const ready = useMemo(() => practiceDeck(sheet, marks), [sheet, marks]);
  /** The order is fixed when a round starts, so that rating a question does not shuffle the rest. */
  const [round, setRound] = useState<Card[] | null>(null);
  const [at, setAt] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [seconds, setSeconds] = useState<number | null>(null);
  const [tickAt, setTickAt] = useState(0);
  useEffect(() => {
    if (startedAt === null) return;
    const tick = setInterval(() => setTickAt(now()), 500);
    return () => clearInterval(tick);
  }, [startedAt, now]);

  const running = startedAt === null ? 0 : Math.max(0, Math.floor((tickAt - startedAt) / 1000));
  const card = round?.[at];
  const next = () => {
    setStartedAt(null);
    setSeconds(null);
    setAt((n) => n + 1);
  };

  if (!round || !card) {
    return (
      <div className="m-sheet-stack">
        <h3 className="m-label">{t('practice.title')}</h3>
        <p className="rt-muted" role="status">
          {round ? `${t('practice.finish')} · ` : ''}
          {t('practice.done', { n: countGood(ready), total: ready.length })}
        </p>
        <p className="m-help">{t('practice.lead')}</p>
        <button
          type="button"
          className="m-button m-button--wide"
          onClick={() => {
            setRound(ready);
            setAt(0);
          }}
        >
          {t('practice.start')}
        </button>
      </div>
    );
  }
  return (
    <div className="m-card m-sheet-stack rt-practice">
      <p className="rt-muted">
        {t('practice.of', { n: at + 1, total: round.length })}
        {card.company ? ` · ${t('practice.askedBy', { company: card.company })}` : ''}
        {card.mark?.seconds ? ` · ${t('practice.last', { time: clockOf(card.mark.seconds) })}` : ''}
      </p>
      <h3 className="rt-practice__question">{card.question}</h3>
      {seconds === null ? (
        <>
          {startedAt !== null ? (
            <p className="rt-practice__clock" role="timer">
              {clockOf(running)}
            </p>
          ) : null}
          {running > LONG_ANSWER_S ? <p className="rt-muted">{t('practice.long')}</p> : null}
          <button
            type="button"
            className="m-button m-button--primary m-button--wide"
            onClick={() => {
              const at_ = now();
              if (startedAt === null) {
                setTickAt(at_);
                setStartedAt(at_);
              } else {
                setSeconds(Math.max(1, Math.round((at_ - startedAt) / 1000)));
                setStartedAt(null);
              }
            }}
          >
            {t(startedAt === null ? 'practice.go' : 'practice.stop')}
          </button>
          <div className="m-library__actions">
            <button type="button" className="m-button m-button--small" onClick={next}>
              {t('practice.skip')}
            </button>
            <button type="button" className="m-button m-button--small" onClick={() => setRound(null)}>
              {t('common.close')}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="rt-practice__clock">{clockOf(seconds)}</p>
          {card.answer ? (
            <>
              <span className="rt-muted">{t('practice.own')}</span>
              <p className="m-library__text">{card.answer}</p>
            </>
          ) : (
            <p className="rt-muted">{t('practice.noOwn')}</p>
          )}
          <p>{t('practice.how')}</p>
          <div className="m-library__actions" role="group" aria-label={t('practice.how')}>
            {LEVELS.map((level) => (
              <button
                key={level}
                type="button"
                className="m-button"
                onClick={() => {
                  const mark: PracticeMark = { question: card.question, level, seconds: Math.min(seconds, 3600), at: now() };
                  onMarks((list) => withMark(list, mark));
                  next();
                }}
              >
                {t(`practice.${level}`)}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
