// What reading a text back turned up, under the box it is written in. Shared by the extension's pages and the phone app.
import { useMemo } from 'react';
import { useT } from '../i18n';
import { checkWriting, type WritingFinding, type WritingInput } from '../library/check';

export function WritingHints({ className, ...input }: WritingInput & { className?: string }) {
  const t = useT();
  const { text, question, company, companies, resumes } = input;
  const findings = useMemo(() => checkWriting({ text, ...(question ? { question } : {}), ...(company ? { company } : {}), ...(companies ? { companies } : {}), ...(resumes ? { resumes } : {}) }), [text, question, company, companies, resumes]);
  if (findings.length === 0) return null;
  const say = (f: WritingFinding): string => {
    switch (f.kind) {
      case 'otherCompany':
        return t('check.otherCompany', { name: f.name });
      case 'tooLong':
        return t(f.unit === 'words' ? 'check.tooLongWords' : 'check.tooLong', { n: f.n, max: f.max });
      case 'number':
        return t('check.number', { list: f.list.join(' / ') });
      case 'empty':
        return t('check.empty', { list: f.list.join(' / ') });
      case 'longSentence':
        return t('check.longSentence', { start: f.start });
    }
  };
  return (
    <ul className={className} role="status" aria-label={t('check.title')}>
      {findings.map((f) => (
        <li key={f.kind}>{say(f)}</li>
      ))}
    </ul>
  );
}
