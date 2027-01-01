// "Answer the rest here": what the resume has no answer for, one list of questions, written into the page together. Then
// each answer can be kept for the next form. Nothing is written, sent or kept before the person presses. Shared by the side
// panel and the phone.
import { useCutRows } from './ReachAsk';
import { useEffect, useId, useState } from 'react';
import { openQuestions, rowsToAsk, type OpenQuestion } from '../editor/askOnce';
import { typedRows, type TypedRow, type TypedValue } from '../editor/typed';
import type { FieldReport } from '../engine/types';
import { useLanguage, useT } from '../i18n';
import { answeredBefore, earlierAnswers, firstChoice, type EarlierAnswer } from '../library/elsewhere';
import { siteOf } from '../library/siteAnswers';
import type { Profile } from '../schema';

interface Props {
  fields: readonly FieldReport[];
  /** What these boxes hold and take now. Null when the page did not answer. */
  read: (fields: readonly { frameId: number; fieldId: string }[]) => Promise<TypedValue[] | null>;
  /** True when the box took it. */
  fill: (field: FieldReport, text: string) => Promise<boolean>;
  show?: (field: FieldReport) => void;
  profile: () => Promise<Profile | null>;
  /** The resume the answers would be kept in. */
  resumeId: string | null;
  url: string;
  keep: (rows: readonly TypedRow[]) => Promise<boolean>;
  classes: { box: string; note: string; row: string; button: string; primary: string; field: string; label: string; input: string; area: string; link: string; list: string; check: string };
  onSay: (text: string) => void;
}

/** One question left is as easily answered on the page. */
const WORTH_ASKING = 2;

