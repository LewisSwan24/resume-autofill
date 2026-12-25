// The years of each skill, counted from the jobs and projects that name it. Shared by the extension and the phone app.
import { useMemo, useState } from 'react';
import { saysMore, skillUse, wholeYears, type SkillUse } from '../editor/skillYears';
import { useLanguage, useT } from '../i18n';
import type { Resume } from '../schema';

interface Props {
  resume: Pick<Resume, 'skills' | 'work' | 'projects'>;
  classes: { box: string; button: string; note: string; row: string };
  onUse: (years: { index: number; years: number }[]) => void;
}

export function SkillYears({ resume, classes: c, onUse }: Props) {
  const t = useT();
  const language = useLanguage();
  const [open, setOpen] = useState(false);
  const uses = useMemo(() => (open ? skillUse(resume, new Date()) : []), [open, resume]);
  if (!resume.skills.some((s) => s.name.trim())) return null;
  const list = (names: string[]): string => names.slice(0, 3).join(language === 'zh' ? '、' : ', ');
  const length = (months: number): string => {
    const [y, m] = [Math.floor(months / 12), months % 12];
    return [y > 0 ? t(y === 1 ? 'skillYears.year' : 'skillYears.years', { n: y }) : '', m > 0 ? t(m === 1 ? 'skillYears.month' : 'skillYears.months', { n: m }) : ''].filter(Boolean).join(language === 'zh' ? '' : ' ');
  };
  const ready = uses.filter((u) => u.stated === null && wholeYears(u.months) >= 1);
  const short = uses.filter((u) => u.stated === null && u.months > 0 && wholeYears(u.months) === 0);
  const over = uses.filter(saysMore);
  const unnamed = uses.filter((u) => u.months === 0);
  const line = (u: SkillUse): string => t('skillYears.line', { name: u.name, length: length(u.months), where: list(u.where) });
  return (
    <details className="raf-marks" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{t('skillYears.title')}</summary>
      {open ? (
        <div className={c.box}>
          <p className={c.note}>{t('skillYears.help')}</p>
          {ready.map((u) => (
            <div key={u.index} className={c.row}>
              <span>{line(u)}</span>
              <button type="button" className={c.button} onClick={() => onUse([{ index: u.index, years: wholeYears(u.months) }])}>
                {t(wholeYears(u.months) === 1 ? 'skillYears.useOne' : 'skillYears.use', { n: wholeYears(u.months) })}
              </button>
            </div>
          ))}
          {ready.length > 1 ? (
            <button type="button" className={c.button} onClick={() => onUse(ready.map((u) => ({ index: u.index, years: wholeYears(u.months) })))}>
              {t('skillYears.useAll', { n: ready.length })}
            </button>
          ) : null}
          {short.length > 0 ? <p className={c.note}>{t('skillYears.short', { list: short.map((u) => u.name).join(language === 'zh' ? '、' : ', ') })}</p> : null}
          {over.map((u) => (
            <p key={u.index} className={c.note}>
              {t('skillYears.over', { name: u.name, stated: u.stated ?? 0, length: length(u.months) })}
            </p>
          ))}
          {unnamed.length > 0 ? <p className={c.note}>{t('skillYears.unnamed', { list: unnamed.map((u) => u.name).join(language === 'zh' ? '、' : ', ') })}</p> : null}
          {uses.length > 0 && ready.length === 0 && short.length === 0 && over.length === 0 && unnamed.length === 0 ? <p role="status">{t('skillYears.none')}</p> : null}
        </div>
      ) : null}
    </details>
  );
}
