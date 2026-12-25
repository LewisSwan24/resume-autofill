// One resume next to another, or next to what it was before: every difference in the editor's words, each of which can
// be taken over, and the whole earlier version put back.
import { useMemo, useState } from 'react';
import { compareResumes, getModule, takeOver, textPieces, type Change, type CompareWords, type FieldChange, type ModuleName } from '../../src/editor';
import { useLanguage, useT } from '../../src/i18n';
import { materializeResume, type Resume } from '../../src/schema';
import type { ResumeVersion } from '../../src/storage';
import { Icon } from '../../src/ui/Icon';
import { formatWhen } from './format';
import { Badge, Button, EmptyState, Field, SelectInput } from './ui/controls';

interface Props {
  resume: Resume;
  allResumes: readonly Resume[];
  versions: readonly ResumeVersion[];
  /** Compare with an earlier version or with another resume first. */
  start: 'history' | 'resumes';
  onEdit: (edit: (resume: Resume) => Resume) => void;
  onRestore: (version: ResumeVersion) => void;
  onClose: () => void;
}

/** Text long enough to read with its changed words marked, rather than old and new side by side. */
const isProse = (c: FieldChange) => c.mine.length + c.theirs.length > 60 && c.mine !== '' && c.theirs !== '';

function Difference({ change }: { change: FieldChange }) {
  const t = useT();
  if (isProse(change)) {
    return (
      <p className="raf-diff__text">
        {textPieces(change.mine, change.theirs).map((p, i) =>
          p.kind === 'same' ? <span key={i}>{p.text}</span> : p.kind === 'mine' ? <del key={i}>{p.text}</del> : <ins key={i}>{p.text}</ins>,
        )}
      </p>
    );
  }
  return (
    <p className="raf-diff__text">
      {change.mine ? <del>{change.mine}</del> : <span className="raf-caption">{t('compare.empty')}</span>} <Icon name="arrow-right" size={14} />{' '}
      {change.theirs ? <ins>{change.theirs}</ins> : <span className="raf-caption">{t('compare.empty')}</span>}
    </p>
  );
}

