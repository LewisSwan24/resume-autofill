// One application as a page of its own on the phone, printed or saved as a file.
import { useState } from 'react';
import { translate, useLanguage } from '../../../../src/i18n';
import { renderRecordHtml } from '../../../../src/tracker/recordPage';
import { useMT } from '../i18n';
import { printResumeOffline } from '../native/printBridge';
import type { SaveDocument } from '../settings/ExportSheet';
import type { ApplicationRecord } from '../store/appStateStore';
import type { ToastMessage } from '../ui';
import { displayName } from './model/records';

interface Props {
  record: ApplicationRecord;
  saveDocument?: SaveDocument | undefined;
  showToast: (toast: Omit<ToastMessage, 'id'>) => void;
}

export function PageSection({ record, saveDocument, showToast }: Props) {
  const t = useMT();
  const language = useLanguage();
  const [own, setOwn] = useState(false);
  const [busy, setBusy] = useState(false);
  const name = [displayName(record), record.position].filter(Boolean).join('-').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 100);
  const html = () => renderRecordHtml(record, { t: (key, params) => translate(language, key, params), language, own });
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch {
      showToast({ text: t('m.export.failed') });
    } finally {
      setBusy(false);
    }
  };
  return (
    <details className="rt-section">
      <summary className="rt-section__title">{t('page.title')}</summary>
      <div className="m-sheet-stack">
        <p className="m-help">{t('page.lead')}</p>
        <label className="m-check">
          <input type="checkbox" checked={own} onChange={(e) => setOwn(e.target.checked)} />
          <span>{t('page.own')}</span>
        </label>
        <p className="m-help">{t('page.ownHint')}</p>
        <button
          type="button"
          className="m-button m-button--wide"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              if (!(await printResumeOffline(html(), name))) showToast({ text: t('m.tpl.printUnsupported') });
            })
          }
        >
          {t('page.print')}
        </button>
        {saveDocument ? (
          <button
            type="button"
            className="m-button m-button--wide"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                if ((await saveDocument({ name: `${name}.html`, mimeType: 'text/html', bytes: new TextEncoder().encode(html()) })) === 'saved') showToast({ text: t('m.export.done') });
              })
            }
          >
            {t('page.save')}
          </button>
        ) : null}
      </div>
    </details>
  );
}
