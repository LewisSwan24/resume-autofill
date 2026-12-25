// The resume on paper, from the phone: template, parts and their order, size, spacing, colour and photo, then print, Word
// or JSON Resume. The layout is kept with the resume, so the computer shows the same page.
import { renderResumeText } from '../../../../src/templates/renderText';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useLanguage } from '../../../../src/i18n';
import { toJsonResume } from '../../../../src/import/jsonResume';
import { LAYOUT_ACCENTS, LAYOUT_SIZES, materializeResume, type LayoutSection, type Profile, type ResumeLayout } from '../../../../src/schema';
import {
  PAGE,
  RESUME_TEMPLATES,
  defaultLayout,
  filledSections,
  fitToPages,
  hiddenOf,
  orderOf,
  pagesOf,
  preparePhoto,
  renderResumeDocx,
  renderResumeHtml,
  resumeFullName,
  type ResumePhoto,
} from '../../../../src/templates';
import { Notice } from '../dialogs';
import { useMT } from '../i18n';
import { printResumeOffline, type PrintBridgePlugin } from '../native/printBridge';
import type { FileStore } from '../store/fileStore';
import { IconButton, Sheet, type ToastMessage } from '../ui';
import type { SaveDocument } from './ExportSheet';

export interface TemplateExportSheetProps {
  open: boolean;
  onClose: () => void;
  profile: Profile | null;
  /** For the photo; absent: no photo. */
  files?: FileStore;
  onLayout?: (resumeId: string, layout: ResumeLayout) => void;
  saveDocument?: SaveDocument;
  printBridge?: PrintBridgePlugin;
  showToast: (toast: Omit<ToastMessage, 'id'>) => void;
}

export function TemplateExportSheet(props: TemplateExportSheetProps) {
  const t = useMT();
  return (
    <Sheet open={props.open} title={t('m.tpl.title')} onClose={props.onClose}>
      {props.open ? <TemplateExportBody {...props} /> : null}
    </Sheet>
  );
}

/** The preview's width in the sheet; the page is drawn at its real size and shown smaller. */
const PREVIEW_HEIGHT = 420;

