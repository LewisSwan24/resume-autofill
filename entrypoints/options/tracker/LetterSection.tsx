// The cover letter of one application. The applicant picks which of their own sentences it tells of, changes the draft as
// they like, and takes it as text, on paper or as a Word file. It is kept with the application.
import { useMemo, useState } from 'react';
import { useT } from '../../../src/i18n';
import { langOf } from '../../../src/answers';
import { bestEvidence, draftLetter, evidenceIn, inResumeOrder, letterProblems, renderLetterDocx, renderLetterHtml, resumeOfRecord } from '../../../src/letters';
import type { Profile } from '../../../src/schema';
import { resumeFullName } from '../../../src/templates';
import { LETTER_MAX, wallClock, type ApplicationPatch, type ApplicationRecord } from '../../../src/tracker';
import { Shorten } from '../../../src/ui/Shorten';
import { WritingHints } from '../../../src/ui/WritingHints';
import { DOCX_TYPE, fileNameOf, printHtml, saveBytes } from '../output';
import { Button, Checkbox, Field, Input, Notice, SelectInput, Textarea } from '../ui/controls';
import { useToast } from '../ui/Toast';

interface Props {
  record: ApplicationRecord;
  all: readonly ApplicationRecord[];
  profile: Profile;
  onPatch: (changes: ApplicationPatch) => void;
}

const SHOWN = 8;

export function LetterSection({ record, all, profile, onPatch }: Props) {
  const t = useT();
  const toast = useToast();
  const saved = record.letter;
  const [resumeId, setResumeId] = useState(saved?.resumeId);
  const resume = useMemo(() => resumeOfRecord(profile, record, resumeId), [profile, record, resumeId]);
  const [to, setTo] = useState(saved?.to ?? '');
  const [text, setText] = useState(saved?.text ?? '');
  const [picking, setPicking] = useState(!saved);
  const [showAll, setShowAll] = useState(false);
  const [exporting, setExporting] = useState(false);
  const evidence = useMemo(() => (resume ? evidenceIn(resume, `${record.position}\n${record.job?.text ?? ''}`) : []), [resume, record.position, record.job?.text]);
  const [chosen, setChosen] = useState<ReadonlySet<string> | null>(null);
  const picked = chosen ?? new Set(bestEvidence(evidence).map((e) => e.id));
  if (!resume) return <p className="raf-caption">{t('letter.noResume')}</p>;

  const keep = (next: string, address = to) =>
    onPatch({ letter: next.trim() ? { text: next.slice(0, LETTER_MAX), to: address.trim().slice(0, 80), resumeId: resume.id, updatedAt: Date.now() } : undefined });
  const write = () => {
    const before = text;
    const made = draftLetter({
      resume,
      company: record.company,
      position: record.position,
      to,
      // In the order of the resume, not of the match.
      chosen: evidence.filter((e) => picked.has(e.id)).sort(inResumeOrder),
      templates: profile.settings.answerTemplates?.[langOf(resume)],
      today: wallClock().slice(0, 10),
    });
    setText(made);
    keep(made);
    setPicking(false);
    if (before.trim() && before !== made) {
      toast.push({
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
  const problems = letterProblems(text, record.company, all.filter((r) => r.id !== record.id && !r.companyGuessed).map((r) => r.company));
  const name = fileNameOf(resumeFullName(resume), record.company, langOf(resume) === 'zh' ? '求职信' : 'cover-letter');
  const docx = async () => {
    setExporting(true);
    try {
      saveBytes(await renderLetterDocx(resume, text), `${name}.docx`, DOCX_TYPE);
    } catch {
      toast.push({ text: t('letter.docxFailed'), danger: true });
    } finally {
      setExporting(false);
    }
  };
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => toast.push({ text: t('library.copied') }),
      () => toast.push({ text: t('library.copyFailed'), danger: true }),
    );

  return (
    <div className="raf-form-stack">
      {picking ? (
        <>
          <div className="raf-pair">
            <Field label={t('letter.resume')}>
              {(c) => (
                <SelectInput
                  {...c}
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
                </SelectInput>
              )}
            </Field>
            <Field label={t('letter.to')} help={t('letter.toHelp')}>
              {(c) => <Input {...c} value={to} maxLength={80} onChange={(e) => setTo(e.target.value)} />}
            </Field>
          </div>
          {evidence.length > 0 ? (
            <fieldset className="raf-letter-pick">
              <legend>{t(record.job?.text ? 'letter.pick' : 'letter.pickNoJob')}</legend>
              {(showAll ? evidence : evidence.slice(0, SHOWN)).map((e) => (
                <Checkbox
                  key={e.id}
                  checked={picked.has(e.id)}
                  onChange={(on) => {
                    const next = new Set(picked);
                    if (on) next.add(e.id);
                    else next.delete(e.id);
                    setChosen(next);
                  }}
                  label={
                    <>
                      {e.text}
                      <span className="raf-caption raf-letter-pick__from">
                        {[e.where, e.uses.length > 0 ? t('letter.uses', { list: e.uses.join(', ') }) : ''].filter(Boolean).join(' · ')}
                      </span>
                    </>
                  }
                />
              ))}
              {evidence.length > SHOWN && !showAll ? <Button onClick={() => setShowAll(true)}>{t('letter.showAll', { n: evidence.length - SHOWN })}</Button> : null}
            </fieldset>
          ) : (
            <p className="raf-caption">{t('letter.nothingToTell')}</p>
          )}
          <div className="raf-row">
            <Button variant="primary" onClick={write}>
              {t(text.trim() ? 'letter.writeAgain' : 'letter.write')}
            </Button>
            {text.trim() ? <Button onClick={() => setPicking(false)}>{t('options.notNow')}</Button> : null}
          </div>
        </>
      ) : null}
      {text.trim() || !picking ? (
        <>
          <Field label={t('letter.text')} help={t('letter.length', { n: langOf(resume) === 'zh' ? [...text.replace(/\s/g, '')].length : (text.match(/\S+/g)?.length ?? 0) })}>
            {(c) => <Textarea {...c} rows={16} maxLength={LETTER_MAX} value={text} onChange={(e) => setText(e.target.value)} onBlur={() => text !== (saved?.text ?? '') && keep(text)} />}
          </Field>
          <Shorten text={text} question="" classes={{ box: 'raf-tracker-job', label: 'raf-field__label', input: 'raf-input', button: 'raf-btn', note: 'raf-field__help', row: 'raf-row', choice: 'raf-choice', check: 'raf-checkbox' }} onText={(next) => { setText(next); keep(next); }} />
          <WritingHints className="raf-caption" text={text} resumes={[resume]} />
          {problems.map((p) => (
            <Notice key={p.kind + p.word}>{t(`letter.problem.${p.kind}`, { word: p.word })}</Notice>
          ))}
          <div className="raf-row">
            <Button icon="copy" disabled={!text.trim()} onClick={() => void copy()}>
              {t('letter.copy')}
            </Button>
            <Button icon="download" disabled={!text.trim() || exporting} onClick={() => void docx()}>
              {t('options.templates.exportDocx')}
            </Button>
            <Button icon="file-earmark-text" disabled={!text.trim()} onClick={() => printHtml(renderLetterHtml(resume, text))}>
              {t('options.templates.exportPrint')}
            </Button>
            {!picking ? <Button onClick={() => setPicking(true)}>{t('letter.startOver')}</Button> : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
