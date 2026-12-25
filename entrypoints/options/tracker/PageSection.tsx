// One application as a page of its own, printed or saved.
import { useState } from 'react';
import { useLanguage, useT } from '../../../src/i18n';
import { renderRecordHtml, type ApplicationRecord } from '../../../src/tracker';
import { fileNameOf, printHtml } from '../output';
import { Button, Checkbox } from '../ui/controls';
import { nameOf, saveText } from './labels';

export function PageSection({ record }: { record: ApplicationRecord }) {
  const t = useT();
  const language = useLanguage();
  const [own, setOwn] = useState(false);
  const html = () => renderRecordHtml(record, { t, language, own });
  return (
    <div className="raf-form-stack">
      <p className="raf-caption">{t('page.lead')}</p>
      <Checkbox label={t('page.own')} checked={own} onChange={setOwn} />
      <p className="raf-caption">{t('page.ownHint')}</p>
      <div className="raf-row">
        <Button icon="file-earmark-text" onClick={() => printHtml(html())}>
          {t('page.print')}
        </Button>
        <Button icon="download" onClick={() => saveText(html(), `${fileNameOf(nameOf(record), record.position)}.html`, 'text/html;charset=utf-8')}>
          {t('page.save')}
        </Button>
      </div>
    </div>
  );
}
