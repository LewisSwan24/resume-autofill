// The person's own long-answer templates (求职信, 为什么选择我们, 个人优势, 职业规划), per resume language. A fill drafts
// these answers from them and the report sheet shows each draft before it goes into the page. A template left as the
// default is not stored, so a later default reaches it. One setting for the phone and the extension:
// profile.settings.answerTemplates, the same field the extension's options page edits.
import { useEffect, useId, useState } from 'react';
import { DEFAULT_TEMPLATES, TEMPLATE_KINDS, type TemplateKind, type TemplateLang } from '../../../../src/answers';
import type { AnswerTemplates } from '../../../../src/schema/resume';
import { useMT } from '../i18n';
import { Sheet } from '../ui';

const KIND_LABEL = {
  coverLetter: 'options.answers.kind.coverLetter',
  whyUs: 'options.answers.kind.whyUs',
  strengths: 'options.answers.kind.strengths',
  careerPlan: 'options.answers.kind.careerPlan',
} as const satisfies Record<TemplateKind, string>;

/** How many kinds, in both languages, are the person's own. */
export function ownTemplateCount(templates: AnswerTemplates | undefined): number {
  return (['zh', 'en'] as const).reduce((n, lang) => n + Object.values(templates?.[lang] ?? {}).filter((s) => typeof s === 'string').length, 0);
}

/** The templates with one kind of one language set, or back to its default (removed). */
export function withTemplate(templates: AnswerTemplates | undefined, lang: TemplateLang, kind: TemplateKind, text: string | null): AnswerTemplates {
  const own = { ...templates?.[lang] };
  if (text === null || text.trim() === '' || text === DEFAULT_TEMPLATES[lang][kind]) delete own[kind];
  else own[kind] = text;
  return { ...templates, [lang]: own };
}

export interface AnswerTemplatesSheetProps {
  open: boolean;
  value: AnswerTemplates | undefined;
  /** The interface language picks which resume language opens first. */
  uiLanguage: 'zh' | 'en';
  onChange: (templates: AnswerTemplates) => void;
  onClose: () => void;
}

export function AnswerTemplatesSheet({ open, value, uiLanguage, onChange, onClose }: AnswerTemplatesSheetProps) {
  const t = useMT();
  const id = useId();
  const [lang, setLang] = useState<TemplateLang>(uiLanguage);
  // Edits show at once; the stored profile catches up through onChange.
  const [templates, setTemplates] = useState(value);
  useEffect(() => {
    if (open) setTemplates(value);
    // Only on opening: while open, this sheet's own state is the newer one.
  }, [open]);

  const save = (kind: TemplateKind, text: string | null) => {
    const next = withTemplate(templates, lang, kind, text);
    setTemplates(next);
    onChange(next);
  };
  const own = templates?.[lang] ?? {};

  return (
    <Sheet open={open} title={t('m.templates.title')} onClose={onClose}>
      <div className="m-sheet-stack">
        <p className="m-help">{t('m.templates.lead')}</p>
        <span id={`${id}-lang`} className="m-label">
          {t('options.answers.lang')}
        </span>
        <div className="m-segmented" role="radiogroup" aria-labelledby={`${id}-lang`}>
          {(['zh', 'en'] as const).map((l) => (
            <button
              key={l}
              type="button"
              role="radio"
              aria-checked={lang === l}
              className={lang === l ? 'm-segment m-segment--on' : 'm-segment'}
              onClick={() => setLang(l)}
            >
              {t(l === 'zh' ? 'options.answers.langZh' : 'options.answers.langEn')}
            </button>
          ))}
        </div>
        <p className="m-help">{t('options.answers.placeholders')}</p>
        {TEMPLATE_KINDS.map((kind) => {
          const label = t(KIND_LABEL[kind]);
          const custom = own[kind];
          const fieldId = `${id}-${lang}-${kind}`;
          return (
            <div key={`${lang}:${kind}`} className="m-field">
              <label className="m-label" htmlFor={fieldId}>
                {label}
              </label>
              <textarea
                id={fieldId}
                className="m-input m-textarea"
                rows={5}
                spellCheck={false}
                maxLength={4000}
                value={custom ?? DEFAULT_TEMPLATES[lang][kind]}
                onChange={(e) => save(kind, e.target.value)}
              />
              {custom !== undefined ? (
                <button type="button" className="m-button m-button--small" aria-label={t('options.answers.restoreFor', { label })} onClick={() => save(kind, null)}>
                  {t('options.answers.restore')}
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
    </Sheet>
  );
}
