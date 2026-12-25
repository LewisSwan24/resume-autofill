// Attachment slots (resume PDF, photo, transcript): a drop zone per slot that states its limits up front,
// the uploaded file as a list row (name, size · date, delete), and the error text under the zone.
import { useEffect, useId, useState } from 'react';
import { ATTACHMENT_SLOTS, RARE_ATTACHMENT_SLOTS, type AttachmentSlot } from '../../src/editor';
import { useLanguage, useT } from '../../src/i18n';
import { inheritedValue, materializeResume, type Resume } from '../../src/schema';
import { getFile } from '../../src/storage';
import { readFileText } from '../../src/import/read';
import { FileCheck } from '../../src/ui/FileCheck';
import { PhotoCopy } from '../../src/ui/PhotoCopy';
import { formatSize, formatWhen } from './format';
import { saveBytes } from './output';
import { Button, IconButton, ListItem, Progress } from './ui/controls';
import { FileUpload } from './ui/FileUpload';

export const MAX_ATTACHMENT_MB = 10;

const SLOT_LABEL: Record<AttachmentSlot, string> = {
  resumeFileId: 'options.attach.resume',
  photoFileId: 'options.attach.photo',
  transcriptFileId: 'options.attach.transcript',
  portfolioFileId: 'options.attach.portfolio',
  coverLetterFileId: 'options.attach.coverLetter',
  diplomaFileId: 'options.attach.diploma',
  languageCertFileId: 'options.attach.languageCert',
  certificatesFileId: 'options.attach.certificates',
};

type TypeKind = 'pdf' | 'image' | 'pdfOrImage';
const SLOT_KIND: Record<AttachmentSlot, TypeKind> = {
  resumeFileId: 'pdf',
  photoFileId: 'image',
  transcriptFileId: 'pdfOrImage',
  portfolioFileId: 'pdfOrImage',
  coverLetterFileId: 'pdf',
  diplomaFileId: 'pdfOrImage',
  languageCertFileId: 'pdfOrImage',
  certificatesFileId: 'pdfOrImage',
};
const KIND_ACCEPT: Record<TypeKind, string> = {
  pdf: 'application/pdf,.pdf',
  image: 'image/*',
  pdfOrImage: 'application/pdf,image/*,.pdf',
};

/** i18n key of the "PDF" / "image" / "PDF or image" words for a slot. */
export const slotTypeKey = (slot: AttachmentSlot) => `options.attach.type.${SLOT_KIND[slot]}` as const;

/** The picker's `accept` is only a hint (and ignored by drag and drop), so check the file itself. */
export function acceptsFile(slot: AttachmentSlot, file: Pick<File, 'type' | 'name'>): boolean {
  const kind = SLOT_KIND[slot];
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  const isImage = file.type.startsWith('image/');
  return kind === 'pdf' ? isPdf : kind === 'image' ? isImage : isPdf || isImage;
}

type FileInfo = { state: 'loading' } | { state: 'missing' } | { state: 'ok'; name: string; size: number; createdAt: number };

function useFileInfo(id: string | undefined): FileInfo | null {
  const [info, setInfo] = useState<FileInfo | null>(null);
  useEffect(() => {
    if (!id) {
      setInfo(null);
      return;
    }
    let cancelled = false;
    setInfo({ state: 'loading' });
    getFile(id).then(
      (rec) => !cancelled && setInfo(rec ? { state: 'ok', name: rec.name, size: rec.size, createdAt: rec.createdAt } : { state: 'missing' }),
      () => !cancelled && setInfo({ state: 'missing' }),
    );
    return () => {
      cancelled = true;
    };
  }, [id]);
  return info;
}

interface SlotProps {
  slot: AttachmentSlot;
  fileId: string | undefined;
  error: string | null;
  busy: boolean;
  onUpload: (slot: AttachmentSlot, file: File) => void;
  onRemove: (slot: AttachmentSlot) => void;
  /** A variant without its own file in this slot uses this one from its base resume. */
  inheritedId?: string | undefined;
  /** The resume with what it inherits: the uploaded resume is checked against it. */
  against?: Resume | undefined;
  /** The resume is a variant: its own file replaces the base's, removing it goes back to the base's. */
  variant?: boolean;
}

