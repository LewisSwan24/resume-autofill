// Getting ready for an interview on the phone: what the job asks for and where the resume has it, experiences to tell, and
// answers to common questions, read here on the way there. Answers written here go to the answer library.
import { EndingLessons } from '../../../../src/ui/EndingLessons';
import { SpokenIntro } from '../../../../src/ui/SpokenIntro';
import { StoryBuilder } from '../../../../src/ui/StoryBuilder';
import { useId, useMemo, useState } from 'react';
import { interviewSheet, renderSheetHtml, type CommonQuestion } from '../../../../src/interview';
import { useLanguage } from '../../../../src/i18n';
import { resumeOfRecord } from '../../../../src/letters';
import { ANSWER_MAX, keepAnswer, topicOf, type SavedAnswer } from '../../../../src/library';
import type { Profile, Resume } from '../../../../src/schema';
import { AskedPaste } from '../../../../src/ui/AskedPaste';
import { ASKED_MAX, type Asked } from '../../../../src/tracker/schema';
import { Icon } from '../Icon';
import { useMT } from '../i18n';
import { printResumeOffline } from '../native/printBridge';
import type { AppState, ApplicationRecord } from '../store/appStateStore';
import type { ToastMessage } from '../ui';
import { formatDate, localDate } from './model/dates';
import { setPractice } from './model/records';
import { PracticeCard } from './PracticeCard';

export interface InterviewSectionProps {
  record: ApplicationRecord;
  records: readonly ApplicationRecord[];
  profile: Profile;
  onLibrary?: ((list: SavedAnswer[]) => void) | undefined;
  save: (change: (s: AppState) => AppState) => Promise<boolean>;
  showToast: (toast: Omit<ToastMessage, 'id'>) => void;
  now: () => number;
  timeZone: string;
}

export function InterviewSection(props: InterviewSectionProps) {
  const t = useMT();
  const [opened, setOpened] = useState(false);
  return (
    <details className="rt-section" onToggle={(e) => e.currentTarget.open && setOpened(true)}>
      <summary className="rt-section__title">{t('interview.title')}</summary>
      {opened ? <Body {...props} /> : null}
    </details>
  );
}

