// "Look it over before I send it": the boxes still empty, refused, or holding something that should not go to this
// employer. Run when asked, again as often as wanted; each line leads to its box. Shared by the side panel and the phone.
import { useState } from 'react';
import { ownClashes, type OwnClash } from '../answers/ownClashes';
import { problemsOf, type CheckedBox, type FoundProblem } from '../answers/pageCheck';
import { otherVersion, type FileSlip } from '../editor/fileCheck';
import type { FieldReport } from '../engine/types';
import { useLanguage, useT } from '../i18n';
import { answersVsJob, type AnswerClash, type JobCheck, type JobSaid } from '../tailor/answersVsJob';
import { askedText } from './conditionText';
import { slipText } from './FileCheck';
import type { Resume } from '../schema';
import { wallClock } from '../tracker/events';
import type { ApplicationRecord } from '../tracker/schema';

interface Props {
  /** Null when the page did not answer. */
  check: () => Promise<(CheckedBox & { frameId: number })[] | null>;
  /** False when the box is gone. */
  focus: (frameId: number, id: string) => Promise<boolean>;
  resume: Resume | null;
  /** The words of the resume file that goes with it. Null when there is none, or it cannot be read. */
  fileText?: (fileId: string) => Promise<string | null>;
  /** What the job itself asks for, where it was kept, and the answers to set beside it. */
  job?: { name: string; job: JobSaid } | null;
  fields?: readonly FieldReport[];
  read?: (fields: readonly { frameId: number; fieldId: string }[]) => Promise<{ frameId: number; fieldId: string; value: string }[] | null>;
  show?: (field: FieldReport) => void;
  company: string;
  records: readonly ApplicationRecord[];
  classes: { box: string; title: string; note: string; list: string; link: string; button: string; row: string };
  onSay: (text: string) => void;
}

