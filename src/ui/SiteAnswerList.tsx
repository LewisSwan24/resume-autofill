// What was answered on each employer's site, to look through and to drop. Shared by the extension and the phone app.
import { useT } from '../i18n';
import { dropSiteAnswer, type SiteAnswer } from '../library/siteAnswers';

interface Props {
  list: readonly SiteAnswer[] | undefined;
  classes: { box?: string; title?: string; note?: string; row?: string; button: string };
  onChange: (list: SiteAnswer[]) => void;
}

export function SiteAnswerList({ list, classes, onChange }: Props) {
  const t = useT();
  if (!list?.length) return null;
  const sites = [...new Set(list.map((a) => a.site))];
  return (
    <details className={classes.box}>
      <summary className={classes.title}>{t('site.title', { n: list.length })}</summary>
      <p className={classes.note}>{t('site.lead')}</p>
      {sites.map((site) => (
        <div key={site}>
          <strong>{site}</strong>
          {list
            .filter((a) => a.site === site)
            .map((a) => (
              <div key={a.question} className={classes.row}>
                <span>
                  {a.question}
                  <span className={classes.note}> {a.answer}</span>
                </span>
                <button type="button" className={classes.button} aria-label={t('site.dropOne', { question: a.question })} onClick={() => onChange(dropSiteAnswer(list, a))}>
                  {t('site.drop')}
                </button>
              </div>
            ))}
        </div>
      ))}
    </details>
  );
}
