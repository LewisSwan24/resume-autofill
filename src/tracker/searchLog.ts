// The job search over some weeks as one table to print or hand in: what was applied for and when, interviews and tests,
// and what came of it. For a careers office, an agency or the applicant. Only dates the list itself holds are on it, and
// notes, pay and people never are. Pure.
import type { MessageKey, MessageParams } from '../i18n';
import { escHtml } from '../templates/renderHtml';
import { wallClock } from './events';
import { sentAt } from './pace';
import type { ApplicationRecord } from './schema';

type Say = (key: MessageKey, params?: MessageParams) => string;

export interface SearchLogLine {
  /** Local day. */
  date: string;
  kind: 'sent' | 'test' | 'interview' | 'offer' | 'other';
  company: string;
  position: string;
  host: string;
  /** What is known of it now. */
  state: string;
}

const inside = (date: string, from: string, to: string): boolean => date >= from && date <= to;

/** Oldest first. An application whose sending was never noted is left out rather than dated by guess. */
export function searchLogLines(records: readonly ApplicationRecord[], from: string, to: string, today: string, t: Say): SearchLogLine[] {
  const out: SearchLogLine[] = [];
  for (const r of records) {
    const who = { company: r.company || r.host, position: r.position, host: r.host };
    const now = r.outcome && r.outcome !== 'pending' ? t(`options.tracker.outcome.${r.outcome}`) : t(`options.tracker.status.${r.status}`);
    const sent = sentAt(r);
    const day = sent === null ? '' : wallClock(sent).slice(0, 10);
    if (day && inside(day, from, to)) out.push({ ...who, date: day, kind: 'sent', state: now });
    for (const e of r.events ?? []) {
      // What is still to come has not been done yet.
      if (e.date > today || !inside(e.date, from, to)) continue;
      const kind = e.kind === 'test' || e.kind === 'interview' || e.kind === 'offer' ? e.kind : 'other';
      out.push({ ...who, date: e.date, kind, state: [e.title, e.result ? t(`tracker.result.${e.result}`) : ''].filter(Boolean).join(' · ') });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.company.localeCompare(b.company));
}

export function renderSearchLog(lines: readonly SearchLogLine[], o: { name: string; from: string; to: string; language: 'zh' | 'en'; t: Say }): string {
  const { t } = o;
  const count = (kind: SearchLogLine['kind']) => lines.filter((l) => l.kind === kind).length;
  const totals = [t('log.total.sent', { n: count('sent') }), t('log.total.test', { n: count('test') }), t('log.total.interview', { n: count('interview') })].join(' · ');
  const rows = lines
    .map((l) => `<tr><td>${escHtml(l.date)}</td><td>${escHtml(t(`log.kind.${l.kind}`))}</td><td>${escHtml(l.company)}</td><td>${escHtml(l.position)}</td><td>${escHtml(l.host)}</td><td>${escHtml(l.state)}</td></tr>`)
    .join('');
  const heads = (['date', 'what', 'company', 'position', 'site', 'state'] as const).map((k) => `<th scope="col">${escHtml(t(`log.col.${k}`))}</th>`).join('');
  return `<!doctype html>
<html lang="${o.language === 'zh' ? 'zh-CN' : 'en'}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escHtml(t('log.heading'))}</title>
<style>
@page { size: A4; margin: 14mm; }
body { margin: 0 auto; max-width: 182mm; color: #1d1d1f; background: #fff; font: 9.5pt/1.45 'Noto Sans SC','PingFang SC','Microsoft YaHei',Calibri,'Segoe UI',sans-serif; overflow-wrap: anywhere; }
h1 { margin: 0 0 1mm; font-size: 16pt; line-height: 1.25; }
p { margin: 0 0 3mm; color: #55555a; }
table { width: 100%; border-collapse: collapse; }
thead { display: table-header-group; }
th { text-align: left; font-weight: 600; }
th, td { padding: 1.4mm 2mm 1.4mm 0; border-bottom: 1px solid #c7c7cc; vertical-align: top; }
tr { break-inside: avoid; }
td:first-child { white-space: nowrap; }
@media screen { body { padding: 24px; } }
</style>
</head>
<body>
<h1>${escHtml(t('log.heading'))}</h1>
<p>${escHtml([o.name, `${o.from} – ${o.to}`].filter(Boolean).join(' · '))}<br />${escHtml(totals)}</p>
<table><thead><tr>${heads}</tr></thead><tbody>${rows}</tbody></table>
</body>
</html>`;
}