export function AskOnce({ fields, read, fill, show, profile, resumeId, url, keep, classes: c, onSay }: Props) {
  const t = useT();
  const language = useLanguage();
  const uid = useId();
  // The report as it was when the list was opened: a box that is answered leaves the live one.
  const [asked, setAsked] = useState<{ fields: readonly FieldReport[]; questions: OpenQuestion[]; elsewhere: number } | null>(null);
  /** What they told other employers to the same question. It goes into this list when pressed, and to the page only with the rest. */
  const [before, setBefore] = useState<ReadonlyMap<string, EarlierAnswer[]>>(new Map());
  const [answers, setAnswers] = useState<Readonly<Record<string, string>>>({});
  const [refused, setRefused] = useState<ReadonlySet<string>>(new Set());
  const [offered, setOffered] = useState<TypedRow[]>([]);
  /** None to begin with: what is kept is what they ask to keep. */
  const cut = useCutRows({ note: c.note, check: c.check });
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  /** How many of them were answered before, told from the names of the boxes alone. */
  const [ready, setReady] = useState(0);

  const waiting = rowsToAsk(fields);
  const names = JSON.stringify(waiting.map((f) => f.label));
  useEffect(() => {
    let live = true;
    const count = async () => {
      const mine = await profile().catch(() => null);
      if (live) setReady(mine ? (JSON.parse(names) as string[]).filter((label) => answeredBefore(label, mine, siteOf(url))).length : 0);
    };
    void count();
    return () => {
      live = false;
    };
    // `profile` is a new function at every render; what it gives matters only when the questions change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [names, url]);
  if (!asked && waiting.length < (ready > 0 ? 1 : WORTH_ASKING)) return null;

  const open = async (place: boolean) => {
    setBusy(true);
    const [values, mine] = await Promise.all([read(waiting.map((f) => ({ frameId: f.frameId ?? 0, fieldId: f.fieldId }))).catch(() => null), profile().catch(() => null)]);
    setBusy(false);
    if (!values) return onSay(t('typed.failed'));
    const found = openQuestions(fields, values);
    if (found.questions.length === 0) return onSay(t(found.elsewhere > 0 ? 'askOnce.onPage' : 'askOnce.none', { n: found.elsewhere }));
    setAsked({ fields, ...found });
    // The same name twice on one form: nothing says which of the two an earlier answer belongs to.
    const earlier = new Map(found.questions.filter((q) => q.nth === null).map((q) => [q.id, earlierAnswers(q.label, q, mine, siteOf(url))]));
    setBefore(earlier);
    setAnswers(place ? Object.fromEntries([...earlier].flatMap(([id, list]) => { const one = firstChoice(list); return one ? [[id, one.answer]] : []; })) : {});
    setRefused(new Set());
    setOffered([]);
    setTicked(new Set());
  };

  if (!asked) {
    return (
      <section className={c.box} aria-label={t('askOnce.title')}>
        <p className={c.note}>
          {t('askOnce.ask', { n: waiting.length })}
          {ready > 0 ? ` ${t('askOnce.ready', { n: ready })}` : ''}
        </p>
        <div className={c.row}>
          {ready > 0 ? (
            <button type="button" className={c.primary} disabled={busy} onClick={() => void open(true)}>
              {t('askOnce.place')}
            </button>
          ) : null}
          <button type="button" className={c.button} disabled={busy} onClick={() => void open(false)}>
            {t('askOnce.open')}
          </button>
        </div>
      </section>
    );
  }

  const known = asked.questions.filter((q) => firstChoice(before.get(q.id) ?? []) && !answers[q.id]?.trim());
  const written = asked.questions.filter((q) => answers[q.id]?.trim());

  const write = async () => {
    setBusy(true);
    const done: { q: OpenQuestion; text: string }[] = [];
    const no = new Set<string>();
    // One at a time: a page may redraw its boxes after each.
    for (const q of written) {
      const text = answers[q.id]!.trim();
      if (await fill(q.field, text).catch(() => false)) done.push({ q, text });
      else no.add(q.id);
    }
    const mine = await profile().catch(() => null);
    const rows = mine ? typedRows(asked.fields, done.map(({ q, text }) => ({ frameId: q.field.frameId ?? 0, fieldId: q.field.fieldId, value: text })), mine, resumeId, language, url) : [];
    setBusy(false);
    setRefused(no);
    setOffered((was) => [...was, ...rows.filter((r) => !was.some((w) => w.id === r.id))]);
    const rest = asked.questions.filter((q) => !done.some((d) => d.q.id === q.id));
    setAsked({ ...asked, questions: rest });
    if (done.length > 0) onSay(t('askOnce.filled', { n: done.length }));
    if (rest.length === 0 && rows.length === 0 && offered.length === 0) setAsked(null);
  };

  const day = (at: number) => new Date(at).toLocaleDateString(language === 'zh' ? 'zh-CN' : 'en-AU', { year: 'numeric', month: 'long', day: 'numeric' });
  const brief = (text: string) => ([...text].length > 80 ? `${[...text].slice(0, 80).join('')}…` : text);
  const close = () => {
    setAsked(null);
    setOffered([]);
  };
  const chosen = offered.filter((r) => ticked.has(r.id)).map(cut.view);
  const save = async () => {
    setBusy(true);
    const ok = await keep(chosen).catch(() => false);
    setBusy(false);
    onSay(ok ? t('typed.saved', { n: chosen.length }) : t('job.failed'));
    if (!ok) return;
    setOffered([]);
    if (asked.questions.length === 0) setAsked(null);
  };

  return (
    <section className={c.box} aria-label={t('askOnce.title')}>
      {offered.length > 0 ? (
        <>
          <p className={c.note}>{t('askOnce.keep')}</p>
          <ul className={c.list}>
            {offered.map((row) => [row, cut.view(row)] as const).map(([row, { id, label, destination: d }]) => (
              <li key={id}>
                <label className={c.check}>
                  <input
                    type="checkbox"
                    checked={ticked.has(id)}
                    onChange={(e) => {
                      const next = new Set(ticked);
                      if (e.target.checked) next.add(id);
                      else next.delete(id);
                      setTicked(next);
                    }}
                  />
                  <span>
                    <strong>{label}</strong>
                    <span>{d.to === 'resume' ? d.shown : d.answer.length > 120 ? `${d.answer.slice(0, 120)}…` : d.answer}</span>
                    <span className={c.note}>{d.to === 'resume' ? t('typed.toResume', { field: t(d.labelKey as Parameters<typeof t>[0]) }) : t(d.to === 'site' ? 'typed.toSite' : d.to === 'common' ? 'typed.toCommon' : 'typed.toLibrary')}</span>
                  </span>
                </label>
                {cut.note(row)}
              </li>
            ))}
          </ul>
          <div className={c.row}>
            <button type="button" className={c.primary} disabled={busy || chosen.length === 0} onClick={() => void save()}>
              {t('typed.save', { n: chosen.length })}
            </button>
            <button type="button" className={c.button} onClick={() => (asked.questions.length === 0 ? close() : setOffered([]))}>
              {t('askOnce.forget')}
            </button>
          </div>
        </>
      ) : null}
      {asked.questions.length > 0 ? (
        <>
          <p className={c.note}>{t('askOnce.lead')}</p>
          {known.length >= WORTH_ASKING ? (
            <div className={c.row}>
              <button type="button" className={c.button} disabled={busy} onClick={() => setAnswers((was) => ({ ...was, ...Object.fromEntries(known.map((q) => [q.id, firstChoice(before.get(q.id)!)!.answer])) }))}>
                {t('askOnce.useAll', { n: known.length })}
              </button>
            </div>
          ) : null}
          {asked.questions.map((q) => {
            const id = `${uid}-${q.id}`;
            const value = answers[q.id] ?? '';
            const set = (text: string) => setAnswers((was) => ({ ...was, [q.id]: text }));
            const about = refused.has(q.id) ? { 'aria-describedby': `${id}-no`, 'aria-invalid': true as const } : {};
            return (
              <div key={q.id} className={c.field}>
                <label className={c.label} htmlFor={id}>
                  {q.label}
                  {q.nth !== null ? ` ${t('askOnce.nth', { n: q.nth })}` : ''}
                </label>
                {q.takes === 'list' ? (
                  <select id={id} className={c.input} value={value} onChange={(e) => set(e.target.value)} {...about}>
                    <option value="">{t('askOnce.choose')}</option>
                    {q.options.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                ) : q.takes === 'long' ? (
                  <textarea id={id} className={c.area} rows={3} value={value} onChange={(e) => set(e.target.value)} {...about} />
                ) : (
                  <input id={id} className={c.input} type={q.takes === 'day' ? 'date' : q.takes === 'month' ? 'month' : 'text'} value={value} onChange={(e) => set(e.target.value)} {...about} />
                )}
                {(before.get(q.id) ?? []).map((a) => (
                    <p key={a.answer} className={c.note} style={{ overflowWrap: 'anywhere' }}>
                      {a.host === null ? t('askOnce.fromBook', { answer: brief(a.said) }) : t('askOnce.before', { host: a.host, day: day(a.at), answer: brief(a.said) })}
                      {a.how === 'close' ? ` ${t('askOnce.asked', { question: brief(a.asked) })}` : ''}
                      {a.answer !== a.said ? ` ${t('askOnce.here', { answer: a.answer })}` : ''}{' '}
                      {a.answer === value ? null : (
                      <button type="button" className={c.link} style={{ whiteSpace: 'nowrap', flexShrink: 0 }} aria-label={`${t('askOnce.use')} ${q.label} ${a.answer}`} onClick={() => set(a.answer)}>
                        {t('askOnce.use')}
                      </button>
                      )}
                    </p>
                ))}
                {refused.has(q.id) ? (
                  <p id={`${id}-no`} className={c.note} role="status">
                    {t('askOnce.refused')}
                  </p>
                ) : null}
                {show && (q.nth !== null || refused.has(q.id)) ? (
                  <button type="button" className={c.link} aria-label={`${t('askOnce.show')} ${q.label}`} onClick={() => show(q.field)}>
                    {t('askOnce.show')}
                  </button>
                ) : null}
              </div>
            );
          })}
          {asked.elsewhere > 0 ? <p className={c.note}>{t('askOnce.elsewhere', { n: asked.elsewhere })}</p> : null}
          <div className={c.row}>
            <button type="button" className={c.primary} disabled={busy || written.length === 0} onClick={() => void write()}>
              {t('askOnce.fill', { n: written.length })}
            </button>
            <button type="button" className={c.button} disabled={busy} onClick={close}>
              {t('askOnce.close')}
            </button>
          </div>
        </>
      ) : null}
    </section>
  );
}
