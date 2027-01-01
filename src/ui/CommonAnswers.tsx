// 常答的短问题: what the resume does not hold and forms keep asking. Answer, change, delete, and say which may be filled in
// by itself; below, what forms asked and nothing answered, if the person wants that noted. Shared by the extension and the phone.
import { useId, useState, type ReactNode } from 'react';
import { useT } from '../i18n';
import { stillAsked, type AskedShort } from '../library/askedShort';
import { COMMON_ANSWER_MAX, COMMON_QUESTION_MAX, canBeCommon, dropCommon, editCommon, inBook, keepCommon, type CommonAnswer } from '../library/commonAnswers';
import type { Profile } from '../schema';

interface Props {
  profile: Pick<Profile, 'commonAnswers' | 'siteAnswers'>;
  /** Null: not noted. */
  asked: readonly AskedShort[] | null;
  onChange: (list: CommonAnswer[]) => void;
  onAskedOn: (on: boolean) => void;
  onDropAsked: (questions: readonly string[]) => void;
  classes: { box: string; title?: string; note: string; row: string; button: string; primary: string; field: string; label: string; input: string; list: string; item: string; check: string; tick?: string };
}

interface Draft {
  id: string | null;
  question: string;
  answer: string;
}

const newId = (): string => `c-${crypto.randomUUID()}`;

