// "At most two positions each", "wait six months": what this company says, and how many of the applicant's have gone
// there. Shared by the extension and the phone app.
import { useMemo } from 'react';
import { useLanguage, useT } from '../i18n';
import { companyStanding } from '../tracker/companyLimit';
import type { ApplicationRecord } from '../tracker/schema';

interface Props {
  records: readonly ApplicationRecord[];
  company: string;
  text: string;
  /** This application's own record, which is not counted as another one. */
  except?: string | undefined;
  now: number;
  classes: { box?: string; label?: string; note?: string };
}

export function CompanyLimit({ records, company, text, except, now, classes }: Props) {
  const t = useT();
  const language = useLanguage();
  const standing = useMemo(() => companyStanding(records, company, text, now, except), [records, company, text, now, except]);
  if (!standing) return null;
  const { most, wait, sent, openFrom } = standing;
  const names = sent.slice(0, 4).map((r) => r.position).filter(Boolean).join(language === 'zh' ? '、' : ', ');
  return (
    <div className={classes.box}>
      {most ? (
        <p className={sent.length >= most.n ? classes.label : classes.note} title={most.said}>
          {t('limit.most', { n: most.n })} {sent.length === 0 ? t('limit.none') : t(sent.length >= most.n ? 'limit.full' : 'limit.sent', { n: sent.length })}
          {names ? ` ${t('limit.names', { names })}` : ''}
        </p>
      ) : null}
      {wait ? (
        <p className={openFrom ? classes.label : classes.note} title={wait.said}>
          {t('limit.wait', { n: wait.months })} {openFrom ? t('limit.openFrom', { date: openFrom }) : ''}
        </p>
      ) : null}
    </div>
  );
}
