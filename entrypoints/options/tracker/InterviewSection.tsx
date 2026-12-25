// Getting ready for an interview: what the job wants and where the resume has it, the experiences to tell, and an answer
// to each common question, written here once and kept in the answer library.
import { useMemo, useState } from 'react';
import { useLanguage, useT } from '../../../src/i18n';
import { interviewSheet, renderSheetHtml, type CommonQuestion } from '../../../src/interview';
import { keepAnswer, topicOf, ANSWER_MAX, type SavedAnswer } from '../../../src/library';
import type { Profile, Resume } from '../../../src/schema';
import { EndingLessons } from '../../../src/ui/EndingLessons';
import { SpokenIntro } from '../../../src/ui/SpokenIntro';
import { StoryBuilder } from '../../../src/ui/StoryBuilder';
import { AskedPaste } from '../../../src/ui/AskedPaste';
import { wallClock, type ApplicationRecord, type PracticeMark } from '../../../src/tracker';
import { printHtml } from '../output';
import { Badge, Button, Field, Input, Textarea } from '../ui/controls';
import { formatDay } from './labels';
import { PracticeCard } from './PracticeCard';
import { resumeOfRecord } from '../../../src/letters';

interface Props {
  record: ApplicationRecord;
  all: readonly ApplicationRecord[];
  profile: Profile;
  onLibrary: (next: SavedAnswer[]) => void;
  onPractice: (next: PracticeMark[]) => void;
}

function QuestionRow({ item, company, resume, jobText = '', onSave }: { item: CommonQuestion; company: string; resume: Resume | null; jobText?: string; onSave: (answer: string, forCompany: boolean) => void }) {
  const t = useT();
  const [draft, setDraft] = useState<string | null>(null);
  /** 为什么想加入我们公司 has an answer of its own for each company. */
  const forCompany = item.topic === 'whyUs' && company !== '';
  return (
    <li className="raf-answer">
      <div className="raf-answer__head">
        <h5 className="raf-answer__question">{item.question}</h5>
        {draft === null ? (
          <Button icon={item.answer ? 'pencil' : 'plus-lg'} onClick={() => setDraft(item.answer?.answer ?? '')}>
            {t(item.answer ? 'library.edit' : 'interview.writeAnswer')}
          </Button>
        ) : null}
      </div>
      {item.why ? <p className="raf-caption">{item.why}</p> : null}
      {draft !== null ? (
        <form
          className="raf-form-stack"
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.trim()) onSave(draft, forCompany);
            setDraft(null);
          }}
        >
          <Textarea autoFocus aria-label={item.question} rows={6} maxLength={ANSWER_MAX} value={draft} onChange={(e) => setDraft(e.target.value)} />
          {item.topic === 'introduction' && resume ? (
            <SpokenIntro resume={resume} jobText={jobText} today={wallClock().slice(0, 10)} text={draft} classes={{ box: 'raf-tracker-job', button: 'raf-btn', note: 'raf-field__help', row: 'raf-row', choice: 'raf-choice', check: 'raf-checkbox' }} onText={(answer) => setDraft(answer.slice(0, ANSWER_MAX))} />
          ) : null}
          <StoryBuilder question={item.question} text={draft} resumes={resume ? [resume] : []} classes={{ box: 'raf-tracker-job', label: 'raf-field__label', input: 'raf-input raf-textarea', button: 'raf-btn', note: 'raf-field__help', row: 'raf-row' }} onText={(answer) => setDraft(answer.slice(0, ANSWER_MAX))} />
          <div className="raf-row">
            <Button type="submit" variant="primary" disabled={!draft.trim()}>
              {t('library.save')}
            </Button>
            <Button onClick={() => setDraft(null)}>{t('common.cancel')}</Button>
            <span className="raf-caption">{t(forCompany ? 'interview.savedFor' : 'interview.savedForAll', { company })}</span>
          </div>
        </form>
      ) : item.answer ? (
        <>
          {item.otherCompany ? <p className="raf-caption">{t('library.otherCompany', { company: item.answer.company })}</p> : null}
          <p className="raf-answer__text">{item.answer.answer}</p>
        </>
      ) : null}
    </li>
  );
}

