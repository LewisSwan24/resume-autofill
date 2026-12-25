// The cover letter of one application, as on the computer: pick the sentences of the resume it tells of, change the draft,
// copy it, print it or save it as a Word file. Kept with the application, so a move between devices carries it.
import { useId, useMemo, useState } from 'react';
import { langOf } from '../../../../src/answers';
import { bestEvidence, draftLetter, evidenceIn, inResumeOrder, letterProblems, renderLetterDocx, renderLetterHtml, resumeOfRecord } from '../../../../src/letters';
import type { Profile } from '../../../../src/schema';
import { resumeFullName } from '../../../../src/templates';
import { LETTER_MAX } from '../../../../src/tracker/schema';
import { Notice } from '../dialogs';
import { Icon } from '../Icon';
import { Shorten } from '../../../../src/ui/Shorten';
import { WritingHints } from '../../../../src/ui/WritingHints';
import { useMT } from '../i18n';
import { printResumeOffline } from '../native/printBridge';
import type { SaveDocument } from '../settings/ExportSheet';
import type { AppState, ApplicationRecord } from '../store/appStateStore';
import type { ToastMessage } from '../ui';
import { localDate } from './model/dates';
import { setLetter } from './model/records';

export interface LetterSectionProps {
  record: ApplicationRecord;
  records: readonly ApplicationRecord[];
  profile: Profile;
  save: (change: (s: AppState) => AppState) => Promise<boolean>;
  saveDocument?: SaveDocument | undefined;
  showToast: (toast: Omit<ToastMessage, 'id'>) => void;
  now: () => number;
  timeZone: string;
}

export function LetterSection(props: LetterSectionProps) {
  const t = useMT();
  const [opened, setOpened] = useState(false);
  return (
    <details className="rt-section" onToggle={(e) => e.currentTarget.open && setOpened(true)}>
      <summary className="rt-section__title">{t('letter.title')}</summary>
      {opened ? <Body {...props} /> : null}
    </details>
  );
}

const SHOWN = 6;
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

