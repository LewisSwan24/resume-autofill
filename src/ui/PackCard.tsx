// The files one application needs, ticked and saved together as a .zip: the resume it uses, the letter, the papers the
// job asks for, and the answers kept from the form. Shared by the extension and the phone app.
import { useMemo, useState } from 'react';
import { useT } from '../i18n';
import { renderLetterDocx, resumeOfRecord } from '../letters';
import { packFiles, packOffers, type PackPart } from '../letters/pack';
import { zipOf } from '../letters/zip';
import type { Profile } from '../schema';
import { papersOf } from '../tailor/conditions';
import { defaultLayout, preparePhoto, renderResumeDocx } from '../templates';
import type { ApplicationRecord } from '../tracker/schema';

export interface PackCardProps {
  record: ApplicationRecord;
  profile: Profile;
  /** A stored attachment, null when it is gone. */
  read: (fileId: string) => Promise<{ name: string; type: string; bytes: Uint8Array } | null>;
  /** False when the person changed their mind. */
  save: (bytes: Uint8Array, name: string) => Promise<boolean>;
  classes: { box: string; label: string; button: string; note: string; row: string };
  onSay: (text: string) => void;
}

export function PackCard({ record, profile, read, save, classes: c, onSay }: PackCardProps) {
  const t = useT();
  const [picked, setPicked] = useState<Readonly<Record<string, boolean>>>({});
  const [busy, setBusy] = useState(false);
  const resume = useMemo(() => resumeOfRecord(profile, record, record.letter?.resumeId), [profile, record]);
  const offers = useMemo(() => (resume ? packOffers(record, resume) : []), [record, resume]);
  // Asked for, and nothing in the resume to send.
  const lacking = useMemo(() => (resume ? papersOf(record.job?.text ?? '', resume).filter((p) => !p.ready && !(p.id === 'coverLetter' && record.letter?.text.trim())) : []), [record, resume]);
  if (!resume) return null;

  const word = (part: PackPart): string => {
    if (part.kind === 'resume') return t('pack.resume');
    if (part.kind === 'letter') return t('letter.title');
    if (part.kind === 'answers') return t('pack.answers');
    if (part.paper === 'resumeFile') return t('pack.resumeFile');
    if (part.paper === 'certificates') return t('pack.certificates');
    return t(`asks.paper.${part.paper}`);
  };
  const isOn = (o: (typeof offers)[number]) => picked[o.key] ?? o.wanted;
  const chosen = offers.filter(isOn);

  const make = async () => {
    setBusy(true);
    try {
      const pack = await packFiles(chosen, record, resume, {
        read,
        resumeDocx: async () => {
          const layout = resume.layout ?? defaultLayout();
          const file = layout.photo && resume.attachments.photoFileId ? await read(resume.attachments.photoFileId).catch(() => null) : null;
          return renderResumeDocx(resume, layout, file ? await preparePhoto(file.bytes, file.type) : null);
        },
        letterDocx: (text) => renderLetterDocx(resume, text),
        word,
      });
      if (pack.files.length === 0) onSay(t('pack.nothing'));
      else if (await save(zipOf(pack.files), `${pack.name}.zip`)) {
        onSay(pack.missing.length > 0 ? t('pack.missing', { names: pack.missing.join(t('pack.join')) }) : t('pack.saved', { n: pack.files.length }));
      }
    } catch {
      onSay(t('pack.failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={c.box} aria-label={t('pack.title')}>
      <p className={c.note}>{t('pack.lead')}</p>
      {offers.map((o) => (
        <label key={o.key} className={c.label}>
          <input type="checkbox" checked={isOn(o)} onChange={(e) => setPicked({ ...picked, [o.key]: e.target.checked })} /> {word(o.part)}
        </label>
      ))}
      {lacking.length > 0 ? <p className={c.note}>{t('pack.lacking', { names: lacking.map((p) => t(`asks.paper.${p.id}`)).join(t('pack.join')) })}</p> : null}
      <div className={c.row}>
        <button type="button" className={c.button} disabled={busy || chosen.length === 0} onClick={() => void make()}>
          {t('pack.save')}
        </button>
      </div>
    </section>
  );
}
