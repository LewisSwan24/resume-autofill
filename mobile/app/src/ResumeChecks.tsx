// Under the resume's modules: what it was before (compare, take one part back, put the whole version back), resumes
// deleted lately, and the Chinese and the English resume checked against each other.
import { useEffect, useMemo, useState } from 'react';
import {
  addResume,
  carryOver,
  checkPair,
  compareResumes,
  getModule,
  pairOf,
  pruneMissingAttachments,
  takeOver,
  textPieces,
  twinOf,
  updateResume,
  type Change,
  type CompareWords,
  type FieldChange,
  type PairIssue,
  type Side,
} from '../../../src/editor';
import { useLanguage } from '../../../src/i18n';
import { materializeResume, type Profile, type Resume } from '../../../src/schema';
import type { ResumeVersion } from '../../../src/storage/versions';
import { PairWords } from '../../../src/ui/PairWords';
import { Icon } from './Icon';
import { useMT } from './i18n';
import { isBlankResume } from './resumeImport/review';
import type { FileStore } from './store/fileStore';
import type { HistoryStore } from './store/historyStore';
import { Sheet, type ToastMessage } from './ui';

export interface ResumeChecksProps {
  profile: Profile;
  resume: Resume;
  files: FileStore;
  history: HistoryStore | undefined;
  edit: (change: (profile: Profile) => Profile, options?: { immediate?: boolean }) => void;
  showToast: (toast: Omit<ToastMessage, 'id'>) => void;
}

const whenOf = (at: number, language: 'zh' | 'en') =>
  new Intl.DateTimeFormat(language === 'zh' ? 'zh-CN' : 'en-AU', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at);

export function ResumeChecks({ profile, resume, files, history, edit, showToast }: ResumeChecksProps) {
  const t = useMT();
  const [open, setOpen] = useState<'history' | 'pair' | null>(null);
  const [versions, setVersions] = useState<readonly ResumeVersion[]>([]);
  useEffect(() => {
    if (!history) return;
    let gone = false;
    const load = () => void history.load().then((v) => !gone && setVersions(v));
    load();
    const stop = history.subscribe(load);
    return () => {
      gone = true;
      stop();
    };
  }, [history]);
  const mine = versions.filter((v) => v.resumeId === resume.id && !v.deleted);
  const deleted = versions.filter((v) => v.deleted && !profile.resumes.some((r) => r.id === v.resumeId));
  const other = pairOf(resume, profile.resumes);

  /** What a kept version names may have been deleted since. */
  const withoutLostFiles = async (kept: Resume): Promise<Resume> => pruneMissingAttachments({ ...profile, resumes: [kept] }, new Set(await files.list())).resumes[0]!;

  const restore = async (version: ResumeVersion) => {
    const back = await withoutLostFiles(version.resume);
    const old = resume;
    edit((p) => updateResume(p, old.id, (r) => ({ ...back, id: r.id, title: r.title, linkedResumeId: r.linkedResumeId })), { immediate: true });
    setOpen(null);
    showToast({ text: t('compare.restored'), action: { label: t('options.undo'), onClick: () => edit((p) => updateResume(p, old.id, () => old), { immediate: true }) } });
  };
  const putBack = async (version: ResumeVersion) => {
    const kept = await withoutLostFiles(version.resume);
    edit(
      (p) => {
        if (p.resumes.some((r) => r.id === version.resumeId)) return p;
        const { variantOf, linkedResumeId, ...rest } = kept;
        const has = (id: string | undefined) => id !== undefined && p.resumes.some((r) => r.id === id);
        return addResume(p, { ...rest, ...(has(variantOf) ? { variantOf } : {}), ...(has(linkedResumeId) ? { linkedResumeId } : {}) }, { activate: true });
      },
      { immediate: true },
    );
    setOpen(null);
  };

  /** The resume in the other language, begun from this one and opened with the words still to write. */
  const createTwin = () => {
    const english = resume.locale !== 'en-AU';
    const title = t(english ? 'pair.twinTitleEn' : 'pair.twinTitleZh', { title: resume.title || '—' });
    const twin = twinOf(materializeResume(resume, profile.resumes), { title, locale: english ? 'en-AU' : 'zh-CN' });
    edit((p) => addResume(p, twin, { activate: true }), { immediate: true });
    showToast({ text: t('pair.twinMade', { title }) });
    setOpen('pair');
  };

  if (!other && resume.variantOf && mine.length === 0 && deleted.length === 0) return null;
  return (
    <>
      <ul className="m-card m-modules">
        {mine.length + deleted.length > 0 ? (
          <li>
            <button type="button" className="m-row" onClick={() => setOpen('history')}>
              <span className="m-row__tile">
                <Icon name="clock-history" />
              </span>
              <span className="m-row__text">
                <span className="m-row__name">{t('compare.historyAction')}</span>
                {mine[0] ? <span className="m-row__caption">{t('m.versions.count', { n: mine.length })}</span> : null}
              </span>
              <Icon name="chevron-right" />
            </button>
          </li>
        ) : null}
        {other ? (
          <li>
            <button type="button" className="m-row" onClick={() => setOpen('pair')}>
              <span className="m-row__tile">
                <Icon name="check-circle" />
              </span>
              <span className="m-row__text">
                <span className="m-row__name">{t('pair.title')}</span>
                <span className="m-row__caption">{other.title}</span>
              </span>
              <Icon name="chevron-right" />
            </button>
          </li>
        ) : !resume.variantOf && !isBlankResume(resume) ? (
          <li>
            <button type="button" className="m-row" onClick={createTwin}>
              <span className="m-row__tile">
                <Icon name="plus-lg" />
              </span>
              <span className="m-row__text">
                <span className="m-row__name">{t(resume.locale === 'en-AU' ? 'pair.twinZh' : 'pair.twinEn')}</span>
                <span className="m-row__caption">{t('pair.twinHelp')}</span>
              </span>
            </button>
          </li>
        ) : null}
      </ul>
      <Sheet open={open === 'history'} title={t('compare.historyAction')} onClose={() => setOpen(null)}>
        {open === 'history' ? (
          <History
            resume={resume}
            all={profile.resumes}
            versions={mine}
            deleted={deleted}
            onRestore={(v) => void restore(v)}
            onPutBack={(v) => void putBack(v)}
            onEdit={(change) => edit((p) => updateResume(p, resume.id, change), { immediate: true })}
          />
        ) : null}
      </Sheet>
      <Sheet open={open === 'pair' && other !== undefined} title={t('pair.title')} onClose={() => setOpen(null)}>
        {open === 'pair' && other ? (
          <Pair resume={resume} other={other} all={profile.resumes} onEdit={(id, change) => edit((p) => updateResume(p, id, change), { immediate: true })} />
        ) : null}
      </Sheet>
    </>
  );
}

