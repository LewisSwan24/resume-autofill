// The selection criteria of a post, one answer to each, saved in the answer library and out as a Word file. Shown only
// for a job whose text lists criteria. Shared by the extension and the phone app.
import { useId, useMemo, useState } from 'react';
import { lengthOf } from '../answers/limit';
import { langOf } from '../answers/draft';
import { useT } from '../i18n';
import { resumeOfRecord } from '../letters';
import { criteriaRows, criteriaText, readCriteria, type CriterionRow } from '../letters/criteria';
import { renderCriteriaDocx } from '../letters/criteriaDoc';
import { bestEvidence, evidenceIn } from '../letters/evidence';
import { ANSWER_MAX, keepAnswer, usedAnswer, type SavedAnswer } from '../library';
import type { Profile, Resume } from '../schema';
import type { ApplicationRecord } from '../tracker/schema';
import { StoryBuilder } from './StoryBuilder';

export interface CriteriaClasses {
  box: string;
  title: string;
  label: string;
  input: string;
  textarea: string;
  button: string;
  note: string;
  row: string;
}

interface Props {
  record: ApplicationRecord;
  profile: Profile;
  onLibrary: (next: SavedAnswer[]) => void;
  /** False when the person changed their mind. */
  save: (bytes: Uint8Array, name: string) => Promise<boolean>;
  classes: CriteriaClasses;
  onSay: (text: string) => void;
}

/** Whether the job's text lists criteria at all, for the section around this one. */
export const hasCriteria = (record: ApplicationRecord): boolean => readCriteria(record.job?.text ?? '') !== null;

function Criterion({ row, n, resume, max, unit, classes: c, onSave }: { row: CriterionRow; n: number; resume: Resume | null; max: number | null; unit: 'words' | 'chars'; classes: CriteriaClasses; onSave: (answer: string, from: SavedAnswer | null) => void }) {
  const t = useT();
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [from, setFrom] = useState<SavedAnswer | null>(null);
  const evidence = useMemo(() => (draft !== null && resume ? bestEvidence(evidenceIn(resume, row.text), 3).filter((e) => e.uses.length > 0) : []), [draft === null, resume, row.text]); // eslint-disable-line react-hooks/exhaustive-deps
  const text = draft ?? row.own?.answer ?? '';
  const length = lengthOf(text, unit);
  const over = max !== null && length > max;
  return (
    <li>
      <p className={c.label} id={`${id}-c`}>
        {n}. {row.text}
        {row.desirable ? ` ${t('criteria.desirable')}` : ''}
      </p>
      {draft === null ? (
        <>
          {row.own ? <p className={c.note}>{row.own.answer.length > 160 ? `${row.own.answer.slice(0, 160)}…` : row.own.answer}</p> : null}
          {row.own && max !== null ? <p className={c.note}>{t(unit === 'words' ? (over ? 'criteria.overWords' : 'criteria.words') : over ? 'criteria.overChars' : 'criteria.chars', { n: length, max })}</p> : null}
          <div className={c.row}>
            <button type="button" className={c.button} onClick={() => setDraft(row.own?.answer ?? '')}>
              {t(row.own ? 'library.edit' : 'interview.writeAnswer')}
            </button>
          </div>
        </>
      ) : (
        <form
          className={c.box}
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.trim()) onSave(draft, from);
            setDraft(null);
            setFrom(null);
          }}
        >
          {evidence.length > 0 ? (
            <div className={c.note}>
              {t('criteria.evidence')}
              <ul>
                {evidence.map((e) => (
                  <li key={e.id}>
                    {[e.where, e.role].filter(Boolean).join(' · ')} {e.text}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {row.alike.map(({ answer }) => (
            <div key={answer.id} className={c.row}>
              <button
                type="button"
                className={c.button}
                onClick={() => {
                  setDraft(answer.answer);
                  setFrom(answer);
                }}
              >
                {t('criteria.startFrom')}
              </button>
              <span className={c.note}>
                {answer.question.slice(0, 80)}
                {answer.company ? ` · ${answer.company}` : ''}
              </span>
            </div>
          ))}
          <textarea autoFocus aria-labelledby={`${id}-c`} className={c.textarea} rows={9} maxLength={ANSWER_MAX} value={draft} onChange={(e) => setDraft(e.target.value)} />
          <p className={c.note} role={over ? 'status' : undefined}>
            {max === null
              ? t(unit === 'words' ? 'criteria.onlyWords' : 'criteria.onlyChars', { n: length })
              : t(unit === 'words' ? (over ? 'criteria.overWords' : 'criteria.words') : over ? 'criteria.overChars' : 'criteria.chars', { n: length, max })}
          </p>
          <StoryBuilder always question={row.text} text={draft} resumes={resume ? [resume] : []} classes={{ box: c.box, title: c.title, label: c.label, input: c.input, button: c.button, note: c.note, row: c.row }} onText={(answer) => setDraft(answer.slice(0, ANSWER_MAX))} />
          <div className={c.row}>
            <button type="submit" className={c.button} disabled={!draft.trim()}>
              {t('library.save')}
            </button>
            <button type="button" className={c.button} onClick={() => setDraft(null)}>
              {t('common.cancel')}
            </button>
          </div>
        </form>
      )}
    </li>
  );
}

export function CriteriaCard({ record, profile, onLibrary, save, classes: c, onSay }: Props) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const library = useMemo(() => profile.answerLibrary ?? [], [profile.answerLibrary]);
  const asked = useMemo(() => readCriteria(record.job?.text ?? ''), [record.job?.text]);
  const rows = useMemo(() => (asked ? criteriaRows(asked, library, record.company) : []), [asked, library, record.company]);
  const resume = useMemo(() => resumeOfRecord(profile, record, record.letter?.resumeId), [profile, record]);
  if (!asked) return null;
  const done = rows.filter((r) => r.own).length;
  const unit = asked.each?.unit ?? (resume && langOf(resume) === 'zh' ? 'chars' : 'words');

  const word = async () => {
    if (!resume) return;
    setBusy(true);
    try {
      const job = [record.position, record.company].filter(Boolean).join(', ');
      const bytes = await renderCriteriaDocx(resume, t('criteria.title'), job, rows);
      const name = [t('criteria.title'), record.company].filter(Boolean).join('-').replace(/[\\/:*?"<>|\s]+/g, '_');
      if (await save(bytes, `${name}.docx`)) onSay(t('criteria.saved'));
    } catch {
      onSay(t('pack.failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={c.box} aria-label={t('criteria.title')}>
      <p className={c.note}>{t('criteria.lead', { done, all: rows.length })}</p>
      <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 16 }}>
        {rows.map((row, i) => (
          <Criterion
            key={row.text}
            row={row}
            n={i + 1}
            resume={resume}
            max={asked.each?.max ?? null}
            unit={unit}
            classes={c}
            onSave={(answer, from) => {
              const kept = keepAnswer(library, { question: row.text, answer, company: record.company, tags: [t('criteria.tag')] });
              onLibrary(from ? usedAnswer(kept, from.id) : kept);
            }}
          />
        ))}
      </ol>
      {done > 0 ? (
        <div className={c.row}>
          <button type="button" className={c.button} disabled={busy || !resume} onClick={() => void word()}>
            {t('criteria.word')}
          </button>
          <button type="button" className={c.button} onClick={() => void navigator.clipboard.writeText(criteriaText(rows)).then(() => onSay(t('library.copied')), () => onSay(t('library.copyFailed')))}>
            {t('criteria.copy')}
          </button>
        </div>
      ) : null}
    </section>
  );
}