function TemplateExportBody({ profile, files, onLayout, saveDocument, printBridge, showToast }: TemplateExportSheetProps) {
  const t = useMT();
  const ids = useId();
  const [busy, setBusy] = useState(false);
  const [pages, setPages] = useState<number | null>(null);
  const [fitSaid, setFitSaid] = useState<string | null>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const language = useLanguage();
  const [photo, setPhoto] = useState<{ of: string; picture: ResumePhoto | null } | null>(null);

  const resume = useMemo(() => {
    if (!profile || profile.resumes.length === 0) return null;
    const raw = profile.resumes.find((r) => r.id === profile.activeResumeId) ?? profile.resumes[0]!;
    return materializeResume(raw, profile.resumes);
  }, [profile]);
  // Without a way to keep it, a choice lasts as long as the sheet is open.
  const [local, setLocal] = useState<ResumeLayout | null>(null);
  const layout = useMemo(() => local ?? resume?.layout ?? defaultLayout(), [local, resume?.layout]);

  const photoId = layout.photo ? resume?.attachments.photoFileId : undefined;
  useEffect(() => {
    if (!photoId || !files) return;
    let gone = false;
    void (async () => {
      const file = await files.read(photoId).catch(() => null);
      const picture = file ? await preparePhoto(file.bytes, file.info.type) : null;
      if (!gone) setPhoto({ of: photoId, picture });
    })();
    return () => {
      gone = true;
    };
  }, [photoId, files]);
  const picture = photo && photo.of === photoId ? photo.picture : null;

  const html = useMemo(() => (resume ? renderResumeHtml(resume, layout, picture) : ''), [resume, layout, picture]);
  const filled = useMemo(() => (resume ? filledSections(resume) : new Set<LayoutSection>()), [resume]);

  if (!resume) {
    return <p className="m-sheet-text">{t('m.tpl.empty')}</p>;
  }

  const baseName = (resumeFullName(resume) || resume.title.trim() || 'resume').replace(/[\\/:*?"<>|]/g, '_');
  const set = (change: Partial<ResumeLayout>) => {
    const next = { ...layout, ...change };
    if (onLayout) onLayout(resume.id, next);
    else setLocal(next);
  };
  const order = orderOf(layout);
  const hidden = new Set(hiddenOf(layout));
  const listed = order.filter((id) => filled.has(id));
  const move = (id: LayoutSection, by: -1 | 1) => {
    const other = listed[listed.indexOf(id) + by];
    if (other) set({ order: order.map((x) => (x === id ? other : x === other ? id : x)) });
  };

  const fit = (target: number) => {
    const doc = frameRef.current?.contentDocument;
    if (!doc) return;
    const { step, longest } = fitToPages(doc, layout, target);
    if (step) set(step);
    setFitSaid(step ? t('fit.done') : t('fit.cannot', { list: longest.map((id) => t(`layout.section.${id}`)).join(language === 'zh' ? '、' : ', ') }));
  };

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
  const print = () =>
    run(async () => {
      if (!(await printResumeOffline(html, baseName, printBridge))) showToast({ text: t('m.tpl.printUnsupported') });
    });
  const save = (make: () => Promise<{ name: string; mimeType: string; bytes: Uint8Array }>) =>
    run(async () => {
      if (saveDocument && (await saveDocument(await make())) === 'saved') showToast({ text: t('m.export.done') });
    });
  const choice = (id: string, label: string, value: string, options: readonly (readonly [string, string])[], onChange: (value: string) => void) => (
    <div className="m-field">
      <label className="m-label" htmlFor={`${ids}-${id}`}>
        {label}
      </label>
      <select id={`${ids}-${id}`} className="m-input" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
  const scale = PREVIEW_HEIGHT / PAGE.height;

  return (
    <div className="m-sheet-stack">
      <div className="m-sheet-stack">
        {RESUME_TEMPLATES.map((tpl) => (
          <label key={tpl.id} className="m-check">
            <input type="radio" name="m-tpl-id" checked={layout.template === tpl.id} onChange={() => set({ template: tpl.id })} />
            <span>{t(tpl.nameKey)}</span>
          </label>
        ))}
      </div>

      <div style={{ width: Math.round(PAGE.width * scale), maxWidth: '100%', height: PREVIEW_HEIGHT, margin: '0 auto', overflow: 'hidden', border: '1px solid var(--m-border)', borderRadius: 8, background: '#fff' }}>
        <iframe
          ref={frameRef}
          title={t('options.templates.preview')}
          srcDoc={html}
          style={{ width: PAGE.width, height: PAGE.height, border: 0, transform: `scale(${scale})`, transformOrigin: '0 0' }}
          onLoad={(e) => {
            const body = e.currentTarget.contentDocument?.body;
            if (body) setPages(pagesOf(body.getBoundingClientRect().height));
          }}
        />
      </div>
      {pages !== null ? (
        <p className="m-help" role="status">
          {t(pages > 1 && pages < 1.6 ? 'layout.pagesOver' : 'layout.pages', { n: pages })}
        </p>
      ) : null}
      {pages !== null && pages > 1 ? (
        <div className="m-library__actions">
          <button type="button" className="m-button m-button--small" onClick={() => fit(1)}>
            {t('fit.one')}
          </button>
          {pages > 2 ? (
            <button type="button" className="m-button m-button--small" onClick={() => fit(2)}>
              {t('fit.two')}
            </button>
          ) : null}
        </div>
      ) : null}
      {fitSaid ? (
        <p className="m-help" role="status">
          {fitSaid}
        </p>
      ) : null}

      <button type="button" className="m-button m-button--primary m-button--wide" disabled={busy} onClick={() => void print()}>
        {t('m.tpl.printPdf')}
      </button>
      <button
        type="button"
        className="m-button m-button--wide"
        disabled={busy || !saveDocument}
        onClick={() =>
          void save(async () => ({
            name: `${baseName}.docx`,
            mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            bytes: await renderResumeDocx(resume, layout, picture),
          }))
        }
      >
        {t('m.tpl.exportDocx')}
      </button>
      <button
        type="button"
        className="m-button m-button--wide"
        disabled={busy || !saveDocument}
        onClick={() =>
          void save(async () => ({
            name: `${baseName}.json`,
            mimeType: 'application/json',
            bytes: new TextEncoder().encode(JSON.stringify(toJsonResume(resume, resumeFullName(resume)), null, 2)),
          }))
        }
      >
        {t('jsonResume.export')}
      </button>
      <button
        type="button"
        className="m-button m-button--wide"
        disabled={busy || !saveDocument}
        onClick={() => void save(async () => ({ name: `${baseName}.txt`, mimeType: 'text/plain', bytes: new TextEncoder().encode(renderResumeText(resume, layout)) }))}
      >
        {t('plainText.save')}
      </button>

      {choice('size', t('layout.size'), layout.size, LAYOUT_SIZES.map((v) => [v, t(`layout.size.${v}`)] as const), (v) => set({ size: v as ResumeLayout['size'] }))}
      {choice('spacing', t('layout.spacing'), layout.spacing, LAYOUT_SIZES.map((v) => [v, t(`layout.spacing.${v}`)] as const), (v) => set({ spacing: v as ResumeLayout['spacing'] }))}
      {choice('accent', t('layout.accent'), layout.accent, LAYOUT_ACCENTS.map((v) => [v, t(`layout.accent.${v}`)] as const), (v) => set({ accent: v as ResumeLayout['accent'] }))}
      {files ? (
        <>
          <label className="m-check">
            <input type="checkbox" checked={layout.photo} onChange={(e) => set({ photo: e.target.checked })} />
            <span>{t('layout.photo')}</span>
          </label>
          <p className="m-help">{t('layout.photoHint')}</p>
          {layout.photo && !resume.attachments.photoFileId ? <Notice tone="warning">{t('layout.noPhoto')}</Notice> : null}
          {photo && photo.of === photoId && !photo.picture ? <Notice tone="warning">{t('layout.photoFailed')}</Notice> : null}
        </>
      ) : null}

      <p className="m-label">{t('layout.sections')}</p>
      <p className="m-help">{t('layout.sectionsHint')}</p>
      <ul className="m-card rt-list">
        {listed.map((id, i) => {
          const label = t(`layout.section.${id}`);
          return (
            <li key={id} className="rt-event">
              <label className="m-check" style={{ flex: 1 }}>
                <input type="checkbox" checked={!hidden.has(id)} onChange={(e) => set({ hidden: e.target.checked ? [...hidden].filter((x) => x !== id) : [...hidden, id] })} />
                <span>{label}</span>
              </label>
              <IconButton icon="chevron-up" label={t('layout.up', { name: label })} disabled={i === 0} onClick={() => move(id, -1)} />
              <IconButton icon="chevron-down" label={t('layout.down', { name: label })} disabled={i === listed.length - 1} onClick={() => move(id, 1)} />
            </li>
          );
        })}
      </ul>
      {layout.order || layout.hidden ? (
        <button type="button" className="m-button m-button--wide" onClick={() => set({ order: undefined, hidden: undefined })}>
          {t('layout.reset')}
        </button>
      ) : null}
    </div>
  );
}
