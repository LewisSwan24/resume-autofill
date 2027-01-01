// "Which resume did they get": the version an application was filled with, what has changed in it since, and that version
// again as a file to read before an interview. Shared by the options page and the phone.
import { useEffect, useMemo, useRef, useState } from 'react';
import { compareResumes, getModule, type Change, type CompareWords } from '../editor';
import { useLanguage, useT } from '../i18n';
import type { Resume } from '../schema';
import type { ResumeVersion } from '../storage/versions';
import { defaultLayout, preparePhoto, renderResumeDocx } from '../templates';
import type { ApplicationRecord } from '../tracker/schema';
import { shownChanges, versionUsed } from '../tracker/sentVersion';

interface Props {
  record: ApplicationRecord;
  resumes: readonly Resume[];
  /** The earlier versions kept on this device. */
  load: () => Promise<readonly ResumeVersion[]>;
  /** A stored attachment, for the photo; null when it is gone. */
  read: (fileId: string) => Promise<{ type: string; bytes: Uint8Array } | null>;
  /** False when the person changed their mind. */
  save: (bytes: Uint8Array, name: string) => Promise<boolean>;
  classes: { box: string; note: string; list: string; button: string; row: string };
  onSay: (text: string) => void;
}

const SHOWN = 12;
const cut = (text: string): string => (text.length > 80 ? `${text.slice(0, 80)}…` : text);

export function SentVersion({ record, resumes, load, read, save, classes: c, onSay }: Props) {
  const t = useT();
  const language = useLanguage();
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  // Null until they are read: before that nothing can be said.
  const [versions, setVersions] = useState<readonly ResumeVersion[] | null>(null);
  const loader = useRef(load);
  loader.current = load;
  useEffect(() => {
    let gone = false;
    loader.current().then(
      (v) => !gone && setVersions(v),
      () => !gone && setVersions([]),
    );
    return () => {
      gone = true;
    };
  }, [resumes]);
  const used = useMemo(() => (versions ? versionUsed(record, resumes, versions) : null), [record, resumes, versions]);
  const words: CompareWords = useMemo(() => ({ language, yes: t('common.yes'), no: t('common.no'), present: t('options.present') }), [language, t]);
  const changes = useMemo(() => (used?.state === 'changed' ? shownChanges(compareResumes(used.now, used.then, words)) : []), [used, words]);
  if (!versions) return null;
  if (!used) return <p className={c.note}>{t('usedver.none')}</p>;

  const day = new Date(used.at).toLocaleDateString(language === 'zh' ? 'zh-CN' : 'en-AU', { year: 'numeric', month: 'short', day: 'numeric' });
  const line = (label: string, then: string, now: string) => (
    <>
      <strong>{label}</strong>
      <br />
      {t('usedver.then', { value: cut(then) || t('compare.empty') })}
      <br />
      {t('usedver.now', { value: cut(now) || t('compare.empty') })}
    </>
  );
  const row = (x: Change) => {
    const part = t(getModule(x.module).labelKey);
    if (x.kind === 'field') return line(`${part} · ${t(x.field.labelKey as never)}`, x.field.theirs, x.field.mine);
    if (x.kind === 'order') return line(`${part} · ${t('compare.order')}`, x.theirs, x.mine);
    if (x.kind === 'changed')
      return x.fields.map((f) => <div key={f.key}>{line(`${x.title || part} · ${t(f.labelKey as never)}`, f.theirs, f.mine)}</div>);
    return (
      <>
        <strong>
          {part} · {x.title || t('options.tailor.unnamed')}
        </strong>
        <br />
        {t(x.kind === 'added' ? 'usedver.onlyThen' : 'usedver.onlyNow')}
      </>
    );
  };
  const file = async () => {
    if (used.state === 'unknown') return;
    setBusy(true);
    try {
      const { then } = used;
      const layout = then.layout ?? defaultLayout();
      const photo = layout.photo && then.attachments.photoFileId ? await read(then.attachments.photoFileId).catch(() => null) : null;
      const bytes = await renderResumeDocx(then, layout, photo ? await preparePhoto(photo.bytes, photo.type) : null);
      const name = [record.company, used.title, new Date(used.at).toISOString().slice(0, 10)].filter(Boolean).join('-').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 100);
      if (await save(bytes, `${name}.docx`)) onSay(t('usedver.saved'));
    } catch {
      onSay(t('pack.failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={c.box}>
      <p>{t('usedver.used', { title: used.title || t('options.tailor.unnamed'), day })}</p>
      <p className={c.note} role="status">
        {used.state === 'changed' && changes.length > 0 ? t('usedver.changed', { n: changes.length }) : t(used.state === 'changed' ? 'usedver.small' : `usedver.${used.state}`)}
      </p>
      {changes.length > 0 ? (
        <ul className={c.list} style={{ overflowWrap: 'anywhere' }}>
          {(all ? changes : changes.slice(0, SHOWN)).map((x, i) => (
            <li key={i}>{row(x)}</li>
          ))}
        </ul>
      ) : null}
      {!all && changes.length > SHOWN ? (
        <div className={c.row}>
          <button type="button" className={c.button} onClick={() => setAll(true)}>
            {t('usedver.more', { n: changes.length - SHOWN })}
          </button>
        </div>
      ) : null}
      {used.state !== 'unknown' ? (
        <div className={c.row}>
          <button type="button" className={c.button} disabled={busy} onClick={() => void file()}>
            {t('usedver.save')}
          </button>
        </div>
      ) : null}
    </div>
  );
}