function Body({ record, records, profile, onLibrary, save, showToast, now, timeZone }: InterviewSectionProps) {
  const t = useMT();
  const language = useLanguage();
  const at = now();
  const today = localDate(at, timeZone);
  const library = useMemo(() => profile.answerLibrary ?? [], [profile.answerLibrary]);
  const resume = useMemo(() => resumeOfRecord(profile, record), [profile, record]);
  const sheet = useMemo(() => (resume ? interviewSheet({ record, all: records, resume, library, today }) : null), [record, records, resume, library, today]);
  if (!sheet) return <p className="rt-muted">{t('letter.noResume')}</p>;
  const comma = language === 'zh' ? '、' : ', ';
  const covered = sheet.wanted.filter((w) => w.at.length > 0);
  const gaps = sheet.wanted.filter((w) => w.at.length === 0);

  const keep = (item: CommonQuestion, answer: string) => {
    const own = item.answer && !item.otherCompany ? item.answer : null;
    const question = own && topicOf(own.question) === item.topic ? own.question : item.question;
    onLibrary?.(keepAnswer(library, { question, answer, company: own ? own.company : item.topic === 'whyUs' ? record.company : '' }));
  };
  const print = async () => {
    const html = renderSheetHtml(
      sheet,
      record,
      {
        title: t('interview.title'),
        when: t('tracker.event.date'),
        place: t('tracker.event.place'),
        job: t('m.app.position'),
        wanted: t('interview.wanted'),
        notInResume: t('interview.gaps'),
        stories: t('interview.stories'),
        results: t('interview.results'),
        noResult: t('interview.noResult'),
        questions: t('interview.questions'),
        noAnswer: t('interview.noAnswer'),
        likely: t('interview.likely'),
        asked: t('interview.asked'),
        rounds: t('interview.rounds'),
        toAsk: t('interview.toAsk'),
        notes: t('tracker.event.notes'),
        jobText: t('tracker.job.text'),
      },
      sheet.event ? formatDate(sheet.event.date, language, at, timeZone) : '',
      [t('interview.toAsk.team'), t('interview.toAsk.first'), t('interview.toAsk.measure'), t('interview.toAsk.next')],
    );
    if (!(await printResumeOffline(html, `interview-${today}`))) showToast({ text: t('m.tpl.printUnsupported') });
  };

  return (
    <div className="m-sheet-stack">
      <p className="rt-muted">{t('interview.fromResume', { title: resume?.title || '—' })}</p>
      <EndingLessons record={record} records={records} classes={{ box: 'm-library__item', title: 'm-label', list: 'rt-interview', note: 'rt-muted' }} />
      {sheet.wanted.length === 0 ? (
        <p className="rt-muted">{t('interview.noJob')}</p>
      ) : (
        <div>
          <h3 className="m-label">{t('interview.wanted')}</h3>
          <ul className="rt-interview">
            {covered.map((w) => (
              <li key={w.word}>
                <strong>{w.word}</strong> <span className="rt-muted">{w.at.join(comma)}</span>
              </li>
            ))}
          </ul>
          {gaps.length > 0 ? (
            <p className="rt-muted">
              {t('interview.gaps')} {gaps.map((g) => g.word).join(comma)}
            </p>
          ) : null}
        </div>
      )}
      {sheet.stories.length > 0 ? (
        <div>
          <h3 className="m-label">{t('interview.stories')}</h3>
          {sheet.stories.map((s) => (
            <details key={s.id} className="m-library__item">
              <summary>
                <strong>{s.title}</strong> <span className="rt-muted">{s.uses.join(comma) || s.period}</span>
              </summary>
              <ul className="rt-interview">
                {[...s.said, ...s.results].map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
              {s.results.length === 0 ? <p className="rt-muted">{t('interview.noResult')}</p> : null}
            </details>
          ))}
        </div>
      ) : null}
      {sheet.likely.length > 0 ? (
        <div>
          <h3 className="m-label">{t('interview.likely')}</h3>
          {sheet.likely.map((q) => (
            <Question key={q.question} item={q} company={record.company} resume={resume} onSave={onLibrary ? (answer) => keep(q, answer) : undefined} />
          ))}
        </div>
      ) : null}
      <div>
        <h3 className="m-label">{t('interview.questions')}</h3>
        {sheet.questions.map((q) => (
          <Question key={q.topic} item={q} company={record.company} resume={resume} jobText={[record.position, record.job?.text ?? ''].join('\n')} today={today} onSave={onLibrary ? (answer) => keep(q, answer) : undefined} />
        ))}
      </div>
      <PracticeCard sheet={sheet} marks={record.practice} onMarks={(change) => void save((s) => setPractice(s, record.id, change, now()))} now={now} />
      {sheet.asked.length > 0 ? (
        <div>
          <h3 className="m-label">{t('interview.asked')}</h3>
          <ul className="rt-interview">
            {sheet.asked.map((a, i) => (
              <li key={i}>
                {a.question} <span className="rt-muted">{a.company}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <button type="button" className="m-button m-button--wide" onClick={() => void print()}>
        <Icon name="file-earmark-pdf" />
        <span>{t('interview.print')}</span>
      </button>
    </div>
  );
}

function Question({ item, company, resume, jobText = '', today = '', onSave }: { item: CommonQuestion; company: string; resume: Resume | null; jobText?: string; today?: string; onSave?: ((answer: string) => void) | undefined }) {
  const t = useMT();
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <details className="m-library__item">
      <summary>
        <strong>{item.question}</strong> {item.answer ? null : <span className="rt-muted">{t('interview.noAnswer')}</span>}
      </summary>
      {item.why ? <p className="rt-muted">{item.why}</p> : null}
      {draft !== null ? (
        <div className="m-sheet-stack">
          <textarea className="m-input m-textarea" rows={6} maxLength={ANSWER_MAX} aria-label={item.question} value={draft} onChange={(e) => setDraft(e.target.value)} />
          {item.topic === 'introduction' && resume ? (
            <SpokenIntro resume={resume} jobText={jobText} today={today} text={draft} classes={{ box: 'm-library__item', button: 'm-button m-button--small', note: 'm-help', row: 'm-library__actions', choice: 'm-check' }} onText={(answer) => setDraft(answer.slice(0, ANSWER_MAX))} />
          ) : null}
          <StoryBuilder question={item.question} text={draft} resumes={resume ? [resume] : []} classes={{ box: 'm-library__item', label: 'm-label', input: 'm-input', button: 'm-button m-button--small', note: 'm-help', row: 'm-library__actions' }} onText={(answer) => setDraft(answer.slice(0, ANSWER_MAX))} />
          <p className="m-help">{t(item.topic === 'whyUs' && company ? 'interview.savedFor' : 'interview.savedForAll', { company })}</p>
          <div className="m-library__actions">
            <button type="button" className="m-button m-button--small" onClick={() => setDraft(null)}>
              {t('common.cancel')}
            </button>
            <button
              type="button"
              className="m-button m-button--small m-button--primary"
              disabled={!draft.trim()}
              onClick={() => {
                onSave?.(draft);
                setDraft(null);
              }}
            >
              {t('library.save')}
            </button>
          </div>
        </div>
      ) : (
        <>
          {item.answer && item.otherCompany ? <p className="rt-muted">{t('library.otherCompany', { company: item.answer.company })}</p> : null}
          {item.answer ? <p className="m-library__text">{item.answer.answer}</p> : null}
          {onSave ? (
            <div className="m-library__actions">
              <button type="button" className="m-button m-button--small" onClick={() => setDraft(item.answer?.answer ?? '')}>
                {t(item.answer ? 'library.edit' : 'interview.writeAnswer')}
              </button>
            </div>
          ) : null}
        </>
      )}
    </details>
  );
}

/** What they asked, on the sheet of a test or an interview. */
export function AskedList({ value, onChange }: { value: readonly Asked[]; onChange: (next: Asked[]) => void }) {
  const t = useMT();
  const ids = useId();
  const set = (at: number, change: Partial<Asked>) => onChange(value.map((a, i) => (i === at ? { ...a, ...change } : a)));
  return (
    <div className="m-sheet-stack">
      {value.map((a, i) => (
        <div key={i} className="m-library__item">
          <div className="m-field">
            <label className="m-label" htmlFor={`${ids}-q${i}`}>
              {t('interview.askedQuestion', { n: i + 1 })}
            </label>
            <input id={`${ids}-q${i}`} className="m-input" maxLength={300} value={a.question} onChange={(e) => set(i, { question: e.target.value })} />
          </div>
          <div className="m-field">
            <label className="m-label" htmlFor={`${ids}-n${i}`}>
              {t('interview.askedNote')}
            </label>
            <textarea id={`${ids}-n${i}`} className="m-input m-textarea" rows={2} maxLength={4000} value={a.note} onChange={(e) => set(i, { note: e.target.value })} />
          </div>
          <div className="m-library__actions">
            <button type="button" className="m-button m-button--small" onClick={() => onChange(value.filter((_, n) => n !== i))}>
              {t('interview.askedRemove')}
            </button>
          </div>
        </div>
      ))}
      <button type="button" className="m-button m-button--wide" disabled={value.length >= ASKED_MAX} onClick={() => onChange([...value, { question: '', note: '' }])}>
        <Icon name="plus-lg" />
        <span>{t('interview.askedAdd')}</span>
      </button>
      <AskedPaste value={value} onChange={onChange} classes={{ box: 'm-library__item', label: 'm-label', input: 'm-input m-textarea', button: 'm-button m-button--small', note: 'm-help' }} />
    </div>
  );
}