function useWords(): CompareWords {
  const t = useMT();
  const language = useLanguage();
  return useMemo(() => ({ language, yes: t('common.yes'), no: t('common.no'), present: t('options.present') }), [language, t]);
}

function Difference({ change }: { change: Pick<FieldChange, 'mine' | 'theirs'> }) {
  const t = useMT();
  if (change.mine && change.theirs && change.mine.length + change.theirs.length > 60) {
    return (
      <p className="m-diff">
        {textPieces(change.mine, change.theirs).map((p, i) => (p.kind === 'same' ? <span key={i}>{p.text}</span> : p.kind === 'mine' ? <del key={i}>{p.text}</del> : <ins key={i}>{p.text}</ins>))}
      </p>
    );
  }
  return (
    <p className="m-diff">
      {change.mine ? <del>{change.mine}</del> : <span className="m-row__caption">{t('compare.empty')}</span>} →{' '}
      {change.theirs ? <ins>{change.theirs}</ins> : <span className="m-row__caption">{t('compare.empty')}</span>}
    </p>
  );
}

function History({
  resume,
  all,
  versions,
  deleted,
  onRestore,
  onPutBack,
  onEdit,
}: {
  resume: Resume;
  all: readonly Resume[];
  versions: readonly ResumeVersion[];
  deleted: readonly ResumeVersion[];
  onRestore: (version: ResumeVersion) => void;
  onPutBack: (version: ResumeVersion) => void;
  onEdit: (change: (resume: Resume) => Resume) => void;
}) {
  const t = useMT();
  const language = useLanguage();
  const words = useWords();
  const [chosen, setChosen] = useState(versions[0]?.id ?? '');
  const version = versions.find((v) => v.id === chosen) ?? versions[0];
  const mine = useMemo(() => materializeResume(resume, all), [resume, all]);
  const theirs = useMemo(() => (version ? materializeResume(version.resume, all.map((r) => (r.id === version.resumeId ? version.resume : r))) : null), [version, all]);
  const changes = useMemo(() => (theirs ? compareResumes(mine, theirs, words) : []), [mine, theirs, words]);
  const take = (change: Change) => {
    if (theirs) onEdit((r) => takeOver(r, materializeResume(r, all), theirs, change));
  };
  return (
    <div className="m-sheet-stack">
      {version ? (
        <>
          <select className="m-input" aria-label={t('compare.earlier')} value={version.id} onChange={(e) => setChosen(e.target.value)}>
            {versions.map((v) => (
              <option key={v.id} value={v.id}>
                {whenOf(v.at, language)}
              </option>
            ))}
          </select>
          <p role="status">{changes.length === 0 ? t('compare.same') : t('compare.count', { n: changes.length })}</p>
          {changes.length > 0 ? (
            <>
              <p className="m-help">{t('compare.legend', { other: t('compare.thatVersion') })}</p>
              <button type="button" className="m-button m-button--wide" onClick={() => onRestore(version)}>
                <Icon name="arrow-counterclockwise" />
                <span>{t('compare.restore')}</span>
              </button>
            </>
          ) : null}
          {changes.map((c, i) => (
            <div key={i} className="m-diff__row">
              <span className="m-row__caption">{t(getModule(c.module).labelKey)}</span>
              {c.kind === 'field' ? (
                <>
                  <strong>{t(c.field.labelKey)}</strong>
                  <Difference change={c.field} />
                </>
              ) : c.kind === 'order' ? (
                <>
                  <strong>{t('compare.order')}</strong>
                  <Difference change={c} />
                </>
              ) : c.kind === 'changed' ? (
                <>
                  <strong>{c.title || t('options.tailor.unnamed')}</strong>
                  {c.fields.map((f) => (
                    <div key={f.key}>
                      <span className="m-row__caption">{t(f.labelKey)}</span>
                      <Difference change={f} />
                    </div>
                  ))}
                </>
              ) : (
                <>
                  <strong>{c.title || t('options.tailor.unnamed')}</strong>
                  <span className="m-row__caption">
                    {t(c.kind === 'added' ? 'compare.onlyTheirs' : 'compare.onlyMine')} · {c.detail}
                  </span>
                </>
              )}
              <button type="button" className="m-button m-button--small" onClick={() => take(c)}>
                {t(c.kind === 'removed' ? 'compare.takeOut' : c.kind === 'added' ? 'compare.putIn' : 'compare.take')}
              </button>
            </div>
          ))}
        </>
      ) : (
        <p className="m-help">{t('compare.noHistory')}</p>
      )}
      {deleted.length > 0 ? (
        <>
          <h3 className="m-label">{t('compare.deleted', { n: deleted.length })}</h3>
          {deleted.map((v) => (
            <div key={v.id} className="m-diff__row">
              <strong>{v.resume.title || '—'}</strong>
              <span className="m-row__caption">{whenOf(v.at, language)}</span>
              <button type="button" className="m-button m-button--small" onClick={() => onPutBack(v)}>
                {t('compare.putBack')}
              </button>
            </div>
          ))}
        </>
      ) : null}
    </div>
  );
}

