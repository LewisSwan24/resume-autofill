// "You changed your resume after filling these": the forms not sent yet that still hold what it said before, and what is
// different. Whether to fill them again is the person's to say. Shared by the options page and the phone.
import { useEffect, useMemo, useRef, useState } from 'react';
import { getModule, type Change, type CompareWords } from '../editor';
import { useLanguage, useT } from '../i18n';
import type { Resume } from '../schema';
import type { ResumeVersion } from '../storage/versions';
import { toRefill } from '../tracker/refill';
import type { ApplicationRecord } from '../tracker/schema';

interface Props {
  records: readonly ApplicationRecord[];
  resumes: readonly Resume[];
  /** The earlier versions kept on this device. */
  load: () => Promise<readonly ResumeVersion[]>;
  onOpen: (record: ApplicationRecord) => void;
  openText?: string;
  classes: { box: string; title: string; note: string; list: string; row: string; button: string };
}

const SHOWN = 4;

export function RefillCard({ records, resumes, load, onOpen, openText, classes: c }: Props) {
  const t = useT();
  const language = useLanguage();
  const [versions, setVersions] = useState<readonly ResumeVersion[]>([]);
  const loader = useRef(load);
  loader.current = load;
  useEffect(() => {
    let gone = false;
    loader.current().then(
      (v) => !gone && setVersions(v),
      () => undefined,
    );
    return () => {
      gone = true;
    };
  }, [resumes]);
  const words: CompareWords = useMemo(() => ({ language, yes: t('common.yes'), no: t('common.no'), present: t('options.present') }), [language, t]);
  const found = useMemo(() => toRefill(records, resumes, versions, words, Date.now()), [records, resumes, versions, words]);
  if (found.length === 0) return null;

  const comma = language === 'zh' ? '、' : ', ';
  const day = (at: number) => new Date(at).toLocaleDateString(language === 'zh' ? 'zh-CN' : 'en-AU', { month: 'long', day: 'numeric' });
  const what = (x: Change): string[] => {
    const part = t(getModule(x.module).labelKey);
    if (x.kind === 'field') return [`${part} · ${t(x.field.labelKey as never)}`];
    if (x.kind === 'changed') return x.fields.map((f) => `${x.title || part} · ${t(f.labelKey as never)}`);
    return x.kind === 'order' ? [] : [`${part} · ${x.title || t('options.tailor.unnamed')}`];
  };
  return (
    <section className={c.box} aria-label={t('refill.title')}>
      <h3 className={c.title}>{t('refill.title')}</h3>
      <p className={c.note}>{t('refill.lead')}</p>
      <ul className={c.list}>
        {found.map(({ record, at, changes }) => {
          const name = [record.company || record.host, record.position].filter(Boolean).join(' · ');
          const all = changes.flatMap(what);
          return (
            <li key={record.id}>
              <strong style={{ overflowWrap: 'anywhere' }}>{name}</strong>
              <div className={c.note} style={{ overflowWrap: 'anywhere' }}>
                {t(all.length > SHOWN ? 'refill.more' : 'refill.what', { day: day(at), list: all.slice(0, SHOWN).join(comma), n: all.length })}
              </div>
              <div className={c.row}>
                <button type="button" className={c.button} aria-label={`${openText ?? t('refill.open')} ${name}`} onClick={() => onOpen(record)}>
                  {openText ?? t('refill.open')}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
