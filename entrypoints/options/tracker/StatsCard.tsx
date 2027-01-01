// How the applications are doing: how far they got, which resume version did better, and which have gone quiet.
import { useMemo, type ReactNode } from 'react';
import { useLanguage, useT, type MessageKey } from '../../../src/i18n';
import { computeTrackerAnalytics, paceOf, type ApplicationRecord } from '../../../src/tracker';
import { EndingStats } from '../../../src/ui/EndingStats';
import { SourceStats } from '../../../src/ui/SourceStats';
import { WeekGoal } from '../../../src/ui/WeekGoal';
import { WeekReview } from '../../../src/ui/WeekReview';
import { Badge, Notice } from '../ui/controls';
import { formatDay } from './labels';

const FUNNEL_STAGE_KEY = {
  wish: 'options.tracker.funnel.wish',
  filling: 'options.tracker.funnel.filling',
  submitted: 'options.tracker.funnel.submitted',
  interview: 'options.tracker.funnel.interview',
  offer: 'options.tracker.funnel.offer',
} as const satisfies Record<string, MessageKey>;

/** The funnel and the week's goal; `children` go with the rest, folded. */
export function StatsCard({ records, goal, onGoal, children }: { children?: ReactNode; records: readonly ApplicationRecord[]; goal?: number | undefined; onGoal?: ((goal: number | undefined) => void) | undefined }) {
  const t = useT();
  const language = useLanguage();
  const analytics = useMemo(() => computeTrackerAnalytics(records), [records]);
  const pace = useMemo(() => paceOf(records), [records]);
  const most = Math.max(1, ...pace.weeks.map((w) => w.sent));
  return (
    <section className="raf-analytics-card" aria-label={t('options.tracker.analyticsTitle')}>
      <div className="raf-analytics-header">
        <strong>{t('options.tracker.analyticsTitle')}</strong>
        {analytics.submitted > 0 ? (
          <Badge>{t('options.tracker.analyticsSummary', { sent: analytics.submitted, interviewRate: analytics.interviewRate, offerRate: analytics.offerRate })}</Badge>
        ) : null}
      </div>

      <svg
        className="raf-funnel-svg"
        viewBox="0 0 420 125"
        role="img"
        aria-label={t('options.tracker.analyticsTitle')}
      >
        {analytics.funnel.map((step, i) => {
          const y = i * 24 + 6;
          const barWidth = Math.max(0, Math.round((step.percentOfTotal / 100) * 240));
          return (
            <g key={step.stage} transform={`translate(0, ${y})`}>
              <text className="raf-funnel-label" x={0} y={13}>
                {t(FUNNEL_STAGE_KEY[step.stage])}
              </text>
              <rect className="raf-funnel-track" x={76} y={2} width={240} height={14} rx={4} />
              {barWidth > 0 ? <rect className="raf-funnel-bar" x={76} y={2} width={barWidth} height={14} rx={4} /> : null}
              <text className="raf-funnel-value" x={324} y={13}>
                {step.count} ({step.percentOfTotal}%)
              </text>
            </g>
          );
        })}
      </svg>

      {onGoal ? (
        <WeekGoal goal={goal} sent={pace.weeks.at(-1)?.sent ?? 0} classes={{ box: 'raf-form-stack', label: 'raf-field__label', input: 'raf-input', button: 'raf-btn', note: 'raf-field__help', row: 'raf-row' }} onGoal={onGoal} />
      ) : null}
      <details className="raf-tracker-job">
        <summary>{t('pace.more')}</summary>
        <WeekReview records={records} classes={{ box: 'raf-form-stack', title: 'raf-caption', list: 'raf-variant-list', note: 'raf-caption', button: 'raf-btn', row: 'raf-row' }} />
        {pace.sent > 0 ? (
          <div className="raf-form-stack">
            <strong className="raf-caption">{t('pace.title')}</strong>
            <ol className="raf-weeks">
              {pace.weeks.map((w, i) => {
                const name = t('pace.week', { date: formatDay(w.monday, language), n: w.sent });
                return (
                  <li key={w.monday} title={name}>
                    <span className="raf-visually-hidden">{name}</span>
                    <span aria-hidden="true">{w.sent || ''}</span>
                    <span className="raf-weeks__bar" aria-hidden="true" style={{ height: Math.round((w.sent / most) * 56) }} />
                    <span className="raf-caption" aria-hidden="true">
                      {i === pace.weeks.length - 1 ? t('pace.this') : `${Number(w.monday.slice(5, 7))}/${Number(w.monday.slice(8))}`}
                    </span>
                  </li>
                );
              })}
            </ol>
            <p className="raf-caption">
              {t('pace.answers', { sent: pace.sent, n: pace.answered })} {pace.medianDays === null ? '' : t('pace.median', { n: pace.medianDays })}
            </p>
            {pace.sites.length > 1 && pace.answered > 0 ? (
              <>
                <strong className="raf-caption">{t('pace.sites')}</strong>
                <ul className="raf-variant-list">
                  {pace.sites.map((s) => (
                    <li key={s.host} className="raf-caption">
                      {t('pace.site', { host: s.host, n: s.answered, sent: s.sent })}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </div>
        ) : null}

        <SourceStats records={records} classes={{ box: 'raf-form-stack', title: 'raf-caption', list: 'raf-variant-list', note: 'raf-caption' }} />

        <EndingStats records={records} classes={{ box: 'raf-form-stack', title: 'raf-caption', list: 'raf-variant-list', note: 'raf-caption' }} />

        {children}

        {analytics.byVariant.length > 0 ? (
          <div className="raf-form-stack">
            <strong className="raf-caption">{t('options.tracker.variantTableTitle')}</strong>
            <ul className="raf-variant-list">
              {analytics.byVariant.map((v) => (
                <li key={v.variantKey} className="raf-caption">
                  {t('options.tracker.variantRow', {
                    label: v.variantKey === 'unattributed' ? t('options.tracker.variantNone') : v.label,
                    apps: v.applications,
                    interviewRate: v.interviewRate,
                    offerRate: v.offerRate,
                  })}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {analytics.staleRecords.length > 0 ? (
          <Notice tone="info">
            {t('options.tracker.staleAlert', {
              n: analytics.staleRecords.length,
              list: analytics.staleRecords
                .slice(0, 3)
                .map((r) => r.company || r.id)
                .join(', '),
            })}
          </Notice>
        ) : null}
      </details>
    </section>
  );
}