function Pair({ resume, other, all, onEdit }: { resume: Resume; other: Resume; all: readonly Resume[]; onEdit: (id: string, change: (resume: Resume) => Resume) => void }) {
  const t = useMT();
  const words = useWords();
  const mine = useMemo(() => materializeResume(resume, all), [resume, all]);
  const theirs = useMemo(() => materializeResume(other, all), [other, all]);
  const issues = useMemo(() => checkPair(mine, theirs, words), [mine, theirs, words]);
  const nameOf = (side: Side) => (side === 'mine' ? resume : other).title || '—';
  const carry = (issue: PairIssue, to: Side) => {
    const source = to === 'mine' ? theirs : mine;
    onEdit((to === 'mine' ? resume : other).id, (r) => carryOver(r, materializeResume(r, all), source, issue, to));
  };
  return (
    <div className="m-sheet-stack">
      <p className="m-help">{t('pair.lead')}</p>
      {([[resume, other], [other, resume]] as const).map(([to, from]) => (
        <PairWords
          key={to.id}
          resume={to}
          other={from}
          all={all}
          classes={{ box: 'm-card m-card--padded', title: 'm-label', note: 'm-help', item: 'm-diff__row', row: 'm-row-actions', input: 'm-input', area: 'm-textarea', button: 'm-button m-button--small' }}
          onEdit={onEdit}
        />
      ))}
      <p role="status">{issues.length === 0 ? t('pair.same') : t('pair.count', { n: issues.length })}</p>
      {issues.map((issue, i) => (
        <div key={i} className="m-diff__row">
          <span className="m-row__caption">{t(getModule(issue.module).labelKey)}</span>
          {issue.kind === 'entry' ? (
            <>
              <strong>{issue.title || t('options.tailor.unnamed')}</strong>
              <span className="m-row__caption">
                {t('pair.only', { title: nameOf(issue.from) })}
                {issue.dates ? ` · ${issue.dates}` : ''}
              </span>
              <button type="button" className="m-button m-button--small" onClick={() => carry(issue, issue.from === 'mine' ? 'theirs' : 'mine')}>
                {t('pair.begin', { title: nameOf(issue.from === 'mine' ? 'theirs' : 'mine') })}
              </button>
            </>
          ) : (
            <>
              <strong>{[issue.title, t(issue.field.labelKey)].filter(Boolean).join(' · ')}</strong>
              <span className="m-row__caption">
                {nameOf('mine')}: {issue.mine || t('compare.empty')}
              </span>
              <span className="m-row__caption">
                {nameOf('theirs')}: {issue.theirs || t('compare.empty')}
              </span>
              <span className="m-diff__actions">
                {issue.mine ? (
                  <button type="button" className="m-button m-button--small" onClick={() => carry(issue, 'theirs')}>
                    {t('pair.use', { value: issue.mine })}
                  </button>
                ) : null}
                {issue.theirs ? (
                  <button type="button" className="m-button m-button--small" onClick={() => carry(issue, 'mine')}>
                    {t('pair.use', { value: issue.theirs })}
                  </button>
                ) : null}
              </span>
            </>
          )}
        </div>
      ))}
    </div>
  );
}
