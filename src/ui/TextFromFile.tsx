// A job description kept in a file (PDF, Word, plain text) put into the box beside this button. The app hands in its
// own reader; the file is read on this device and not kept. Shared by the extension and the phone app.
import { useRef, useState } from 'react';
import type { FileText } from '../import/fileText';
import { useT } from '../i18n';

interface Props {
  read: (file: File) => Promise<FileText>;
  onText: (text: string) => void;
  classes: { button: string; note?: string | undefined };
}

export function TextFromFile({ read, onText, classes: c }: Props) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  // A second file chosen while the first is still being read wins.
  const turn = useRef(0);
  const [state, setState] = useState<'' | 'reading' | 'done' | Extract<FileText, { ok: false }>['reason']>('');
  return (
    <div>
      <input
        ref={input}
        type="file"
        accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
        hidden
        onChange={(e) => {
          const picked = e.target.files?.[0];
          e.target.value = '';
          if (!picked) return;
          const mine = ++turn.current;
          setState('reading');
          void read(picked).then(
            (got) => {
              if (turn.current !== mine) return;
              setState(got.ok ? 'done' : got.reason);
              if (got.ok) onText(got.text);
            },
            () => turn.current === mine && setState('failed'),
          );
        }}
      />
      <button type="button" className={c.button} disabled={state === 'reading'} onClick={() => input.current?.click()}>
        {t('fileText.pick')}
      </button>{' '}
      <span role="status" className={c.note}>
        {state === '' ? '' : t(`fileText.${state}`)}
      </span>
    </div>
  );
}
