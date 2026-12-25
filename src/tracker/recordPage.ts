// One application as a page to keep, print or show to someone: what happened when, the job, the letter and the questions.
// Notes, pay and people are only on it when the applicant asks for them, and the account used on the site never is. Pure.
import type { MessageKey, MessageParams } from '../i18n';
import { escHtml } from '../templates/renderHtml';
import { formatPay, yearlyPay } from './offers';
import { hasEnded, stageOf } from './ending';
import type { ApplicationRecord } from './schema';

type Say = (key: MessageKey, params?: MessageParams) => string;

export interface RecordPageOptions {
  t: Say;
  language: 'zh' | 'en';
  /** Also the applicant's own notes, the offer and the people. */
  own: boolean;
}

interface Moment {
  at: string;
  what: string;
  more: string[];
}

const pad = (n: number): string => String(n).padStart(2, '0');
const stamp = (epoch: number): string => {
  const d = new Date(epoch);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** States, dates and fills in the order they happened. */
export function momentsOf(record: ApplicationRecord, t: Say, own: boolean): Moment[] {
  const out: Moment[] = [];
  const log = record.log ?? [];
  if (log.length === 0) out.push({ at: stamp(record.statusAt), what: t(`options.tracker.status.${record.status}`), more: [] });
  for (const entry of log) out.push({ at: stamp(entry.at), what: t(`options.tracker.status.${entry.status}`), more: [] });
  for (const fill of record.history) {
    if (!fill.undone) out.push({ at: stamp(fill.at), what: t('page.filled', { n: fill.filled }), more: fill.variantTitle ? [fill.variantTitle] : [] });
  }
  for (const e of record.events ?? []) {
    out.push({
      at: `${e.date}${e.time ? ` ${e.time}` : ''}`,
      what: [t(`tracker.kind.${e.kind}`), e.title, e.result ? t(`tracker.result.${e.result}`) : ''].filter(Boolean).join(' · '),
      more: own ? [e.place, e.notes].map((x) => x.trim()).filter(Boolean) : [],
    });
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

const paragraphs = (text: string): string =>
  text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<p>${escHtml(line)}</p>`)
    .join('');

export function renderRecordHtml(record: ApplicationRecord, { t, language, own }: RecordPageOptions): string {
  const name = [record.company || record.host, record.position].filter(Boolean).join(' · ');
  const section = (title: string, body: string): string => (body ? `<section><h2>${escHtml(title)}</h2>${body}</section>` : '');
  const state = record.outcome && record.outcome !== 'pending' ? t(`options.tracker.outcome.${record.outcome}`) : t(`options.tracker.status.${record.status}`);
  const facts: [string, string][] = [
    [t('options.tracker.status'), state],
    [t('options.tracker.deadline'), record.deadline ? [record.deadline.date, record.deadline.time].filter(Boolean).join(' ') : ''],
    [t('tracker.job.city'), record.job?.city ?? ''],
    [t('tracker.job.salary'), record.job?.salary ?? ''],
    [t('page.resume'), record.variantTitle ?? ''],
    [t('page.link'), record.url],
  ];
  const timeline = momentsOf(record, t, own)
    .map((m) => `<li><time>${escHtml(m.at)}</time><div><strong>${escHtml(m.what)}</strong>${m.more.map((x) => `<p>${escHtml(x)}</p>`).join('')}</div></li>`)
    .join('');
  const asked = (record.events ?? [])
    .flatMap((e) => e.asked ?? [])
    .map((a) => `<li><strong>${escHtml(a.question)}</strong>${own ? paragraphs(a.note) : ''}</li>`)
    .join('');
  const tasks = (record.tasks ?? []).map((x) => `<li>${x.done ? '☑' : '☐'} ${escHtml(x.text)}${x.due ? ` <span class="soft">${escHtml(x.due)}</span>` : ''}</li>`).join('');
  const offer = own ? record.offer : undefined;
  const year = offer ? yearlyPay(offer) : null;
  const offerFacts: [string, string][] = offer
    ? [
        [t('offer.year'), year === null ? '' : formatPay(year, offer.currency, language)],
        [t('offer.start'), offer.startDate],
        [t('offer.hours'), offer.hours],
      ]
    : [];
  const people = own ? (record.people?.contacts ?? []).map((p) => [p.name, p.role, p.email, p.phone].filter(Boolean).join(' · ')).filter(Boolean) : [];
  const table = (rows: [string, string][]): string => {
    const cells = rows.filter(([, value]) => value.trim()).map(([k, v]) => `<dt>${escHtml(k)}</dt><dd>${escHtml(v)}</dd>`);
    return cells.length > 0 ? `<dl>${cells.join('')}</dl>` : '';
  };
  const { ending } = record;
  const stage = hasEnded(record) ? stageOf(record) : null;
  const ended = ending
    ? table([
        [t('ending.stage'), stage ? t(`ending.stage.${stage}`) : ''],
        [t(record.outcome === 'withdrawn' ? 'ending.whyMine' : 'ending.why'), ending.reasons.map((r) => t(`ending.reason.${r}`)).join(language === 'zh' ? '、' : ', ')],
        [t('ending.lesson'), ending.lesson],
      ])
    : '';
  return `<!doctype html>
<html lang="${language === 'zh' ? 'zh-CN' : 'en'}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escHtml(name)}</title>
<style>
@page { size: A4; margin: 16mm; }
body { margin: 0 auto; max-width: 178mm; color: #1d1d1f; background: #fff; font: 10.5pt/1.55 'Noto Sans SC','PingFang SC','Microsoft YaHei',Calibri,'Segoe UI',sans-serif; overflow-wrap: anywhere; }
h1 { margin: 0 0 4mm; font-size: 17pt; line-height: 1.25; }
h2 { margin: 7mm 0 2mm; padding-bottom: 1mm; border-bottom: 1px solid #c7c7cc; font-size: 12pt; break-after: avoid; }
p { margin: 0 0 1.5mm; }
ul { margin: 0; padding-left: 5mm; } li { margin-bottom: 1mm; }
dl { display: grid; grid-template-columns: max-content 1fr; gap: 1mm 5mm; margin: 0; } dt, .soft, time { color: #55555a; } dd { margin: 0; }
.when { list-style: none; padding: 0; } .when li { display: grid; grid-template-columns: 9.5em 1fr; gap: 4mm; break-inside: avoid; }
.plain { list-style: none; padding: 0; }
@media screen { body { padding: 24px; } }
</style>
</head>
<body>
<h1>${escHtml(name)}</h1>
${table(facts)}
${section(t('page.when'), timeline ? `<ul class="when">${timeline}</ul>` : '')}
${section(t('task.title'), tasks ? `<ul class="plain">${tasks}</ul>` : '')}
${section(t('company.asked'), asked ? `<ul>${asked}</ul>` : '')}
${own ? section(t('offer.title'), table(offerFacts) + paragraphs(offer?.notes ?? '')) : ''}
${section(t('company.people'), people.length > 0 ? `<ul>${people.map((p) => `<li>${escHtml(p)}</li>`).join('')}</ul>` : '')}
${own ? section(t('options.tracker.notes'), paragraphs(record.notes)) : ''}
${own ? section(t('ending.title'), ended) : ''}
${section(t('letter.title'), paragraphs(record.letter?.text ?? ''))}
${own ? section(t('sentCopy.title'), (record.sent?.rows ?? []).map((r) => `<p class="soft">${escHtml(r.label)}</p>${paragraphs(r.value)}`).join('')) : ''}
${section(t('tracker.job.title'), paragraphs(record.job?.text ?? ''))}
</body>
</html>`;
}
