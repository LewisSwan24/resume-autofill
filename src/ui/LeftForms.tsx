// The forms left half done: where each stopped and what was still open, with the way back. Shared by the side panel, the
// options page and the phone.
import { useLanguage, useT } from '../i18n';
import type { SectionKey } from '../schema';
import type { ApplicationRecord, Paused } from '../tracker/schema';
import { sectionLabelKey } from './entryText';

type Left = ApplicationRecord & { paused: Paused };

interface Props {
  forms: readonly Left[];
  /** Left out where the person is on that very page. */
  onOpen?: ((form: Left) => void) | undefined;
  onForget: (form: Left) => void;
  /** With a title where they stand in a list, without one on the form itself. */
  title?: boolean;
  classes: { box: string; title: string; note: string; list: string; row: string; button: string; open: string };
}

export function LeftForms({ forms, onOpen, onForget, title = true, classes: c }: Props) {
  const t = useT();
  const language = useLanguage();
  if (forms.length === 0) return null;
  const comma = language === 'zh' ? '、' : ', ';
  const day = (at: number) => new Date(at).toLocaleDateString(language === 'zh' ? 'zh-CN' : 'en-AU', { month: 'long', day: 'numeric' });
  return (
    <section className={c.box} aria-label={t('paused.list')}>
      {title ? <h3 className={c.title}>{t('paused.list')}</h3> : null}
      <ul className={c.list}>
        {forms.map((form) => {
          const { at, page, sections, open, more } = form.paused;
          const name = [form.company || form.host, form.position].filter(Boolean).join(' · ');
          const parts = sections.map((s) => t(sectionLabelKey(s as SectionKey))).join(comma);
          return (
            <li key={form.id}>
              <strong style={{ overflowWrap: 'anywhere' }}>{name}</strong>
              <div>{parts ? t('paused.whereParts', { day: day(at), page, parts }) : t('paused.where', { day: day(at), page })}</div>
              <div className={c.note} style={{ overflowWrap: 'anywhere' }}>
                {open.length === 0 ? t('paused.nothingOpen') : t(more > 0 ? 'paused.openMore' : 'paused.open', { list: open.join(comma), n: open.length + more })}
              </div>
              <div className={c.row}>
                {onOpen ? (
                  <button type="button" className={c.open} aria-label={`${t('paused.go')} ${name}`} onClick={() => onOpen(form)}>
                    {t('paused.go')}
                  </button>
                ) : null}
                <button type="button" className={c.button} aria-label={`${t('paused.forget')} ${name}`} onClick={() => onForget(form)}>
                  {t('paused.forget')}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
