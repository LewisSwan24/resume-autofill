// The job's hard conditions beside the resume, and the papers it wants. What does not match comes first; what does is
// folded away. It never says whether to apply. Shared by the extension and the phone app.
import { useMemo, useState } from 'react';
import { enumLabel } from '../editor/enumLabels';
import { useLanguage, useT } from '../i18n';
import type { Resume } from '../schema';
import { getByPath } from '../editor/mutations';
import { answerableAt, type AnswerValue, type Answerable } from '../tailor/answerAsked';
import { conditionsOf, papersOf, type Condition } from '../tailor/conditions';
import { askedText, dayList } from './conditionText';
import { JobWarnings } from './JobWarnings';

interface Props {
  text: string;
  /** With what it inherits. */
  resume: Resume;
  /** Local day, YYYY-MM-DD. */
  today: string;
  classes: { box?: string; label?: string; button: string; note?: string; row?: string; list?: string; input?: string };
  /** Puts the papers still missing on the application's list. Absent while there is no application. */
  onTasks?: ((words: string[]) => void) | undefined;
  /** Writes one answer into the resume. Absent where there is no resume to write to. */
  onAnswer?: ((resumeId: string, path: string, value: AnswerValue) => void) | undefined;
}

/** The conditions, with what is worth stopping at in the same text above them. */
export function JobAsks(props: Props) {
  return (
    <>
      <JobWarnings text={props.text} classes={props.classes} />
      <Conditions {...props} />
    </>
  );
}

function Conditions({ text, resume, today, classes, onTasks, onAnswer }: Props) {
  const t = useT();
  const language = useLanguage();
  const conditions = useMemo(() => conditionsOf(text, resume, today), [text, resume, today]);
  // An answer given here stays open to change while the card is on screen.
  const [answered, setAnswered] = useState<readonly string[]>([]);
  const papers = useMemo(() => papersOf(text, resume), [text, resume]);
  if (conditions.length === 0 && papers.length === 0) return null;

  const length = (months: number) => (months >= 12 ? t('asks.years', { n: Math.round((months / 12) * 10) / 10 }) : t('asks.months', { n: months }));
  const asked = (c: Condition): string => askedText(c, t, language);
  const has = (c: Condition): string => {
    if (!c.has) return t('asks.notSaid');
    switch (c.kind) {
      case 'degree':
        return enumLabel('degree', c.has, language);
      case 'party':
        return enumLabel('politicalStatus', c.has, language);
      case 'workRights':
        return enumLabel('workRightsStatus', c.has, language);
      case 'years': {
        const [jobs = 0, internships = 0] = c.has.split('+').map(Number);
        return [jobs > 0 || internships === 0 ? length(jobs) : '', internships > 0 ? t('asks.internships', { length: length(internships) }) : ''].filter(Boolean).join(' + ');
      }
      case 'school':
        return enumLabel('schoolType', c.has, language);
      case 'days':
        return t('asks.daysHas', { n: c.has });
      case 'length':
        return length(Number(c.has));
      case 'language':
        return enumLabel('proficiency', c.has, language);
      case 'clearance':
        return enumLabel('securityClearance', c.has, language);
      case 'sponsorship':
        return c.has === 'yes' ? t('asks.needsSponsor') : c.has === 'no' ? t('asks.noSponsor') : enumLabel('workRightsStatus', c.has, language);
      case 'when':
        return c.has ? dayList(c.has, language) : t('asks.noDays');
      case 'arrangement':
      case 'certificate':
        return c.has === 'yes' ? t('asks.yes') : c.has === 'no' ? t('asks.no') : c.has;
      default:
        return c.has;
    }
  };
  const answer = (at: Answerable, value: AnswerValue) => {
    setAnswered((prev) => (prev.includes(at.path) ? prev : [...prev, at.path]));
    onAnswer?.(resume.id, at.path, value);
  };
  /** Buttons for what the resume does not say, and for what was just said here. */
  const answers = (c: Condition) => {
    const at = onAnswer ? answerableAt(c) : null;
    if (!at) return null;
    const own = getByPath(resume, at.path);
    if (own !== null && own !== undefined && !answered.includes(at.path)) return null;
    // "No sponsorship" is answered by whether the applicant needs it.
    const label = c.kind === 'sponsorship' ? t('options.field.requiresSponsorship') : asked(c);
    return (
      <div className={classes.row} role="group" aria-label={label}>
        {c.kind === 'sponsorship' ? <span className={classes.note}>{label}</span> : null}
        {at.type === 'bool' ? (
          [true, false].map((value) => (
            <button key={String(value)} type="button" className={classes.button} aria-pressed={own === value} onClick={() => answer(at, own === value ? null : value)}>
              {t(value ? 'asks.yes' : 'asks.no')}
            </button>
          ))
        ) : (
          <input
            className={classes.input}
            type="number"
            inputMode="numeric"
            min={1}
            max={at.max}
            style={{ width: '6em' }}
            aria-label={t(c.kind === 'days' ? 'options.field.internshipDaysPerWeek' : 'options.field.internshipMonths')}
            defaultValue={typeof own === 'number' ? own : ''}
            onBlur={(e) => {
              const n = Number(e.currentTarget.value);
              const value = e.currentTarget.value.trim() !== '' && Number.isInteger(n) && n >= 1 && n <= at.max ? n : null;
              if (value !== (own ?? null)) answer(at, value);
            }}
          />
        )}
      </div>
    );
  };
  const line = (c: Condition) => (
    <li key={`${c.kind}:${c.asked}`} title={c.said}>
      <strong>{asked(c)}</strong>
      {c.soft ? ` ${t('asks.soft')}` : ''}
      <span className={classes.note}>
        {' '}
        {t('asks.resume')} {has(c)}
      </span>
      {answers(c)}
    </li>
  );
  const open = conditions.filter((c) => c.state !== 'met').sort((a, b) => Number(a.soft) - Number(b.soft) || Number(b.state === 'short') - Number(a.state === 'short'));
  const met = conditions.filter((c) => c.state === 'met');
  const missing = papers.filter((p) => !p.ready);

  return (
    <div className={classes.box}>
      {open.length > 0 ? (
        <>
          <p className={classes.label}>{t('asks.look')}</p>
          <ul className={classes.list}>{open.map(line)}</ul>
        </>
      ) : null}
      {met.length > 0 ? (
        <details>
          <summary className={classes.note}>{t('asks.met', { n: met.length })}</summary>
          <ul className={classes.list}>{met.map(line)}</ul>
        </details>
      ) : null}
      {papers.length > 0 ? (
        <>
          <p className={classes.label}>{t('asks.papers')}</p>
          <ul className={classes.list}>
            {papers.map((p) => (
              <li key={p.id} title={p.said}>
                {t(`asks.paper.${p.id}`)} <span className={classes.note}>{t(p.ready ? 'asks.ready' : 'asks.toGet')}</span>
              </li>
            ))}
          </ul>
          {onTasks && missing.length > 0 ? (
            <div className={classes.row}>
              <button type="button" className={classes.button} onClick={() => onTasks(missing.map((p) => t(`asks.paper.${p.id}`)))}>
                {t('asks.addTasks')}
              </button>
            </div>
          ) : null}
        </>
      ) : null}
      <p className={classes.note}>{t('asks.note')}</p>
    </div>
  );
}