export function VersionsPanel({ resume, allResumes, versions, start, onEdit, onRestore, onClose }: Props) {
  const t = useT();
  const language = useLanguage();
  const mineVersions = useMemo(() => versions.filter((v) => v.resumeId === resume.id && !v.deleted), [versions, resume.id]);
  const others = allResumes.filter((r) => r.id !== resume.id);
  const base = resume.variantOf ? others.find((r) => r.id === resume.variantOf) : undefined;
  const first = start === 'history' && mineVersions[0] ? `v:${mineVersions[0].id}` : base ? `r:${base.id}` : others[0] ? `r:${others[0].id}` : mineVersions[0] ? `v:${mineVersions[0].id}` : '';
  const [choice, setChoice] = useState(first);
  const version = choice.startsWith('v:') ? mineVersions.find((v) => `v:${v.id}` === choice) : undefined;
  const other = choice.startsWith('r:') ? others.find((r) => `r:${r.id}` === choice) : undefined;
  const source = version?.resume ?? other;

  const words: CompareWords = useMemo(() => ({ language, yes: t('common.yes'), no: t('common.no'), present: t('options.present') }), [language, t]);
  const mine = useMemo(() => materializeResume(resume, allResumes), [resume, allResumes]);
  // An earlier version of a variant inherits from its base as it is now.
  const theirs = useMemo(() => (source ? materializeResume(source, version ? allResumes.map((r) => (r.id === source.id ? source : r)) : allResumes) : null), [source, version, allResumes]);
  const groups = useMemo(() => {
    const byModule = new Map<ModuleName, Change[]>();
    for (const c of theirs ? compareResumes(mine, theirs, words) : []) byModule.set(c.module, [...(byModule.get(c.module) ?? []), c]);
    return [...byModule.entries()];
  }, [mine, theirs, words]);
  const total = groups.reduce((n, [, list]) => n + list.length, 0);

  const nameOfOther = version ? t('compare.thatVersion') : (other?.title ?? '');
  const take = (change: Change) => {
    if (theirs) onEdit((r) => takeOver(r, materializeResume(r, allResumes), theirs, change));
  };

  return (
    <section className="raf-card raf-form-stack" aria-label={t('compare.title')}>
      <div className="raf-row raf-diff__head">
        <h2 className="raf-heading">{t('compare.heading', { title: resume.title || '—' })}</h2>
        <Button icon="x-lg" onClick={onClose}>
          {t('common.close')}
        </Button>
      </div>
      {mineVersions.length + others.length === 0 ? (
        <EmptyState>{t('compare.nothing')}</EmptyState>
      ) : (
        <>
          <Field label={t('compare.with')} help={mineVersions.length === 0 ? t('compare.noHistory') : undefined}>
            {(ctrl) => (
              <SelectInput {...ctrl} value={choice} onChange={(e) => setChoice(e.target.value)}>
                {mineVersions.length > 0 ? (
                  <optgroup label={t('compare.earlier')}>
                    {mineVersions.map((v) => (
                      <option key={v.id} value={`v:${v.id}`}>
                        {formatWhen(v.at, language, t('options.today'))}
                      </option>
                    ))}
                  </optgroup>
                ) : null}
                {others.length > 0 ? (
                  <optgroup label={t('options.resumes')}>
                    {others.map((r) => (
                      <option key={r.id} value={`r:${r.id}`}>
                        {r.title || '—'}
                      </option>
                    ))}
                  </optgroup>
                ) : null}
              </SelectInput>
            )}
          </Field>
          {source ? (
            <div className="raf-row">
              <span className="raf-caption" role="status">
                {total === 0 ? t('compare.same') : t('compare.count', { n: total })}
              </span>
              {version && total > 0 ? (
                <Button icon="arrow-counterclockwise" onClick={() => onRestore(version)}>
                  {t('compare.restore')}
                </Button>
              ) : null}
            </div>
          ) : null}
          {total > 0 ? <p className="raf-caption">{t('compare.legend', { other: nameOfOther })}</p> : null}
          {groups.map(([module, changes]) => (
            <div key={module} className="raf-diff__group">
              <h3 className="raf-subheading">{t(getModule(module).labelKey)}</h3>
              <ul className="raf-diff">
                {changes.map((c, i) => (
                  <li key={`${c.kind}-${i}`} className="raf-diff__row">
                    <div className="raf-diff__body">
                      {c.kind === 'field' ? (
                        <>
                          <strong>{t(c.field.labelKey)}</strong>
                          <Difference change={c.field} />
                        </>
                      ) : c.kind === 'order' ? (
                        <>
                          <strong>{t('compare.order')}</strong>
                          <Difference change={{ key: 'order', labelKey: '', mine: c.mine, theirs: c.theirs }} />
                        </>
                      ) : c.kind === 'changed' ? (
                        <>
                          <strong>{c.title || t('options.tailor.unnamed')}</strong>
                          {c.fields.map((f) => (
                            <div key={f.key}>
                              <span className="raf-caption">{t(f.labelKey)}</span>
                              <Difference change={f} />
                            </div>
                          ))}
                        </>
                      ) : (
                        <>
                          <span className="raf-row">
                            <strong>{c.title || t('options.tailor.unnamed')}</strong>
                            <Badge>{t(c.kind === 'added' ? 'compare.onlyTheirs' : 'compare.onlyMine')}</Badge>
                          </span>
                          <p className="raf-caption raf-diff__detail">{c.detail}</p>
                        </>
                      )}
                    </div>
                    <Button onClick={() => take(c)}>{t(c.kind === 'removed' ? 'compare.takeOut' : c.kind === 'added' ? 'compare.putIn' : 'compare.take')}</Button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </>
      )}
    </section>
  );
}
