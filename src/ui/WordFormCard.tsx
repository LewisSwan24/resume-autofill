// An application form sent as a Word or Excel file, filled from the resume: pick the file, look over every box, change what needs
// changing, save a new file. The file picked is not changed and nothing leaves the device. Shared by the extension and
// the phone app.
import { Fragment, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { resumeToKeep, typedRows, type TypedRow } from '../editor';
import { notTicked } from '../editor/typed';
import { keptWhere, keptWords } from './keptWords';
import { useCutRows } from './ReachAsk';
import type { FamilyAnswer } from '../editor/askFamily';
import { FamilyAsk } from './FamilyAsk';
import { useLanguage, useT } from '../i18n';
import { materializeResume, type Profile, type Resume } from '../schema';
import { preparePhoto, resumeFullName } from '../templates';
import { Icon } from './Icon';
import { isValidPresetId } from '../templates/presets';
import { isReachable } from '../tracker/reach';
import { hasReach } from '../tracker/reachInText';
import { reachInForm } from '../wordForm/lines';
import type { FormRow } from '../wordForm/copy';
import { FormMaybe, FormSaved, savedFor } from './FormSaved';
import { FormCopy, type FormCopies } from './FormCopy';
import { keptFrom, reopen, type FormKeeper, type KeptForm } from '../wordForm/kept';
import { addLines, answersFor, canAddLines, formKind, formRows, hasRoom, openForm, writeForm, type BoxAnswer, type FormProblem, type OpenForm, type WithPdf } from '../wordForm';

/** A form being filled: kept by whoever shows the card, in memory only, so that leaving it for a moment loses nothing. */
export interface WordFormDraft {
  name: string;
  open: OpenForm;
  /** The resume picked by hand. */
  resumeId: string | null;
  typed: ReadonlyMap<string, string>;
  /** Kept on this device as well, because the person asked for it. */
  stay?: boolean;
  /** Phone numbers and addresses kept with it, because they said so. */
  phones?: boolean;
  /** Boxes to type in again: their answers were not kept. */
  left?: string[];
  /** Boxes whose long answer came back without the phone number or address that was in it. */
  cut?: string[];
  /** Phone numbers and addresses that stand in the file already, to say so before it is stored. Null when it cannot be known, absent until it is. */
  said?: string[] | null | undefined;
}
export const newDraft = (name: string, open: OpenForm): WordFormDraft => ({ name, open, resumeId: null, typed: new Map() });

export interface WordFormCardProps {
  draft: { current: WordFormDraft | null };
  profile: Profile;
  /** The resume in use. */
  resumeId: string | null;
  /** A stored attachment, null when it is gone. */
  read: (fileId: string) => Promise<{ name: string; type: string; bytes: Uint8Array } | null>;
  /** False when the person changed their mind. */
  save: (bytes: Uint8Array, name: string, type: string) => Promise<boolean>;
  classes: {
    box: string;
    button: string;
    primary: string;
    note: string;
    row: string;
    label: string;
    input: string;
    select: string;
    area: string;
    heading: string;
    field: string;
    check: string;
    tick?: string;
    empty: string;
    grid: string;
    wide: string;
    pick?: string;
  };
  /** Opens a PDF for as long as it is read or filled. */
  withPdf: WithPdf;
  /** Keeps what was typed into empty boxes, for the next form. False when it could not be saved. */
  keep: (rows: readonly TypedRow[], resumeId: string) => Promise<boolean>;
  /** Keeps what the family sent, in the resume with this id. False when it could not be saved. */
  onFamily?: (answers: readonly FamilyAnswer[], resumeId: string) => Promise<boolean>;
  /** Where a form half filled in can stay after the page is closed. */
  keeper?: FormKeeper;
  /** Where the answers can be kept with an application. */
  copies?: FormCopies;
  /** Where there is a mouse: a place to drop the file on, shown until there is one. */
  dropZone?: (take: (file: File) => void, busy: boolean) => ReactNode;
  onSay: (text: string) => void;
}

export const FORM_ACCEPT =
  '.docx,.doc,.xlsx,.xls,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel';

const FORM_TYPES = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pdf: 'application/pdf',
};
const MAX_BYTES = 10 * 1024 * 1024;
const NOTHING: ReadonlyMap<string, string> = new Map();
type Problem = FormProblem | 'too_large' | 'failed';