export function InterviewSection({ record, all, profile, onLibrary, onPractice }: Props) {
  const t = useT();
  const language = useLanguage();
  const library = useMemo(() => profile.answerLibrary ?? [], [profile.answerLibrary]);
  const today = wallClock().slice(0, 10);
  const resume = useMemo(() => resumeOfRecord(profile, record), [profile, record]);
  const sheet = useMemo(() => (resume ? interviewSheet({ record, all, resume, library, today }) : null), [record, all, resume, library, today]);
  if (!sheet) return <p className="raf-caption">{t('letter.noResume')}</p>;
  const gaps = sheet.wanted.filter((w) => w.at.length === 0);
  const covered = sheet.wanted.filter((w) => w.at.length > 0);
  const comma = language === 'zh' ? '、' : ', ';

  const saveAnswer = (item: CommonQuestion, answer: string, forCompany: boolean) => {
    const own = item.answer && !item.otherCompany ? item.answer : null;
    const question = own && topicOf(own.question) === item.topic ? own.question : item.question;
    onLibrary(keepAnswer(library, { question, answer, company: own ? own.company : forCompany ? record.company : '' }));
  };
  const print = () =>
    printHtml(
      renderSheetHtml(
        sheet,
        record,
        {
          title: t('interview.title'),
          when: t('tracker.event.date'),
          place: t('tracker.event.place'),
          job: t('options.tracker.position'),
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
        sheet.event ? formatDay(sheet.event.date, language) : '',
        [t('interview.toAsk.team'), t('interview.toAsk.first'), t('interview.toAsk.measure'), t('interview.toAsk.next')],
      ),
    );

  return (
    <div className="raf-form-stack">
      <div className="raf-row">
        <Button icon="file-earmark-text" onClick={print}>
          {t('interview.print')}
        </Button>
        <span className="raf-caption">{t('interview.fromResume', { title: resume?.title || '—' })}</span>
      </div>
      <EndingLessons record={record} records={all} classes={{ box: 'raf-tracker-job', title: 'raf-subheading', list: '', note: 'raf-caption' }} />
      {sheet.wanted.length === 0 ? (
        <p className="raf-caption">{t('interview.noJob')}</p>
      ) : (
        <section>
          <h5 className="raf-subheading">{t('interview.wanted')}</h5>
          <ul className="raf-interview-words">
            {covered.map((w) => (
              <li key={w.word}>
                <strong>{w.word}</strong> <span className="raf-caption">{w.at.join(comma)}</span>
              </li>
            ))}
          </ul>
          {gaps.length > 0 ? (
            <p className="raf-caption">
              {t('interview.gaps')} {gaps.map((g) => g.word).join(comma)}
            </p>
          ) : null}
        </section>
      )}
      {sheet.stories.length > 0 ? (
        <section>
          <h5 className="raf-subheading">{t('interview.stories')}</h5>
          <ul className="raf-answers">
            {sheet.stories.map((s) => (
              <li key={s.id} className="raf-answer">
                <strong>{s.title}</strong> <span className="raf-caption">{s.period}</span>
                {s.said.length > 0 ? (
                  <ul>
                    {s.said.map((x, i) => (
                      <li key={i}>{x}</li>
                    ))}
                  </ul>
                ) : null}
                {s.results.length > 0 ? (
                  <>
                    <span className="raf-caption">{t('interview.results')}</span>
                    <ul>
                      {s.results.map((x, i) => (
                        <li key={i}>{x}</li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p className="raf-caption">{t('interview.noResult')}</p>
                )}
                <div className="raf-answer__foot">
                  {s.uses.map((u) => (
                    <Badge key={u}>{u}</Badge>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {sheet.likely.length > 0 ? (
        <section>
          <h5 className="raf-subheading">{t('interview.likely')}</h5>
          <ul className="raf-answers">
            {sheet.likely.map((q) => (
              <QuestionRow key={q.question} item={q} company={record.company} resume={resume} onSave={(answer, own) => saveAnswer(q, answer, own)} />
            ))}
          </ul>
        </section>
      ) : null}
      <section>
        <h5 className="raf-subheading">{t('interview.questions')}</h5>
        <ul className="raf-answers">
          {sheet.questions.map((q) => (
            <QuestionRow key={q.topic} item={q} company={record.company} resume={resume} jobText={[record.position, record.job?.text ?? ''].join('\n')} onSave={(answer, own) => saveAnswer(q, answer, own)} />
          ))}
        </ul>
      </section>
      <PracticeCard sheet={sheet} marks={record.practice} onMarks={onPractice} />
      {sheet.asked.length > 0 ? (
        <section>
          <h5 className="raf-subheading">{t('interview.asked')}</h5>
          <ul>
            {sheet.asked.map((a, i) => (
              <li key={i}>
                {a.question} <span className="raf-caption">{a.company}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

/** What they asked, on an event's form: one line for the question, one box for what was said. */
export function AskedEditor({ value, onChange }: { value: readonly { question: string; note: string }[]; onChange: (next: { question: string; note: string }[]) => void }) {
  const t = useT();
  const set = (at: number, change: Partial<{ question: string; note: string }>) => onChange(value.map((a, i) => (i === at ? { ...a, ...change } : a)));
  return (
    <div className="raf-form-stack">
      {value.map((a, i) => (
        <div key={i} className="raf-asked">
          <Field label={t('interview.askedQuestion', { n: i + 1 })}>
            {(c) => <Input {...c} maxLength={300} value={a.question} onChange={(e) => set(i, { question: e.target.value })} />}
          </Field>
          <Field label={t('interview.askedNote')}>{(c) => <Textarea {...c} rows={2} maxLength={4000} value={a.note} onChange={(e) => set(i, { note: e.target.value })} />}</Field>
          <Button icon="trash" onClick={() => onChange(value.filter((_, n) => n !== i))}>
            {t('interview.askedRemove')}
          </Button>
        </div>
      ))}
      <div>
        <Button icon="plus-lg" disabled={value.length >= 30} onClick={() => onChange([...value, { question: '', note: '' }])}>
          {t('interview.askedAdd')}
        </Button>
      </div>
      <AskedPaste value={value} onChange={onChange} classes={{ box: 'raf-tracker-job', label: 'raf-field__label', input: 'raf-input raf-textarea', button: 'raf-btn', note: 'raf-field__help' }} />
    </div>
  );
}