function Slot({ slot, fileId, error, busy, onUpload, onRemove, inheritedId, variant, against }: SlotProps) {
  const t = useT();
  const language = useLanguage();
  const info = useFileInfo(fileId);
  const inheritedInfo = useFileInfo(fileId ? undefined : inheritedId);
  const label = t(SLOT_LABEL[slot]);
  const inputId = useId();

  return (
    <li>
      <fieldset className="raf-slot" data-slot={slot}>
        <legend className="raf-field__label">{label}</legend>
        <FileUpload
          id={inputId}
          label={`${label} – ${t('options.attach.upload')}`}
          accept={KIND_ACCEPT[SLOT_KIND[slot]]}
          title={t('options.attach.dropTitle')}
          help={t('options.attach.help', { types: t(slotTypeKey(slot)), max: MAX_ATTACHMENT_MB })}
          error={error}
          disabled={busy}
          onFile={(file) => onUpload(slot, file)}
        />
        {busy ? <Progress label={t('options.attach.uploading')} /> : null}
        {fileId && info?.state === 'ok' ? (
          <ListItem
            icon="file-earmark-text"
            title={info.name}
            meta={`${formatSize(info.size)} · ${formatWhen(info.createdAt, language, t('options.today'))}`}
          >
            <IconButton icon="trash" label={`${label} – ${t('options.attach.remove')}`} danger onClick={() => onRemove(slot)} />
          </ListItem>
        ) : null}
        {fileId && info?.state === 'missing' ? (
          <ListItem icon="file-earmark-text" title={<span className="raf-error-text">{t('options.attach.missing', { id: fileId })}</span>}>
            <IconButton icon="trash" label={`${label} – ${t('options.attach.remove')}`} danger onClick={() => onRemove(slot)} />
          </ListItem>
        ) : null}
        {!fileId && inheritedId && inheritedInfo?.state === 'ok' ? (
          <ListItem
            icon="file-earmark-text"
            title={inheritedInfo.name}
            meta={`${t('options.variant.inheritedFile')} · ${formatSize(inheritedInfo.size)}`}
          />
        ) : null}
        {slot === 'resumeFileId' && against && (fileId ?? inheritedId) ? (
          <FileCheck
            key={fileId ?? inheritedId}
            resume={against}
            stored={async () => {
              const rec = await getFile((fileId ?? inheritedId)!);
              return rec ? new File([rec.blob], rec.name, { type: rec.type }) : null;
            }}
            read={readFileText}
            classes={{ box: 'raf-form-stack', button: 'raf-btn', note: 'raf-field__help', list: 'raf-list' }}
          />
        ) : null}
        {slot === 'photoFileId' && (fileId ?? inheritedId) ? (
          <PhotoCopy
            classes={{ box: 'raf-form-stack', label: 'raf-field__label', input: 'raf-input', button: 'raf-btn', note: 'raf-field__help' }}
            read={async () => {
              const rec = await getFile((fileId ?? inheritedId)!);
              return rec ? { name: rec.name, type: rec.type, bytes: new Uint8Array(await rec.blob.arrayBuffer()) } : null;
            }}
            save={(file) => (saveBytes(file.bytes, file.name, file.type), true)}
          />
        ) : null}
        {variant && fileId ? <p className="raf-field__help raf-variant-hint">{t('options.variant.ownFile')}</p> : null}
      </fieldset>
    </li>
  );
}

interface Props {
  resume: Resume;
  errors: Partial<Record<AttachmentSlot, string>>;
  busy: Partial<Record<AttachmentSlot, boolean>>;
  onUpload: (slot: AttachmentSlot, file: File) => void;
  onRemove: (slot: AttachmentSlot) => void;
  /** Every resume in the profile: a variant shows the files it inherits from its base. */
  allResumes?: readonly Resume[];
}

export function Attachments({ resume, errors, busy, onUpload, onRemove, allResumes }: Props) {
  const t = useT();
  const inherited = (slot: AttachmentSlot) => (allResumes ? (inheritedValue(resume, allResumes, `attachments.${slot}`) as string | undefined) : undefined);
  const slotRow = (slot: AttachmentSlot) => (
    <Slot
      key={slot}
      slot={slot}
      fileId={resume.attachments[slot]}
      error={errors[slot] ?? null}
      busy={busy[slot] === true}
      onUpload={onUpload}
      onRemove={onRemove}
      variant={Boolean(resume.variantOf && allResumes)}
      against={slot === 'resumeFileId' ? materializeResume(resume, allResumes ?? [resume]) : undefined}
      inheritedId={inherited(slot)}
    />
  );
  const rare = ATTACHMENT_SLOTS.filter((slot) => RARE_ATTACHMENT_SLOTS.has(slot));
  return (
    <div className="raf-attachments">
      <ul className="raf-list raf-list--loose">{ATTACHMENT_SLOTS.filter((slot) => !RARE_ATTACHMENT_SLOTS.has(slot)).map(slotRow)}</ul>
      <details className="raf-form-stack" open={rare.some((slot) => resume.attachments[slot] ?? inherited(slot)) || undefined}>
        <summary>{t('options.attach.more')}</summary>
        <ul className="raf-list raf-list--loose">{rare.map(slotRow)}</ul>
      </details>
      <p className="raf-field__help">{t('options.attach.hint')}</p>
    </div>
  );
}

/**
 * A work's own file (作品), in the editor: without one the work uses the portfolio file from the attachments. Same kinds
 * and limit as the portfolio slot. `onFile` stores and links a file, or (null) drops it; it answers an error or null.
 */
export function WorkFileInput({ label, fileId, onFile }: { label: string; fileId: string | undefined; onFile: (file: File | null) => Promise<string | null> }) {
  const t = useT();
  const info = useFileInfo(fileId);
  const inputId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (file: File | null) => {
    setBusy(true);
    try {
      setError(await onFile(file));
    } finally {
      setBusy(false);
    }
  };
  return (
    <fieldset className="raf-slot">
      <legend className="raf-field__label">{label}</legend>
      <p className="raf-field__help">
        {!fileId
          ? t('options.works.usesPortfolio')
          : info?.state === 'ok'
            ? `${info.name} · ${formatSize(info.size)}`
            : info?.state === 'missing'
              ? t('options.attach.missing', { id: fileId })
              : null}
      </p>
      <FileUpload
        id={inputId}
        label={`${label} – ${t('options.attach.upload')}`}
        accept={KIND_ACCEPT.pdfOrImage}
        title={t('options.attach.dropTitle')}
        help={t('options.attach.help', { types: t('options.attach.type.pdfOrImage'), max: MAX_ATTACHMENT_MB })}
        error={error}
        disabled={busy}
        onFile={(file) => void run(file)}
      />
      {busy ? <Progress label={t('options.attach.uploading')} /> : null}
      {fileId ? <Button onClick={() => void run(null)}>{t('options.works.usePortfolio')}</Button> : null}
    </fieldset>
  );
}
