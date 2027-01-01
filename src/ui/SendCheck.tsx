// "Look it over before I send it": the boxes still empty, refused, or holding something that should not go to this
// employer. Run when asked, again as often as wanted; each line leads to its box. Shared by the side panel and the phone.
import { useState } from 'react';
import { problemsOf, type CheckedBox, type FoundProblem } from '../answers/pageCheck';
import { otherVersion, type FileSlip } from '../editor/fileCheck';
import { useT } from '../i18n';
import { slipText } from './FileCheck';
import type { Resume } from '../schema';
import type { ApplicationRecord } from '../tracker/schema';

interface Props {
  /** Null when the page did not answer. */
  check: () => Promise<(CheckedBox & { frameId: number })[] | null>;
  /** False when the box is gone. */
  focus: (frameId: number, id: string) => Promise<boolean>;
  resume: Resume | null;
  /** The words of the resume file that goes with it. Null when there is none, or it cannot be read. */
  fileText?: (fileId: string) => Promise<string | null>;
  company: string;
  records: readonly ApplicationRecord[];
  classes: { box: string; title: string; note: string; list: string; link: string; button: string; row: string };
  onSay: (text: string) => void;
}

export function SendCheck({ check, focus, resume, fileText, company, records, classes: c, onSay }: Props) {
  const t = useT();
  const [found, setFound] = useState<FoundProblem[] | null>(null);
  const [slips, setSlips] = useState<FileSlip[]>([]);
  const [busy, setBusy] = useState(false);

  const look = async () => {
    setBusy(true);
    const fileId = resume?.attachments.resumeFileId;
    const [boxes, text] = await Promise.all([check().catch(() => null), fileId && fileText ? fileText(fileId).catch(() => null) : null]);
    setBusy(false);
    if (!Array.isArray(boxes)) return onSay(t('sendcheck.failed'));
    setSlips(text && resume ? otherVersion(text, resume) : []);
    setFound(problemsOf({ boxes, resume, company, companies: records.map((r) => r.company).filter(Boolean) }));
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
      {found?.length === 0 ? (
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
