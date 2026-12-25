// The interview sheet on paper, to read on the way there.
import { escHtml } from '../templates/renderHtml';
import type { ApplicationRecord } from '../tracker/schema';
import type { InterviewSheet } from './sheet';

export interface SheetWords {
  title: string;
  when: string;
  place: string;
  job: string;
  wanted: string;
  notInResume: string;
  stories: string;
  results: string;
  noResult: string;
  questions: string;
  noAnswer: string;
  likely: string;
  asked: string;
  rounds: string;
  toAsk: string;
  notes: string;
  jobText: string;
}

const lines = (n: number): string => '<div class="line"></div>'.repeat(n);
const list = (items: readonly string[]): string => (items.length ? `<ul>${items.map((i) => `<li>${escHtml(i)}</li>`).join('')}</ul>` : '');

export function renderSheetHtml(sheet: InterviewSheet, record: ApplicationRecord, words: SheetWords, day: string, toAsk: readonly string[]): string {
  const { event } = sheet;
  const facts: [string, string][] = [
    [words.when, event ? [day, event.time, event.title].filter(Boolean).join(' · ') : ''],
    [words.place, event?.place ?? ''],
    [words.job, [record.position, record.job?.city, record.job?.salary].filter(Boolean).join(' · ')],
  ];
  const section = (title: string, body: string): string => (body ? `<section><h2>${escHtml(title)}</h2>${body}</section>` : '');
  const covered = sheet.wanted.filter((w) => w.at.length > 0);
  const gaps = sheet.wanted.filter((w) => w.at.length === 0);
  return `<!doctype html><html lang="${sheet.lang === 'zh' ? 'zh-CN' : 'en'}"><head><meta charset="utf-8"><title>${escHtml(`${words.title} ${record.company}`)}</title><style>
@page { size: A4; margin: 16mm; }
body { margin: 0 auto; max-width: 178mm; color: #1d1d1f; font: 10.5pt/1.55 'Noto Sans SC','PingFang SC','Microsoft YaHei',Calibri,'Segoe UI',sans-serif; }
h1 { margin: 0 0 2mm; font-size: 17pt; line-height: 1.25; }
h2 { margin: 6mm 0 2mm; padding-bottom: 1mm; border-bottom: 1px solid #c7c7cc; font-size: 12pt; break-after: avoid; }
h3 { margin: 3mm 0 1mm; font-size: 10.5pt; break-after: avoid; }
p, ul { margin: 0 0 1.5mm; } ul { padding-left: 5mm; } li { margin-bottom: .5mm; }
dl { display: grid; grid-template-columns: max-content 1fr; gap: 1mm 5mm; margin: 0; } dt { color: #55555a; } dd { margin: 0; }
.soft { color: #55555a; } .pre { white-space: pre-wrap; } .keep { break-inside: avoid; }
.line { height: 8mm; border-bottom: 1px solid #d5d5da; }
@media screen { body { padding: 24px; } }
</style></head><body>
<h1>${escHtml([record.company || record.host, record.position].filter(Boolean).join(' · '))}</h1>
<dl>${facts.filter(([, v]) => v).map(([k, v]) => `<dt>${escHtml(k)}</dt><dd>${escHtml(v)}</dd>`).join('')}</dl>
${section(
  words.wanted,
  `${covered.length ? `<ul>${covered.map((w) => `<li><b>${escHtml(w.word)}</b> <span class="soft">${escHtml(w.at.join(sheet.lang === 'zh' ? '、' : ', '))}</span></li>`).join('')}</ul>` : ''}${gaps.length ? `<p class="soft">${escHtml(words.notInResume)} ${escHtml(gaps.map((g) => g.word).join(sheet.lang === 'zh' ? '、' : ', '))}</p>` : ''}`,
)}
${section(
  words.stories,
  sheet.stories
    .map(
      (s) =>
        `<div class="keep"><h3>${escHtml(s.title)} <span class="soft">${escHtml(s.period)}</span></h3>${list(s.said)}<p><b>${escHtml(words.results)}</b> ${s.results.length ? '' : `<span class="soft">${escHtml(words.noResult)}</span>`}</p>${s.results.length ? list(s.results) : lines(1)}</div>`,
    )
    .join(''),
)}
${section(
  words.questions,
  sheet.questions
    .map((q) => `<div class="keep"><h3>${escHtml(q.question)}</h3>${q.answer ? `<p class="pre">${escHtml(q.answer.answer)}</p>` : `<p class="soft">${escHtml(words.noAnswer)}</p>${lines(2)}`}</div>`)
    .join(''),
)}
${section(
  words.likely,
  sheet.likely
    .map((q) => `<div class="keep"><h3>${escHtml(q.question)}</h3><p class="soft">${escHtml(q.why ?? '')}</p>${q.answer ? `<p class="pre">${escHtml(q.answer.answer)}</p>` : lines(2)}</div>`)
    .join(''),
)}
${section(words.asked, list(sheet.asked.map((a) => `${a.question} (${a.company})`)))}
${section(
  words.rounds,
  sheet.rounds
    .map((e) => `<div class="keep"><h3>${escHtml([e.date, e.title].filter(Boolean).join(' · '))}</h3>${e.notes ? `<p class="pre">${escHtml(e.notes)}</p>` : ''}${list((e.asked ?? []).map((a) => (a.note ? `${a.question} ${a.note}` : a.question)))}</div>`)
    .join(''),
)}
${section(words.toAsk, `${list(toAsk)}${lines(2)}`)}
${section(words.notes, `${event?.notes ? `<p class="pre">${escHtml(event.notes)}</p>` : ''}${lines(5)}`)}
${section(words.jobText, record.job?.text ? `<p class="pre soft">${escHtml(record.job.text)}</p>` : '')}
</body></html>`;
}