export function CommonAnswers({ profile, asked, onChange, onAskedOn, onDropAsked, classes: c }: Props) {
  const t = useT();
  const uid = useId();
  const list = profile.commonAnswers ?? [];
  const [draft, setDraft] = useState<Draft | null>(null);
  const [wrong, setWrong] = useState<'refused' | 'taken' | null>(null);
  const [undo, setUndo] = useState<readonly CommonAnswer[] | null>(null);
  /** Answers being written to what forms asked, by question. */
  const [given, setGiven] = useState<Readonly<Record<string, string>>>({});
  const waiting = asked ? stillAsked(asked, profile) : [];
  const answered = waiting.filter((q) => given[q.question]?.trim());

  const change = (next: CommonAnswer[], before: readonly CommonAnswer[] | null = null) => {
    onChange(next);
    setUndo(before);
  };
  const start = (d: Draft | null) => {
    setDraft(d);
    setWrong(null);
  };
  const save = () => {
    if (!draft) return;
    if (!canBeCommon(draft.question)) return setWrong('refused');
    const input = { question: draft.question, answer: draft.answer.trim() };
    // A new entry under words that are there already would write over that one unseen.
    const next = draft.id ? editCommon(list, draft.id, input, Date.now()) : inBook(list, draft.question) ? null : keepCommon(list, input, Date.now(), newId());
    if (!next) return setWrong('taken');
    change(next);
    start(null);
  };
  const saveGiven = () => {
    change(answered.reduce<CommonAnswer[]>((all, q) => keepCommon(all, { question: q.question, answer: given[q.question]! }, Date.now(), newId()), [...list]));
    onDropAsked(answered.map((q) => q.question));
    setGiven({});
  };

  const form = (d: Draft): ReactNode => (
    <div className={c.box}>
      <div className={c.field}>
        <label className={c.label} htmlFor={`${uid}-q`}>
          {t('shortq.question')}
        </label>
        <input id={`${uid}-q`} className={c.input} maxLength={COMMON_QUESTION_MAX} value={d.question} onChange={(e) => setDraft({ ...d, question: e.target.value })} />
      </div>
      <div className={c.field}>
        <label className={c.label} htmlFor={`${uid}-a`}>
          {t('shortq.answer')}
        </label>
        <input id={`${uid}-a`} className={c.input} maxLength={COMMON_ANSWER_MAX} value={d.answer} onChange={(e) => setDraft({ ...d, answer: e.target.value })} />
      </div>
      {wrong ? (
        <p className={c.note} role="alert">
          {t(wrong === 'taken' ? 'shortq.taken' : 'shortq.refused')}
        </p>
      ) : null}
      <div className={c.row}>
        <button type="button" className={c.primary} disabled={!d.question.trim() || !d.answer.trim()} onClick={save}>
          {t('shortq.save')}
        </button>
        <button type="button" className={c.button} onClick={() => start(null)}>
          {t('shortq.cancel')}
        </button>
      </div>
    </div>
  );

  return (
    <details className={c.box}>
      <summary className={c.title}>{t('shortq.title', { n: list.length })}</summary>
      <div className={c.box}>
        <p className={c.note}>{t('shortq.lead')}</p>
        {draft && draft.id === null ? (
          form(draft)
        ) : (
          <div className={c.row}>
            <button type="button" className={c.button} onClick={() => start({ id: null, question: '', answer: '' })}>
              {t('shortq.add')}
            </button>
          </div>
        )}
        <div role="status">
          {undo ? (
            <p className={c.note}>
              {t('shortq.gone')}{' '}
              <button type="button" className={c.button} onClick={() => change([...undo])}>
                {t('options.undo')}
              </button>
            </p>
          ) : null}
        </div>
        <label className={c.check}>
          <input type="checkbox" className={c.tick} checked={asked !== null} onChange={(e) => onAskedOn(e.target.checked)} /> <span>{t('shortq.askedOn')}</span>
        </label>
        <p className={c.note}>{t('shortq.askedLead')}</p>
        {asked === null ? null : waiting.length === 0 ? (
          <p className={c.note}>{t('shortq.askedNone')}</p>
        ) : (
          <>
            <strong className={c.label}>{t('shortq.asked', { n: waiting.length })}</strong>
            {waiting.map((q, i) => (
              <div key={q.question} className={c.field}>
                <label className={c.label} htmlFor={`${uid}-w${i}`}>
                  {q.question}
                </label>
                <input id={`${uid}-w${i}`} className={c.input} maxLength={COMMON_ANSWER_MAX} value={given[q.question] ?? ''} onChange={(e) => setGiven({ ...given, [q.question]: e.target.value })} />
                <div className={c.row}>
                  <span className={c.note}>{t('shortq.askedTimes', { n: q.times })}</span>
                  <button type="button" className={c.button} aria-label={t('shortq.askedDropOne', { question: q.question })} onClick={() => onDropAsked([q.question])}>
                    {t('shortq.askedDrop')}
                  </button>
                </div>
              </div>
            ))}
            <div className={c.row}>
              <button type="button" className={c.primary} disabled={answered.length === 0} onClick={saveGiven}>
                {t('shortq.askedSave', { n: answered.length })}
              </button>
            </div>
          </>
        )}
        {list.length > 0 ? (
          <ul className={c.list}>
            {list.map((a) => (
              <li key={a.id} className={c.item}>
                {draft?.id === a.id ? (
                  form(draft)
                ) : (
                  <div className={c.box}>
                    <strong style={{ overflowWrap: 'anywhere' }}>{a.question}</strong>
                    <span style={{ overflowWrap: 'anywhere' }}>{a.answer}</span>
                    {a.also.length > 0 ? <span className={c.note}>{t('shortq.also', { list: a.also.join(' / ') })}</span> : null}
                    <label className={c.check}>
                      <input
                        type="checkbox"
                        className={c.tick}
                        aria-label={t('shortq.autoOne', { question: a.question })}
                        checked={a.auto === true}
                        onChange={(e) => {
                          const next = editCommon(list, a.id, { auto: e.target.checked || undefined }, Date.now());
                          if (next) change(next);
                        }}
                      />{' '}
                      <span>{t('shortq.auto')}</span>
                    </label>
                    <div className={c.row}>
                      <button type="button" className={c.button} aria-label={t('shortq.editOne', { question: a.question })} onClick={() => start({ id: a.id, question: a.question, answer: a.answer })}>
                        {t('shortq.edit')}
                      </button>
                      <button type="button" className={c.button} aria-label={t('shortq.dropOne', { question: a.question })} onClick={() => change(dropCommon(list, a.id), list)}>
                        {t('shortq.drop')}
                      </button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : null}
        {list.length > 1 ? (
          <div className={c.row}>
            <button type="button" className={c.button} onClick={() => change([], list)}>
              {t('shortq.clear')}
            </button>
          </div>
        ) : null}
      </div>
    </details>
  );
}
