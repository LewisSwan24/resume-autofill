// Options tab: how the resume looks on paper, a preview the size of the page, and Word, PDF and JSON Resume files of it.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage, useT } from '../../src/i18n';
import { toJsonResume } from '../../src/import/jsonResume';
import { LAYOUT_ACCENTS, LAYOUT_SIZES, materializeResume, type LayoutSection, type Resume, type ResumeLayout } from '../../src/schema';
import { getFile } from '../../src/storage';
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
} from '../../src/templates';
import { renderResumeText } from '../../src/templates/renderText';
import { useToast } from './ui/Toast';
import { DOCX_TYPE, fileNameOf, saveBytes } from './output';
import { Button, Checkbox, EmptyState, Field, IconButton, Notice, SelectInput, Switch } from './ui/controls';
import { ContactCard } from '../../src/ui/ContactCard';

interface TemplatesPanelProps {
  resume: Resume | null;
  allResumes?: readonly Resume[];
  /** The layout belongs to the resume and is kept with it. */
  onLayout: (layout: ResumeLayout) => void;
}

/** The photo of the attachments, ready for the page; `failed` when there is one that cannot be drawn. */
function usePhoto(fileId: string | undefined, wanted: boolean): { photo: ResumePhoto | null; failed: boolean } {
  const [state, setState] = useState<{ photo: ResumePhoto | null; failed: boolean }>({ photo: null, failed: false });
  useEffect(() => {
    let gone = false;
    setState({ photo: null, failed: false });
    if (!fileId || !wanted) return;
    void (async () => {
      const file = await getFile(fileId).catch(() => undefined);
      const photo = file ? await preparePhoto(new Uint8Array(await file.blob.arrayBuffer()), file.type) : null;
      if (!gone) setState({ photo, failed: photo === null });
    })();
    return () => {
      gone = true;
    };
  }, [fileId, wanted]);
  return state;
}