export function SendCheck({ check, focus, resume, fileText, job = null, fields = [], read, show, company, records, classes: c, onSay }: Props) {
  const t = useT();
  const [found, setFound] = useState<FoundProblem[] | null>(null);
  const [slips, setSlips] = useState<FileSlip[]>([]);
  const [beside, setBeside] = useState<JobCheck | null>(null);
  const [own, setOwn] = useState<OwnClash[]>([]);
  const [busy, setBusy] = useState(false);
  const language = useLanguage();

  const look = async () => {
    setBusy(true);
    const fileId = resume?.attachments.resumeFileId;
    const keyed = fields.filter((f) => f.fieldKey && !f.fieldId.startsWith('section:')).map((f) => ({ frameId: f.frameId ?? 0, fieldId: f.fieldId }));
    const [boxes, text, values] = await Promise.all([
      check().catch(() => null),
      fileId && fileText ? fileText(fileId).catch(() => null) : null,
      read && keyed.length > 0 ? read(keyed).catch(() => null) : null,
    ]);
    setBusy(false);
    if (!Array.isArray(boxes)) return onSay(t('sendcheck.failed'));
    setBeside(values && job && resume ? answersVsJob(fields, values, job.job, resume, wallClock().slice(0, 10)) : null);
    setOwn(values ? ownClashes(fields, values, wallClock().slice(0, 10)) : []);
    setSlips(text && resume ? otherVersion(text, resume) : []);
    setFound(problemsOf({ boxes, resume, company, companies: records.map((r) => r.company).filter(Boolean) }));
  };
  const clash = (x: AnswerClash): string => {
    if (x.kind === 'condition') {
      // The page's own sentence says it better than a yes or a no could.
      const asks = x.condition.kind === 'arrangement' || x.condition.kind === 'sponsorship' || x.condition.kind === 'workRights' ? x.condition.said : askedText(x.condition, t, language);
      return t('jobcheck.asks', { asked: asks.length > 90 ? `${asks.slice(0, 90)}…` : asks, now: x.now });
    }
    return t(x.kind === 'city' ? 'jobcheck.city' : x.kind === 'payAbove' ? 'jobcheck.payAbove' : 'jobcheck.payBelow', { asked: x.asked, now: x.now });
  };
  const go = (f: FoundProblem) =>
    void focus(f.frameId, f.id).then(
      (ok) => (ok ? undefined : onSay(t('sendcheck.gone'))),
      () => onSay(t('sendcheck.gone')),
    );

  const say = ({ problem: p }: FoundProblem): string => {
    switch (p.kind) {
      case 'empty':
        return t('sendcheck.empty');
      case 'refused':
        return p.said ? t('sendcheck.refusedSaid', { said: p.said }) : t('sendcheck.refused');
      case 'blank':
        return t('sendcheck.blank', { text: p.text });
      case 'differs':
        return t('sendcheck.differs', { own: p.own });
      case 'writing':
        return p.finding.kind === 'otherCompany'
          ? t('check.otherCompany', { name: p.finding.name })
          : p.finding.kind === 'tooLong'
            ? t(p.finding.unit === 'words' ? 'check.tooLongWords' : 'check.tooLong', { n: p.finding.n, max: p.finding.max })
            : '';
    }
  };

  return (
    <section className={c.box} aria-label={t('sendcheck.title')}>
      {found === null ? <p className={c.note}>{t('sendcheck.lead')}</p> : null}
      {found?.length === 0 && !beside?.clashes.length && own.length === 0 ? (
        <p className={c.note} role="status">
          {t('sendcheck.none')}
        </p>
      ) : null}
      {found && found.length > 0 ? (
        <>
          <p className={c.title} role="status">
            {t('sendcheck.found', { n: found.length })}
          </p>
          <ul className={c.list}>
            {found.map((f, i) => (
              <li key={`${f.frameId}:${f.id}:${f.problem.kind}:${i}`}>
                <button type="button" className={c.link} onClick={() => go(f)}>
                  {f.label || t('sendcheck.unnamed')}
                </button>
                <span className={c.note}> {say(f)}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {found && own.length > 0 ? (
        <>
          <p className={c.title} role="status">
            {t('ownclash.found', { n: own.length })}
          </p>
          <ul className={c.list}>
            {own.map((x, i) => (
              <li key={`${x.kind}:${i}`}>
                {show ? (
                  <button type="button" className={c.link} onClick={() => show(x.field)}>
                    {x.label}
                  </button>
                ) : (
                  <strong>{x.label}</strong>
                )}
                <span className={c.note} style={{ overflowWrap: 'anywhere' }}>
                  {' '}
                  {t(`ownclash.${x.kind}`, { now: x.now, other: x.other?.label ?? '', said: x.other?.now ?? '' })}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {found && beside && job ? (
        <>
          <p className={beside.clashes.length > 0 ? c.title : c.note} role="status">
            {beside.clashes.length > 0
              ? t('jobcheck.found', { name: job.name, n: beside.clashes.length })
              : t(beside.looked > 0 ? 'jobcheck.fine' : 'jobcheck.nothing', { name: job.name, n: beside.looked })}
          </p>
          {beside.clashes.length > 0 ? (
            <ul className={c.list}>
              {beside.clashes.map((x) => (
                <li key={`${x.id}:${x.kind}`}>
                  {show ? (
                    <button type="button" className={c.link} onClick={() => show(x.field)}>
                      {x.label}
                    </button>
                  ) : (
                    <strong>{x.label}</strong>
                  )}
                  <span className={c.note} style={{ overflowWrap: 'anywhere' }}>
                    {' '}
                    {clash(x)}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : null}
      {found && slips.length > 0 ? (
        <>
          <p className={c.title} role="status">
            {t('sendcheck.file')}
          </p>
          <ul className={c.list}>
            {slips.map((s, i) => (
              <li key={`${s.kind}-${i}`}>
                <span className={c.note}>{slipText(s, t)}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <div className={c.row}>
        <button type="button" className={c.button} disabled={busy} onClick={() => void look()}>
          {t(found === null ? 'sendcheck.start' : 'sendcheck.again')}
        </button>
      </div>
    </section>
  );
}
