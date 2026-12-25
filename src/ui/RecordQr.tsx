// One application on its way to another device: as a QR code for the phone, or as a text to send.
import { useMemo, useState } from 'react';
import { useT } from '../i18n';
import { recordAsText, recordForQr } from '../tracker/recordCode';
import type { ApplicationRecord } from '../tracker/schema';
import { PageQr } from './PageQr';

export interface RecordQrProps {
  record: ApplicationRecord;
  classes: { box: string; button: string; note: string; check: string };
  onSay: (text: string) => void;
}

export function RecordQr({ record, classes: c, onSay }: RecordQrProps) {
  const t = useT();
  const [notes, setNotes] = useState(false);
  const code = useMemo(() => recordForQr(record, notes), [record, notes]);
  const title = `【${t('rec.word')}】${[record.company || record.host, record.position].filter(Boolean).join(' · ')}`;
  return (
    <div className={c.box}>
      <p className={c.note}>{t('rec.lead')}</p>
      {record.notes ? (
        <label className={c.check}>
          <input type="checkbox" checked={notes} onChange={(e) => setNotes(e.target.checked)} />
          <span>{t('rec.notes')}</span>
        </label>
      ) : null}
      {code ? <PageQr url={code.text} label={t('rec.label')} how={t('rec.how')} /> : <p className={c.note}>{t('rec.tooLong')}</p>}
      {code && code.left.length > 0 ? <p className={c.note}>{t('rec.left', { what: code.left.map((x) => t(`rec.left.${x}`)).join(t('rec.and')) })}</p> : null}
      <button
        type="button"
        className={c.button}
        onClick={() =>
          void navigator.clipboard.writeText(recordAsText(record, notes, title)).then(
            () => onSay(t('rec.copied')),
            () => onSay(t('library.copyFailed')),
          )
        }
      >
        {t('rec.copy')}
      </button>
    </div>
  );
}
