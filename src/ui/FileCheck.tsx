// Under the uploaded resume: read the file as a recruiter's program would, and say where it and the answers on forms differ.
// Each app hands in its own reader and the stored file. Shared by the extension and the phone app.
import { useRef, useState } from 'react';
import { useT } from '../i18n';
import { checkFile, type FileReading, type FileSlip } from '../editor/fileCheck';
import type { FileText } from '../import/fileText';
import type { Resume } from '../schema';

interface Props {
  /** With what it inherits. */
  resume: Resume;
  /** The uploaded file, or null when it is gone. */
  stored: () => Promise<File | null>;
  read: (file: File) => Promise<FileText>;
  classes: { box: string; button: string; note: string; list: string };
}

/** One difference in words. */
export const slipText = (s: FileSlip, t: ReturnType<typeof useT>): string => t(s.kind === 'stillThere' && !s.resume ? 'fileCheck.leftInFile' : `fileCheck.${s.kind}`, { about: s.about, file: s.file, resume: s.resume });

export function FileCheck({ resume, stored, read, classes: c }: Props) {
  const t = useT();
  const turn = useRef(0);
  const [state, setState] = useState<'' | 'reading' | Extract<FileText, { ok: false }>['reason']>('');
  const [text, setText] = useState<string | null>(null);
  const run = async () => {
    const mine = ++turn.current;
    setState('reading');
    setText(null);
    const got = await stored()
      .then((file): Promise<FileText> | FileText => (file ? read(file) : { ok: false, reason: 'failed' }))
      .catch((): FileText => ({ ok: false, reason: 'failed' }));
    if (turn.current !== mine) return;
    setState(got.ok ? '' : got.reason);
    if (got.ok) setText(got.text);
  };
  // Worked out again as the resume changes, so that a slip goes away once it is put right.
  const found: FileReading | null = text === null ? null : checkFile(text, resume);
  return (
    <div className={c.box}>
      <button type="button" className={c.button} disabled={state === 'reading'} onClick={() => void run()}>
        {t('fileCheck.run')}
      </button>
      <p role="status" className={c.note}>
        {state === 'reading' ? t('fileText.reading') : state === 'no_text' ? t('fileCheck.scan') : state ? t(`fileText.${state}`) : found ? t(found.slips.length === 0 ? 'fileCheck.fine' : 'fileCheck.found', { n: found.slips.length }) : t('fileCheck.lead')}
      </p>
      {found ? (
        <>
          {found.slips.length > 0 ? (
            <ul className={c.list}>
              {found.slips.map((s, i) => (
                <li key={`${s.kind}-${i}`}>{slipText(s, t)}</li>
              ))}
            </ul>
          ) : null}
          <p className={c.note}>
            {t('fileCheck.read', { name: found.read.name || t('fileCheck.none'), phone: found.read.phone || t('fileCheck.none'), email: found.read.email || t('fileCheck.none'), schools: found.read.schools, jobs: found.read.jobs, projects: found.read.projects })}
          </p>
        </>
      ) : null}
    </div>
  );
}