/** Whether most of what the form asks is in Chinese. */
const asksInChinese = (open: OpenForm): boolean => {
  const words = open.form.boxes.map((b) => b.label);
  return words.filter((w) => /[一-鿿]/.test(w)).length * 2 >= words.length;
};

/** The resume in the form's language: the one in use, or the other of its pair. */
function resumeFor(profile: Profile, resumeId: string | null, chinese: boolean): Resume | undefined {
  const fits = (r: Resume | undefined): boolean => !!r && (r.locale === 'zh-CN') === chinese;
  const used = profile.resumes.find((r) => r.id === resumeId) ?? profile.resumes[0];
  if (fits(used)) return used;
  const pair = profile.resumes.find((r) => r.id === used?.linkedResumeId || (!!used && r.linkedResumeId === used.id));
  return fits(pair) ? pair : (profile.resumes.find(fits) ?? used);
}

export function WordFormCard({ draft, profile, resumeId, read, save, withPdf, keep, onFamily, keeper, copies, dropZone, classes: c, onSay }: WordFormCardProps) {
  const t = useT();
  const ids = useId();
  const input = useRef<HTMLInputElement>(null);
  const turn = useRef(0);
  const [file, setFile] = useState<WordFormDraft | null>(() => draft.current);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [onlyEmpty, setOnlyEmpty] = useState(false);
  const [withPhoto, setWithPhoto] = useState(true);
  const [busy, setBusy] = useState(false);
  /** After saving: what the person had to type, and where it could be kept. */
  const [found, setFound] = useState<TypedRow[]>([]);
  const [skip, setSkip] = useState<ReadonlySet<string>>(new Set());
  const [asking, setAsking] = useState(false);
  /** The answers as they went into the saved file. */
  const [saves, setSaves] = useState(0);
  const [sent, setSent] = useState<readonly FormRow[]>([]);
  const language = useLanguage();

  const typed = file?.typed ?? NOTHING;
  const picked = file?.resumeId ?? null;
  const opened = file?.open;
  useEffect(() => {
    draft.current = file;
  }, [draft, file]);

  /** One left from before. There is room for one. */
  const [waiting, setWaiting] = useState<KeptForm | null>(null);
  useEffect(() => {
    if (!keeper || draft.current?.stay) return;
    let gone = false;
    keeper.load().then(
      (kept) => (gone ? undefined : setWaiting(kept)),
      () => undefined,
    );
    return () => {
      gone = true;
    };
    // Once, when the card appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const written = useRef<{ open: OpenForm; bytes: Uint8Array } | null>(null);
  const latest = useRef(file);
  latest.current = file;
  const store = async (one: WordFormDraft): Promise<boolean> => {
    if (!keeper) return false;
    const same = written.current?.open === one.open ? written.current : null;
    const kept = await keptFrom(one, Date.now(), same?.bytes, reach);
    // Saved, thrown away or switched off while this was being made: it must not come back.
    if (!latest.current?.stay || !draft.current) return true;
    if (!kept || !(await keeper.save(kept, same !== null))) return false;
    written.current = { open: one.open, bytes: kept.bytes };
    if (!latest.current?.stay) await keeper.clear();
    return true;
  };
  const storing = useRef(store);
  storing.current = store;
  useEffect(() => {
    if (!file?.stay) return;
    let done = false;
    const run = () => {
      if (done) return;
      done = true;
      void storing.current(file).catch(() => false).then((ok) => {
        if (ok || !latest.current?.stay) return;
        setFile((now) => (now ? { ...now, stay: false } : now));
        void keeper?.clear().catch(() => undefined);
        onSay(t('wordForm.stayFailed'));
      });
    };
    const timer = setTimeout(run, 600);
    // Closing the page or turning to another one in the middle of a word.
    const hide = () => (document.visibilityState === 'hidden' ? run() : undefined);
    document.addEventListener('visibilitychange', hide);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', hide);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file]);
  // Put away in the middle of a word. Not after everything was deleted, which takes the draft first.
  useEffect(
    () => () => {
      if (latest.current?.stay && draft.current) void storing.current(latest.current).catch(() => undefined);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const forget = () => {
    written.current = null;
    void keeper?.clear().catch(() => undefined);
  };
  const cut = useCutRows({ note: c.note, check: c.check, tick: c.tick });
  // Not looked through yet: the form that came by another way than the button here, or a PDF.
  const unseenFile = keeper && file && file.said === undefined && !file.stay ? file.open : null;
  useEffect(() => {
    if (!unseenFile) return;
    void reachInForm(unseenFile).then((said) => setFile((now) => (now?.open === unseenFile && now.said === undefined ? { ...now, said } : now)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unseenFile]);
  // Ticked before that was known: the answer comes a moment later, and only for the very form it was ticked on.
  const [wanted, setWanted] = useState<OpenForm | null>(null);
  const tickStay = () => (file?.said === undefined ? setWanted(file?.open ?? null) : file.said === null || file.said.length > 0 ? setAsking(true) : setStay(true));
  useEffect(() => {
    if (!wanted || !file || (wanted === file.open && file.said === undefined)) return;
    setWanted(null);
    if (wanted !== file.open) return;
    tickStay();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, file]);
  const setStay = (stay: boolean) => {
    setAsking(false);
    setWanted(null);
    if (!file) return;
    if (!stay) {
      latest.current = { ...file, stay: false };
      forget();
    } else if (waiting) {
      onSay(t('wordForm.stayOne', { name: waiting.name }));
      setWaiting(null);
    }
    // Asked once for a file.
    setFile((now) => (now ? { ...now, stay, ...(stay ? { said: [] } : {}) } : now));
  };
  const goOn = async () => {
    if (!waiting) return;
    const mine = ++turn.current;
    setBusy(true);
    const again = await reopen(waiting, withPdf).catch(() => null);
    if (turn.current !== mine) return;
    setBusy(false);
    setWaiting(null);
    if (!again) {
      forget();
      return onSay(t('wordForm.stayGone'));
    }
    written.current = { open: again.open, bytes: waiting.bytes };
    setProblem(null);
    setFile({ ...again, stay: true });
  };

  const resume = useMemo(() => {
    const found = profile.resumes.find((r) => r.id === picked) ?? (opened ? resumeFor(profile, resumeId, asksInChinese(opened)) : undefined);
    return found ? materializeResume(found, profile.resumes) : null;
  }, [profile, picked, opened, resumeId]);
  const { mappingPresetId, sensitiveFields } = profile.settings;
  const answers = useMemo<BoxAnswer[]>(
    () => (opened && resume ? answersFor(opened.form, resume, { ...(isValidPresetId(mappingPresetId) ? { presetId: mappingPresetId } : {}), ...(sensitiveFields === 'fill' ? { sensitiveFields } : {}) }) : []),
    [opened, resume, mappingPresetId, sensitiveFields],
  );
  const valueOf = (a: BoxAnswer): string => typed.get(a.id) ?? a.value;
  const reach = new Set(answers.filter((a) => isReachable(a, valueOf(a))).map((a) => a.id));
  const again = answers.filter((a) => file?.left?.includes(a.id) && !valueOf(a).trim());
  const holds = !!file?.phones || reach.size > 0 || [...typed.values()].some(hasReach);
  const short = answers.filter((a) => file?.cut?.includes(a.id));
  const filled = answers.filter((a) => valueOf(a).trim()).length;
  // A box stays in the list while it is being typed in, so what counts is what the resume had.
  const shown = onlyEmpty ? answers.filter((a) => !a.value) : answers;

  // The font of a PDF form often has no Chinese. The answer is saved, but not every reader draws it.
  const unseen = opened?.pdf && !opened.pdf.flat ? answers.filter((a) => !a.options && /[^\u0000-\u00ff\u2010-\u2026\u20ac]/.test(valueOf(a))) : [];

  const tooLong = opened ? answers.filter((a) => !hasRoom(opened, a.id, valueOf(a))) : [];
  const nowhere = opened?.pdf?.flat?.noRoom ?? [];
  const named = (labels: readonly string[], most: number): string => labels.slice(0, most).join(language === 'zh' ? '、' : ', ') + (labels.length > most ? '…' : '');

  const take = async (chosen: File) => {
    const mine = ++turn.current;
    setBusy(true);
    let got: Awaited<ReturnType<typeof openForm>> | { problem: Problem };
    try {
      got = chosen.size > MAX_BYTES ? { problem: 'too_large' } : await openForm(new Uint8Array(await chosen.arrayBuffer()), withPdf);
    } catch {
      got = { problem: 'failed' };
    }
    // A PDF is opened anew for that, which nobody should wait for: it is looked through once the form stands there.
    const said = keeper && !('problem' in got) && !got.pdf ? await reachInForm(got) : undefined;
    if (turn.current !== mine) return;
    setBusy(false);
    setOnlyEmpty(false);
    setAsking(false);
    setFound([]);
    setSent([]);
    if ('problem' in got) {
      setFile(null);
      setProblem(got.problem);
    } else {
      setProblem(null);
      // The one before stays where it is kept, until this one is to be kept as well.
      if (file?.stay) {
        await store(file).catch(() => false);
        written.current = null;
        setWaiting((await keeper?.load().catch(() => null)) ?? null);
      }
      setFile({ ...newDraft(chosen.name, got), ...(said === undefined ? {} : { said }) });
    }
  };

  const grow = async (id: string, count: number) => {
    if (!file) return;
    const mine = ++turn.current;
    setBusy(true);
    const got = await addLines(file.open, id, count).catch(() => null);
    if (turn.current !== mine) return;
    setBusy(false);
    if (!got) return onSay(t('wordForm.noLines'));
    setFile({ ...file, open: got.open, typed: new Map([...file.typed].map(([k, v]) => [got.moved(k), v])), ...(file.cut ? { cut: file.cut.map(got.moved) } : {}), ...(file.left ? { left: file.left.map(got.moved) } : {}) });
  };

  const photoId = resume?.attachments.photoFileId;
  const wantsPhoto = file?.open.form.photo !== undefined;
  const make = async () => {
    if (!file || !resume) return;
    setBusy(true);
    try {
      const stored = wantsPhoto && withPhoto && photoId ? await read(photoId).catch(() => null) : null;
      const photo = stored ? await preparePhoto(stored.bytes, stored.type) : null;
      const bytes = await writeForm(file.open, new Map(answers.map((a) => [a.id, valueOf(a)])), photo);
      const base = file.name.replace(/\.(?:docx|xlsx|pdf)$/i, '');
      const kind = formKind(file.open);
      const who = resumeFullName(resume).replace(/[\\/:*?"<>|\s]+/g, '');
      if (await save(bytes, `${base}${who && !base.includes(who) ? `-${who}` : ''}.${kind}`, FORM_TYPES[kind])) {
        onSay(t(stored && !photo ? 'wordForm.savedNoPhoto' : 'wordForm.saved'));
        const byHand = answers.filter((a) => a.report && typed.get(a.id)?.trim());
        const rows = typedRows(byHand.map((a) => a.report!), byHand.map((a) => ({ fieldId: a.report!.fieldId, frameId: 0, value: typed.get(a.id)! })), profile, resume.id, language);
        setFound(rows);
        setSkip(notTicked(rows));
        setSent(formRows(answers, valueOf, (n, label) => t('wordForm.row', { n, label })));
        setSaves((n) => n + 1);
        setWanted(null);
        if (file.stay) setStay(false);
      }
    } catch {
      onSay(t('wordForm.failed'));
    } finally {
      setBusy(false);
    }
  };

  const remember = async () => {
    const rows = found.filter((f) => !skip.has(f.id)).map(cut.view);
    if (!resume || rows.length === 0) return;
    setBusy(true);
    const kept = await keep(rows, resume.id).catch(() => false);
    setBusy(false);
    onSay(kept ? t('typed.saved', { n: rows.length }) : t('wordForm.failed'));
    if (kept) setFound([]);
  };

  const about = file ? [file.name, ...file.open.form.blocks.map((b) => (b.kind === 'heading' ? b.text : ''))].join('\n') : '';
  const library = profile.answerLibrary;
  // For the boxes the resume has nothing for, whether or not something is typed by now: the box must not change under the hand.
  const before = useMemo(() => new Map(library ? answers.filter((a) => !a.value).map((a) => [a.id, savedFor(a, library, about)]) : []), [answers, library, about]);

  let part: string | null | undefined;
  return (
    <div className={c.box}>
      <p className={c.note}>{t('wordForm.lead')}</p>
      {dropZone && !file ? dropZone((chosen) => void take(chosen), busy) : (
      <div className={c.row}>
        <input
          ref={input}
          type="file"
          accept={FORM_ACCEPT}
          hidden
          aria-label={t('wordForm.pick')}
          onChange={(e) => {
            const chosen = e.target.files?.[0];
            e.target.value = '';
            if (chosen) void take(chosen);
          }}
        />
        <button type="button" className={file || waiting ? c.button : c.primary} disabled={busy} onClick={() => input.current?.click()}>
          {t(file ? 'wordForm.pickOther' : 'wordForm.pick')}
        </button>
      </div>
      )}
      {problem ? (
        <p role="alert" className={c.note}>
          {t(`wordForm.problem.${problem}`)}
        </p>
      ) : null}
      {waiting && !file ? (
        <section className={c.box} aria-label={t('wordForm.waiting')}>
          <p className={c.note}>{t('wordForm.waitingFor', { name: waiting.name, day: new Date(waiting.at).toLocaleDateString(language === 'zh' ? 'zh-CN' : 'en-AU'), n: waiting.typed.filter(([, v]) => v.trim()).length })}</p>
          <div className={c.row}>
            <button type="button" className={c.primary} disabled={busy} onClick={() => void goOn()}>
              {t('paused.go')}
            </button>
            <button
              type="button"
              className={c.button}
              disabled={busy}
              onClick={() => {
                setWaiting(null);
                forget();
              }}
            >
              {t('wordForm.stayDelete')}
            </button>
          </div>
        </section>
      ) : null}
      {file && resume ? (
        <>
          <p role="status" className={c.label}>
            {t('wordForm.summary', { file: file.name, n: filled, left: answers.length - filled })}
          </p>
          {profile.resumes.length > 1 ? (
            <div className={c.field}>
              <label className={c.label} htmlFor={`${ids}-resume`}>
                {t('wordForm.resume')}
              </label>
              <span className={c.pick}>
                <select id={`${ids}-resume`} className={c.select} value={resume.id} onChange={(e) => setFile({ ...file, resumeId: e.target.value })}>
                  {profile.resumes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title}
                    </option>
                  ))}
                </select>
                {c.pick ? <Icon name="chevron-down" className={`${c.pick}__chevron`} /> : null}
              </span>
            </div>
          ) : null}
          <label className={c.check}>
            <input type="checkbox" className={c.tick} checked={onlyEmpty} onChange={(e) => setOnlyEmpty(e.target.checked)} /> {t('wordForm.onlyEmpty')}
          </label>
          {keeper ? (
            <label className={c.check}>
              <input type="checkbox" className={c.tick} checked={file.stay === true || wanted === file.open} onChange={(e) => (e.target.checked ? tickStay() : setStay(false))} /> {t('wordForm.stay')}
            </label>
          ) : null}
          {asking && !file.stay ? (
            <div role="group" aria-label={t('wordForm.stayFileAsk')}>
              <p className={c.note} role="status" style={{ overflowWrap: 'anywhere' }}>
                {file.said ? t('wordForm.stayFile', { said: named(file.said, 3) }) : t('wordForm.stayUnread')}
              </p>
              <div className={c.row}>
                <button type="button" className={c.button} onClick={() => setAsking(false)}>
                  {t('wordForm.stayFileNo')}
                </button>
                <button type="button" className={c.button} onClick={() => setStay(true)}>
                  {t('wordForm.stayFileYes')}
                </button>
              </div>
            </div>
          ) : null}
          {keeper && file.stay && holds ? (
            <label className={c.check}>
              <input type="checkbox" className={c.tick} checked={file.phones === true} onChange={(e) => setFile({ ...file, phones: e.target.checked })} /> {t('wordForm.stayPhones')}
            </label>
          ) : null}
          {short.length > 0 ? (
            <p className={c.note} role="status">
              {t('wordForm.stayCut', { names: named(short.map((a) => a.label), 4) })}
            </p>
          ) : null}
          {again.length > 0 ? (
            <p className={c.note} role="status">
              {t('wordForm.stayAgain', { n: again.length, names: named(again.map((a) => a.label), 4) })}
            </p>
          ) : null}
          {wantsPhoto ? (
            photoId ? (
              <label className={c.check}>
                <input type="checkbox" className={c.tick} checked={withPhoto} onChange={(e) => setWithPhoto(e.target.checked)} /> {t('wordForm.photo')}
              </label>
            ) : (
              <p className={c.note}>{t('wordForm.noPhoto')}</p>
            )
          ) : null}
          <div className={c.grid}>
            {shown.map((a, i) => {
              const title = a.part !== part && a.part ? <h3 className={c.heading}>{a.part}</h3> : null;
              part = a.part;
              const id = `${ids}-${a.id}`;
              const value = valueOf(a);
              const set = (next: string) => setFile({ ...file, typed: new Map(typed).set(a.id, next), ...(file.cut ? { cut: file.cut.filter((id) => id !== a.id) } : {}) });
              const saved = before.get(a.id) ?? null;
              const long = !a.options && (a.long || saved !== null || a.value.length > 60 || a.value.includes('\n'));
              const label = a.row ? t('wordForm.row', { n: a.row, label: a.label }) : a.label;
              return (
                <Fragment key={a.id}>
                  {title}
                  {a.more ? (
                    canAddLines(file.open, a.id, a.more) ? (
                      <div className={`${c.row} ${c.wide}`}>
                        <span>{t('wordForm.short', { n: a.more })}</span>
                        <button type="button" className={c.button} disabled={busy} onClick={() => void grow(a.id, a.more!)}>
                          {t('wordForm.addLines', { n: a.more })}
                        </button>
                      </div>
                    ) : (
                      <p className={`${c.note} ${c.wide}`}>{t('wordForm.more', { n: a.more })}</p>
                    )
                  ) : null}
                  <div className={long ? `${c.field} ${c.wide}` : a.row && a.row !== shown[i - 1]?.row ? `${c.field} is-first` : c.field}>
                    <label className={c.label} htmlFor={id}>
                      {label}
                    </label>
                    {a.options ? (
                      <span className={c.pick}>
                        <select id={id} className={`${c.select}${value ? '' : ` ${c.empty}`}`} value={value} onChange={(e) => set(e.target.value)}>
                          <option value="">{t('wordForm.noTick')}</option>
                          {a.options.map((o, k) => (
                            <option key={`${o}${k}`} value={o}>
                              {o}
                            </option>
                          ))}
                        </select>
                        {c.pick ? <Icon name="chevron-down" className={`${c.pick}__chevron`} /> : null}
                      </span>
                    ) : long ? (
                      <textarea id={id} rows={3} className={`${c.area}${value ? '' : ` ${c.empty}`}`} value={value} onChange={(e) => set(e.target.value)} />
                    ) : (
                      <input id={id} type="text" maxLength={a.max} className={`${c.input}${value ? '' : ` ${c.empty}`}`} value={value} onChange={(e) => set(e.target.value)} />
                    )}
                    {a.maybe && !saved && !value.trim() ? <FormMaybe maybe={a.maybe} classes={c} onUse={set} /> : null}
                    {saved && !value.trim() ? <FormSaved saved={saved} classes={c} onUse={set} /> : null}
                  </div>
                </Fragment>
              );
            })}
          </div>
          {shown.length === 0 ? <p className={c.note}>{t('wordForm.noneEmpty')}</p> : null}
          {onFamily && resume ? (
            <FamilyAsk
              key={resume.id}
              keys={answers.filter((a) => !valueOf(a).trim()).map((a) => a.fieldKey)}
              resume={resumeToKeep(profile, resume.id)}
              onSave={(got) => onFamily(got, resumeToKeep(profile, resume.id)?.id ?? resume.id)}
              after="filled"
              classes={{ box: c.box, title: c.heading, note: c.note, row: c.row, button: c.button, primary: c.button, area: c.area, label: c.label, list: c.note, check: c.check, tick: c.tick }}
              onSay={onSay}
            />
          ) : null}
          <p className={c.note}>{t('wordForm.check')}</p>
          {opened?.pdf?.flat ? <p className={c.note}>{t('wordForm.flat')}</p> : null}
          {nowhere.length > 0 ? <p className={c.note}>{t('wordForm.nowhere', { labels: named(nowhere, 12) })}</p> : null}
          {tooLong.length > 0 ? <p role="status">{t('wordForm.tooLong', { labels: named(tooLong.map((a) => a.label), 3), n: tooLong.length })}</p> : null}
          {unseen.length > 0 ? <p role="status">{t('wordForm.unseen', { labels: named(unseen.map((a) => a.label), 3), n: unseen.length })}</p> : null}
          <div className={c.row}>
            <button type="button" className={c.primary} disabled={busy} onClick={() => void make()}>
              {t('wordForm.save')}
            </button>
          </div>
          {found.length > 0 ? (
            <section className={c.box} aria-label={t('wordForm.remember')}>
              <h3 className={c.heading}>{t('wordForm.remember')}</h3>
              <p className={c.note}>{t('wordForm.rememberLead')}</p>
              {found.map((row) => [row, cut.view(row)] as const).map(([row, view]) => [row, view, view] as const).map(([row, view, { id, label }]) => (
                <Fragment key={id}>
                <label className={c.check}>
                  <input
                    type="checkbox"
                    className={c.tick}
                    checked={!skip.has(id)}
                    onChange={(e) => {
                      const next = new Set(skip);
                      if (e.target.checked) next.delete(id);
                      else next.add(id);
                      setSkip(next);
                    }}
                  />
                  <span>
                    {t('wordForm.typed', { label, value: keptWords(view, t) })}
                    <span className={c.note}> {keptWhere(view, t)}</span>
                  </span>
                </label>
                {cut.note(row)}
                </Fragment>
              ))}
              <div className={c.row}>
                <button type="button" className={c.button} disabled={busy || found.every((f) => skip.has(f.id))} onClick={() => void remember()}>
                  {t('typed.save', { n: found.filter((f) => !skip.has(f.id)).length })}
                </button>
              </div>
            </section>
          ) : null}
          {copies && sent.length > 0 ? <FormCopy key={saves} copies={copies} rows={sent} about={about} classes={c} onSay={onSay} onDone={() => setSent([])} /> : null}
        </>
      ) : null}
    </div>
  );
}