function Body({ record, records, profile, save, saveDocument, showToast, now, timeZone }: LetterSectionProps) {
  const t = useMT();
  const ids = useId();
  const stored = record.letter;
  const [resumeId, setResumeId] = useState(stored?.resumeId);
  const resume = useMemo(() => resumeOfRecord(profile, record, resumeId), [profile, record, resumeId]);
  const [to, setTo] = useState(stored?.to ?? '');
  const [text, setText] = useState(stored?.text ?? '');
  const [picking, setPicking] = useState(!stored);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const evidence = useMemo(() => (resume ? evidenceIn(resume, `${record.position}\n${record.job?.text ?? ''}`) : []), [resume, record.position, record.job?.text]);
  const [chosen, setChosen] = useState<ReadonlySet<string> | null>(null);
  const picked = chosen ?? new Set(bestEvidence(evidence).map((e) => e.id));
  if (!resume) return <p className="rt-muted">{t('letter.noResume')}</p>;
  const zh = langOf(resume) === 'zh';

  const keep = (next: string) => {
    const at = now();
    void save((s) => setLetter(s, record.id, next.trim() ? { text: next.slice(0, LETTER_MAX), to: to.trim().slice(0, 80), resumeId: resume.id, updatedAt: at } : null, at));
  };
  const write = () => {
    const before = text;
    const made = draftLetter({
      resume,
      company: record.company,
      position: record.position,
      to,
      chosen: evidence.filter((e) => picked.has(e.id)).sort(inResumeOrder),
      templates: profile.settings.answerTemplates?.[langOf(resume)],
      today: localDate(now(), timeZone),
    });
    setText(made);
    keep(made);
    setPicking(false);
    if (before.trim() && before !== made) {
      showToast({
        text: t('letter.replaced'),
        action: {
          label: t('options.undo'),
          onClick: () => {
            setText(before);
            keep(before);
          },
        },
      });
    }
  };
  const name = [resumeFullName(resume), record.company, zh ? '求职信' : 'cover-letter']
    .map((p) => p.trim().replace(/[\\/:*?"<>|\s]+/g, '_'))
    .filter(Boolean)
    .join('-');
  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    try {
      await task();
    } catch {
      showToast({ text: t('letter.docxFailed') });
    } finally {
      setBusy(false);
    }
  };
  const docx = () =>
    run(async () => {
      if (!saveDocument) return;
      if ((await saveDocument({ name: `${name}.docx`, mimeType: DOCX, bytes: await renderLetterDocx(resume, text) })) === 'saved') showToast({ text: t('m.export.done') });
    });
  const print = () =>
    run(async () => {
      if (!(await printResumeOffline(renderLetterHtml(resume, text), name))) showToast({ text: t('m.tpl.printUnsupported') });
    });
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => showToast({ text: t('library.copied') }),
      () => showToast({ text: t('library.copyFailed') }),
    );
  const problems = letterProblems(text, record.company, records.filter((r) => r.id !== record.id && !r.companyGuessed).map((r) => r.company));

  if (picking) {
    return (
      <div className="m-sheet-stack">
        <div className="m-field">
          <label className="m-label" htmlFor={`${ids}-resume`}>
            {t('letter.resume')}
          </label>
          <select
            id={`${ids}-resume`}
            className="m-input"
            value={resume.id}
            onChange={(e) => {
              setResumeId(e.target.value);
              setChosen(null);
            }}
          >
            {profile.resumes.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title || '—'}
              </option>
            ))}
          </select>
        </div>
        <div className="m-field">
          <label className="m-label" htmlFor={`${ids}-to`}>
            {t('letter.to')}
          </label>
          <input id={`${ids}-to`} className="m-input" maxLength={80} value={to} aria-describedby={`${ids}-to-help`} onChange={(e) => setTo(e.target.value)} />
          <p id={`${ids}-to-help`} className="m-help">
            {t('letter.toHelp')}
          </p>
        </div>
        {evidence.length === 0 ? (
          <p className="rt-muted">{t('letter.nothingToTell')}</p>
        ) : (
          <fieldset className="rt-letter">
            <legend className="m-label">{t(record.job?.text ? 'letter.pick' : 'letter.pickNoJob')}</legend>
            {(all ? evidence : evidence.slice(0, SHOWN)).map((e) => (
              <label key={e.id} className="m-check">
                <input
                  type="checkbox"
                  checked={picked.has(e.id)}
                  onChange={(event) => {
                    const next = new Set(picked);
                    if (event.target.checked) next.add(e.id);
                    else next.delete(e.id);
                    setChosen(next);
                  }}
                />
                <span>
                  {e.text}
                  <span className="rt-letter__from">{[e.where, e.uses.length > 0 ? t('letter.uses', { list: e.uses.join(', ') }) : ''].filter(Boolean).join(' · ')}</span>
                </span>
              </label>
            ))}
            {!all && evidence.length > SHOWN ? (
              <button type="button" className="m-button m-button--small" onClick={() => setAll(true)}>
                {t('letter.showAll', { n: evidence.length - SHOWN })}
              </button>
            ) : null}
          </fieldset>
        )}
        <button type="button" className="m-button m-button--primary m-button--wide" onClick={write}>
          {t(text.trim() ? 'letter.writeAgain' : 'letter.write')}
        </button>
        {text.trim() ? (
          <button type="button" className="m-button m-button--wide" onClick={() => setPicking(false)}>
            {t('common.cancel')}
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="m-sheet-stack">
      <div className="m-field">
        <label className="m-label" htmlFor={`${ids}-text`}>
          {t('letter.text')}
        </label>
        <textarea
          id={`${ids}-text`}
          className="m-input m-textarea rt-job__text"
          rows={14}
          maxLength={LETTER_MAX}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => text !== (stored?.text ?? '') && keep(text)}
        />
        <p className="m-help">{t('letter.length', { n: zh ? [...text.replace(/\s/g, '')].length : (text.match(/\S+/g)?.length ?? 0) })}</p>
      </div>
      <Shorten text={text} question="" classes={{ box: 'm-library__item', label: 'm-label', input: 'm-input', button: 'm-button m-button--small', note: 'm-help', row: 'm-library__actions', choice: 'm-check' }} onText={(next) => { setText(next); keep(next); }} />
      <WritingHints className="m-help" text={text} resumes={[resume]} />
      {problems.map((p) => (
        <Notice key={p.kind + p.word} tone="warning">
          {t(`letter.problem.${p.kind}`, { word: p.word })}
        </Notice>
      ))}
      <div className="m-actions">
        <button type="button" className="m-action" disabled={!text.trim()} onClick={() => void copy()}>
          <Icon name="copy" />
          <span>{t('letter.copy')}</span>
        </button>
        {saveDocument ? (
          <button type="button" className="m-action" disabled={busy || !text.trim()} onClick={() => void docx()}>
            <Icon name="file-earmark-word" />
            <span>{t('m.tpl.exportDocx')}</span>
          </button>
        ) : null}
        <button type="button" className="m-action" disabled={busy || !text.trim()} onClick={() => void print()}>
          <Icon name="file-earmark-pdf" />
          <span>{t('m.tpl.printPdf')}</span>
        </button>
        <button type="button" className="m-action" onClick={() => setPicking(true)}>
          <Icon name="arrow-clockwise" />
          <span>{t('letter.startOver')}</span>
        </button>
      </div>
    </div>
  );
}
