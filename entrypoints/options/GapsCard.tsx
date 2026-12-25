// What forms ask that this resume does not say yet, each a click from its box.
import { useEffect, useMemo, useState } from 'react';
import { gapsOf, type MetGaps, type ProfileTarget } from '../../src/editor';
import { useT } from '../../src/i18n';
import type { Resume } from '../../src/schema';
import { loadMetGaps } from '../../src/storage';
import { Button } from './ui/controls';

const SHOWN = 8;

export function GapsCard({ resume, onJump }: { resume: Resume; onJump: (target: ProfileTarget) => void }) {
  const t = useT();
  const [met, setMet] = useState<MetGaps>({});
  const [all, setAll] = useState(false);
  useEffect(() => {
    void loadMetGaps().then(setMet, () => undefined);
  }, []);
  const gaps = useMemo(() => gapsOf(resume, met), [resume, met]);
  if (gaps.length === 0) return null;
  const shown = all ? gaps : gaps.slice(0, SHOWN);
  return (
    <details className="raf-tracker-job" open={gaps.some((g) => g.times > 0) || undefined}>
      <summary>{t('gaps.title', { n: gaps.length })}</summary>
      <div className="raf-form-stack">
        <p className="raf-caption">{t('gaps.lead')}</p>
        <div className="raf-tracker-chips">
          {shown.map((g) => (
            <button key={g.key} type="button" className="raf-tracker-chip" onClick={() => onJump(g.target)}>
              {t(g.labelKey)}
              {g.times > 0 ? ` · ${t('gaps.times', { n: g.times })}` : ''}
            </button>
          ))}
        </div>
        {gaps.length > SHOWN && !all ? (
          <div className="raf-row">
            <Button onClick={() => setAll(true)}>{t('library.showMore', { n: gaps.length - SHOWN })}</Button>
          </div>
        ) : null}
      </div>
    </details>
  );
}