export function TemplatesPanel({ resume, allResumes, onLayout }: TemplatesPanelProps) {
  const t = useT();
  const toast = useToast();
  const [exportingDocx, setExportingDocx] = useState(false);
  const [pages, setPages] = useState<number | null>(null);
  const [scale, setScale] = useState(1);
  const [fitSaid, setFitSaid] = useState<string | null>(null);
  const language = useLanguage();
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  const effectiveResume = useMemo(() => (resume ? materializeResume(resume, allResumes ?? [resume]) : null), [resume, allResumes]);
  const layout = useMemo(() => effectiveResume?.layout ?? defaultLayout(), [effectiveResume?.layout]);
  const photoId = effectiveResume?.attachments.photoFileId;
  const { photo, failed } = usePhoto(photoId, layout.photo);
  const html = useMemo(() => (effectiveResume ? renderResumeHtml(effectiveResume, layout, photo) : ''), [effectiveResume, layout, photo]);
  const filled = useMemo(() => (effectiveResume ? filledSections(effectiveResume) : new Set<LayoutSection>()), [effectiveResume]);

  // The page is drawn at its real size and shown as wide as there is room.
  const hasResume = effectiveResume !== null;
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const fit = () => setScale(Math.min(1, box.clientWidth / PAGE.width));
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    return () => observer.disconnect();
  }, [hasResume]);

  if (!effectiveResume) {
    return <EmptyState icon="file-earmark-text">{t('options.templates.noResume')}</EmptyState>;
  }

  const name = resumeFullName(effectiveResume) || effectiveResume.title;
  const set = (change: Partial<ResumeLayout>) => onLayout({ ...layout, ...change });
  const order = orderOf(layout);
  const hidden = new Set(hiddenOf(layout));
  const listed = order.filter((id) => filled.has(id));
  const move = (id: LayoutSection, by: -1 | 1) => {
    const other = listed[listed.indexOf(id) + by];
    if (other) set({ order: order.map((x) => (x === id ? other : x === other ? id : x)) });
  };

  const downloadDocx = async () => {
    setExportingDocx(true);
    try {
      saveBytes(await renderResumeDocx(effectiveResume, layout, photo), `${fileNameOf(name)}.docx`, DOCX_TYPE);
    } finally {
      setExportingDocx(false);
    }
  };
  const printPdf = () => {
    const win = iframeRef.current?.contentWindow;
    win?.focus();
    win?.print();
  };
  const fit = (target: number) => {
    const doc = iframeRef.current?.contentDocument;
    if (!doc) return;
    const { step, longest } = fitToPages(doc, layout, target);
    if (step) set(step);
    setFitSaid(step ? t('fit.done') : t('fit.cannot', { list: longest.map((id) => t(`layout.section.${id}`)).join(language === 'zh' ? '、' : ', ') }));
  };
  const height = pages === null ? PAGE.height : Math.max(PAGE.height, Math.round(pages * (PAGE.height - PAGE.margin * 2)) + PAGE.margin * 2);

  return (
    <div className="raf-form-stack">
      <Notice>{t('options.templates.lead')}</Notice>

      <div className="raf-tpl-grid" role="radiogroup" aria-label={t('options.templates.select')}>
        {RESUME_TEMPLATES.map((tpl) => {
          const selected = tpl.id === layout.template;
          return (
            <button key={tpl.id} type="button" role="radio" aria-checked={selected} className={`raf-tpl-card${selected ? ' is-selected' : ''}`} onClick={() => set({ template: tpl.id })}>
              <strong className="raf-tpl-card__title">{t(tpl.nameKey)}</strong>
              <span className="raf-tpl-card__desc">{t(tpl.descKey)}</span>
            </button>
          );
        })}
      </div>

      <div className="raf-pair raf-pair--3">
        <Field label={t('layout.size')}>
          {(c) => (
            <SelectInput {...c} value={layout.size} onChange={(e) => set({ size: e.target.value as ResumeLayout['size'] })}>
              {LAYOUT_SIZES.map((v) => (
                <option key={v} value={v}>
                  {t(`layout.size.${v}`)}
                </option>
              ))}
            </SelectInput>
          )}
        </Field>
        <Field label={t('layout.spacing')}>
          {(c) => (
            <SelectInput {...c} value={layout.spacing} onChange={(e) => set({ spacing: e.target.value as ResumeLayout['spacing'] })}>
              {LAYOUT_SIZES.map((v) => (
                <option key={v} value={v}>
                  {t(`layout.spacing.${v}`)}
                </option>
              ))}
            </SelectInput>
          )}
        </Field>
        <Field label={t('layout.accent')}>
          {(c) => (
            <SelectInput {...c} value={layout.accent} onChange={(e) => set({ accent: e.target.value as ResumeLayout['accent'] })}>
              {LAYOUT_ACCENTS.map((v) => (
                <option key={v} value={v}>
                  {t(`layout.accent.${v}`)}
                </option>
              ))}
            </SelectInput>
          )}
        </Field>
      </div>
      <Switch label={t('layout.photo')} help={t('layout.photoHint')} checked={layout.photo} onChange={(photoOn) => set({ photo: photoOn })} />
      {layout.photo && !photoId ? <Notice>{t('layout.noPhoto')}</Notice> : null}
      {failed ? <Notice tone="danger">{t('layout.photoFailed')}</Notice> : null}

      <details className="raf-tracker-job">
        <summary>{t('layout.sections')}</summary>
        <div className="raf-form-stack">
          <p className="raf-caption">{t('layout.sectionsHint')}</p>
          <ul className="raf-layout-list">
            {listed.map((id, i) => {
              const label = t(`layout.section.${id}`);
              return (
                <li key={id} className="raf-layout-row">
                  <Checkbox label={label} checked={!hidden.has(id)} onChange={(on) => set({ hidden: on ? [...hidden].filter((x) => x !== id) : [...hidden, id] })} />
                  <span className="raf-row">
                    <IconButton icon="chevron-up" label={t('layout.up', { name: label })} disabled={i === 0} onClick={() => move(id, -1)} />
                    <IconButton icon="chevron-down" label={t('layout.down', { name: label })} disabled={i === listed.length - 1} onClick={() => move(id, 1)} />
                  </span>
                </li>
              );
            })}
          </ul>
          {layout.order || layout.hidden ? (
            <div className="raf-row">
              <Button icon="arrow-counterclockwise" onClick={() => set({ order: undefined, hidden: undefined })}>
                {t('layout.reset')}
              </Button>
            </div>
          ) : null}
        </div>
      </details>

      <div className="raf-row">
        <Button icon="download" variant="primary" disabled={exportingDocx} onClick={() => void downloadDocx()}>
          {t('options.templates.exportDocx')}
        </Button>
        <Button icon="file-earmark-text" onClick={printPdf}>
          {t('options.templates.exportPrint')}
        </Button>
        <Button
          icon="download"
          onClick={() => saveBytes(new TextEncoder().encode(JSON.stringify(toJsonResume(effectiveResume, resumeFullName(effectiveResume)), null, 2)), `${fileNameOf(name)}.json`, 'application/json')}
        >
          {t('jsonResume.export')}
        </Button>
        <Button icon="download" onClick={() => saveBytes(new TextEncoder().encode(renderResumeText(effectiveResume, layout)), `${fileNameOf(name)}.txt`, 'text/plain')}>
          {t('plainText.save')}
        </Button>
        <Button
          icon="copy"
          onClick={() =>
            void navigator.clipboard.writeText(renderResumeText(effectiveResume, layout)).then(
              () => toast.push({ text: t('library.copied') }),
              () => toast.push({ text: t('library.copyFailed'), danger: true }),
            )
          }
        >
          {t('plainText.copy')}
        </Button>
      </div>
      {pages !== null ? (
        <div className="raf-row">
          <span className="raf-caption" role="status">
            {t(pages > 1 && pages < 1.6 ? 'layout.pagesOver' : 'layout.pages', { n: pages })}
          </span>
          {pages > 1 ? <Button onClick={() => fit(1)}>{t('fit.one')}</Button> : null}
          {pages > 2 ? <Button onClick={() => fit(2)}>{t('fit.two')}</Button> : null}
        </div>
      ) : null}
      {fitSaid ? <Notice>{fitSaid}</Notice> : null}
      <ContactCard resume={effectiveResume} classes={{ box: 'raf-form-stack', note: 'raf-caption' }} />

      <div ref={boxRef} className="raf-tpl-preview" style={{ height: Math.round(height * scale) }}>
        <iframe
          ref={iframeRef}
          className="raf-tpl-frame"
          title={t('options.templates.preview')}
          srcDoc={html}
          style={{ width: PAGE.width, height, transform: `scale(${scale})` }}
          onLoad={(e) => {
            const body = e.currentTarget.contentDocument?.body;
            if (body) setPages(pagesOf(body.getBoundingClientRect().height));
          }}
        />
      </div>
    </div>
  );
}
