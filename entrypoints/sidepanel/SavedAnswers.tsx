// What the applicant wrote before that answers this row's question: to fill in as it is, or to change first.
import { useMemo, useState } from 'react';
import { useLanguage, useT } from '../../src/i18n';
import { matchAnswers, type SavedAnswer } from '../../src/library';

export interface AnswerLibrary {
  list: readonly SavedAnswer[];
  /** The page's company, to put an answer written for it first and to warn about one written for another. */
  company: string;
  onUsed: (id: string) => Promise<void>;
}

const SHOWN_AT_FIRST = 1;
const PREVIEW = 160;

export function SavedAnswers({ question, library, busy, onEdit, onFill }: {
  question: string;
  library: AnswerLibrary;
  busy: boolean;
  /** Absent where the row has a box of its own to write in. */
  onEdit?: ((text: string) => void) | undefined;
  onFill: (text: string) => Promise<boolean>;
}) {
  const t = useT();
  const language = useLanguage();
  const [all, setAll] = useState(false);
  const asked: 'zh' | 'en' = /\p{Script=Han}/u.test(question) ? 'zh' : 'en';
  const matches = useMemo(() => matchAnswers(question, library.list, { company: library.company, language: asked }), [question, library.list, library.company, asked]);
  if (matches.length === 0) return null;
  const shown = all ? matches : matches.slice(0, SHOWN_AT_FIRST);
  return (
    <div className="raf-ai-box" role="group" aria-label={t('library.before')}>
      <span className="raf-field-label">{t('library.before')}</span>
      {shown.map(({ answer, why, otherCompany }) => (
        <div key={answer.id} className="raf-ai-preview">
          <span className="raf-help">
            {t(`library.why.${why}`)} · {answer.question}
          </span>
          {otherCompany ? <span className="raf-help raf-help-error">{t('library.otherCompany', { company: answer.company })}</span> : null}
          <p className="raf-ai-text" lang={/\p{Script=Han}/u.test(answer.answer) ? 'zh-CN' : language === 'zh' ? 'en' : undefined}>
            {answer.answer.length > PREVIEW ? `${answer.answer.slice(0, PREVIEW).trimEnd()}…` : answer.answer}
          </p>
          <div className="raf-ai-actions">
            <button
              type="button"
              className="raf-btn raf-btn-small"
              disabled={busy}
              onClick={async () => {
                if (await onFill(answer.answer)) await library.onUsed(answer.id);
              }}
            >
              {t('library.fill')}
            </button>
            {onEdit ? (
              <button type="button" className="raf-btn raf-btn-small" onClick={() => onEdit(answer.answer)}>
                {t('library.editFirst')}
              </button>
            ) : null}
          </div>
        </div>
      ))}
      {matches.length > SHOWN_AT_FIRST && !all ? (
        <button type="button" className="raf-btn raf-btn-small" onClick={() => setAll(true)}>
          {t('library.showMore', { n: matches.length - SHOWN_AT_FIRST })}
        </button>
      ) : null}
    </div>
  );
}
