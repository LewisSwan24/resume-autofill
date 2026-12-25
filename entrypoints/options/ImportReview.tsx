// The check before anything is stored: what the file says on the left, what was read from it on the right.
// Everything here is local state. Only two buttons write: one adds a new resume, the other updates the one that is open.
import { useEffect, useMemo, useState } from 'react';
import { MODULES, enumOptions } from '../../src/editor';
import { useLanguage, useT, type MessageKey } from '../../src/i18n';
import type { TextLine } from '../../src/import/extract/types';
import type { Draft, DraftField } from '../../src/import/parse';
import { titleFromFileName } from '../../src/import/parse/clean';
import { LOCALES, type Locale, type Resume } from '../../src/schema';
import { isSkill } from '../../src/import/choose';
import { Button, Checkbox, Field, Input, Notice, Segmented, SelectInput, Textarea } from './ui/controls';

/** Why the last save stored nothing. */
export type ReviewProblem = { kind: 'store' } | { kind: 'other_resume' } | { kind: 'fields'; paths: string[] };

interface Props {
  fileName: string;
  lines: TextLine[];
  draft: Draft;
  /** The name, when it has been changed once already. */
  title?: string;
  busy?: boolean;
  problem?: ReviewProblem | undefined;
  onCancel: () => void;
  onSave: (draft: Draft, title: string) => void;
  /** The resume that is open, which this file can update. */
  target?: Resume | undefined;
  onUpdate?: (draft: Draft) => void;
  /** The languages there is a resume in. */
  haveLocales?: readonly Locale[];
  /** Told of every change. This page can go away while the applicant looks at another tab. */
  onEdit?: (draft: Draft, title: string) => void;
}

const PROBLEM_TEXT: Record<ReviewProblem['kind'], MessageKey> = {
  store: 'options.import.saveFailed',
  other_resume: 'options.import.fixOther',
  fields: 'options.import.fixFields',
};

/** Read as a choice, with the codes a resume keeps. */
const ENUM_OF: Record<string, string> = {
  degree: 'degree', gender: 'gender', politicalStatus: 'politicalStatus', maritalStatus: 'maritalStatus', test: 'languageTest', proficiency: 'proficiency',
  status: 'workRightsStatus', schoolType: 'schoolType', salaryCurrency: 'salaryCurrency', salaryPeriod: 'salaryPeriod',
};
/** The kind of a paper is a choice too; the kind of a job is not shown. */
const PAPER_KIND = /^papers\.\d+\.kind$/;
const isHidden = (path: string): boolean => HIDDEN.has(lastOf(path)) && !PAPER_KIND.test(path);
/** Not for showing: whether a job is current follows from its end date being empty, and its kind from its section. */
const HIDDEN = new Set(['current', 'kind']);

const NAMED_BY_MODULE: ReadonlySet<string> = new Set(['papers', 'training', 'campus', 'awards', 'certificates']);
const MODULE_ORDER = ['basics', 'contact', 'workRights', 'jobIntention', 'education', 'work', 'projects', 'papers', 'training', 'campus', 'awards', 'certificates', 'skills', 'languages', 'selfIntroduction', 'hobbies'];
/** A test read into a language entry's list: `languages.0.tests.<n>.<field>`. */
const TEST_PATH = /^languages\.\d+\.tests\.(\d+)\.(test|score)$/;

interface Group {
  key: string;
  module: string;
  /** 1 for the first entry of a list. Null for a module that is not a list. */
  entry: number | null;
  fields: { field: DraftField; index: number }[];
}

function groupsOf(fields: DraftField[]): Group[] {
  const groups = new Map<string, Group>();
  fields.forEach((field, index) => {
    const parts = field.path.split('.');
    if (isHidden(field.path)) return;
    // Skills are one list to choose from, and everything else in a list is an entry with fields of its own.
    const entry = !isSkill(field) && parts[1] !== undefined && /^\d+$/.test(parts[1]) ? Number(parts[1]) : null;
    const key = entry === null ? parts[0]! : `${parts[0]}.${entry}`;
    let group = groups.get(key);
    if (!group) groups.set(key, (group = { key, module: parts[0]!, entry: entry === null ? null : entry + 1, fields: [] }));
    group.fields.push({ field, index });
  });
  return [...groups.values()].sort(
    (a, b) => MODULE_ORDER.indexOf(a.module) - MODULE_ORDER.indexOf(b.module) || (a.entry ?? 0) - (b.entry ?? 0),
  );
}

const lastOf = (path: string): string => path.split('.').pop()!;

export function ImportReview({ fileName, lines, draft, title: firstTitle, busy, problem, onCancel, onSave, target, onUpdate, haveLocales = [], onEdit }: Props) {
  const t = useT();
  const language = useLanguage();
  const [fields, setFields] = useState(draft.fields);
  const [locale, setLocale] = useState<Locale>(draft.locale);
  // A file can be named after what is in it.
  const [title, setTitle] = useState(firstTitle ?? titleFromFileName(fileName));
  // The file as it was read can hold what nobody wants on screen: it stays folded until asked for.
  const [sourceOpen, setSourceOpen] = useState(false);
  const [activeLine, setActiveLine] = useState<number | null>(null);
  const groups = useMemo(() => groupsOf(fields), [fields]);
  const skills = fields.filter(isSkill);
  useEffect(() => onEdit?.({ locale, fields }, title), [locale, fields, title, onEdit]);
  const refused = problem?.kind === 'fields' ? problem.paths : [];
  const toCheck = fields.filter((f) => f.certainty === 'check' && !f.skip && !isSkill(f) && !isHidden(f.path)).length;

  const canUpdate = !!target && !!onUpdate && target.locale === locale;
  // The same person's resume in the same language: a newer version of it, more likely than a second one.
  const said = (path: string) => fields.find((f) => f.path === path && !f.skip)?.value.trim() ?? '';
  const sameEmail = !!said('contact.email') && said('contact.email').toLowerCase() === target?.contact.email.trim().toLowerCase();
  const sameName = !!said('basics.givenName') && said('basics.givenName') === target?.basics.givenName && said('basics.familyName') === target.basics.familyName;
  const samePerson = canUpdate && (sameEmail || sameName);

  const edit = (index: number, value: string) => setFields((prev) => prev.map((f, i) => (i === index ? { ...f, value } : f)));
  /** The whole of `projects.2`, its hidden parts included. */
  const leaveOut = (prefix: string, skip: boolean) =>
    setFields((prev) => prev.map((f) => (f.path.startsWith(`${prefix}.`) ? { ...f, skip } : f)));
  const showSource = (line: number) => {
    setActiveLine(line);
    document.getElementById(`raf-source-${line}`)?.scrollIntoView?.({ block: 'nearest' });
  };

  const fieldLabel = (path: string): string => {
    const name = lastOf(path);
    // A native place has a city, and everything else has a field of the same name.
    if (path.startsWith('basics.nativePlace.')) return t('options.field.nativePlace');
    if (path === 'workRights.status') return t('options.field.workRightsStatus');
    if (path.startsWith('basics.birthPlace.')) return t('options.field.birthPlace');
    if (/^projects\.\d+\.name$/.test(path)) return t('options.module.projects');
    // Each test is a row of its own: the test, then its score beside the same number.
    const test = TEST_PATH.exec(path);
    if (test) {
      const item = t('options.tests.item', { n: Number(test[1]) + 1 });
      return test[2] === 'test' ? item : `${item} · ${t('options.field.score')}`;
    }
    // The editor's own name for it: "name" is an award here and a certificate there.
    const own = MODULES.find((m) => m.module === path.split('.')[0])?.fields.find((f) => f.key === name);
    return t(own && NAMED_BY_MODULE.has(path.split('.')[0]!) ? own.labelKey : (`options.field.${name}` as MessageKey));
  };

  const update = canUpdate ? (
    <Button {...(samePerson ? { variant: 'primary' as const, icon: 'check-lg' as const } : {})} disabled={busy} onClick={() => onUpdate({ locale, fields })}>
      {t('options.import.update', { title: target.title })}
    </Button>
  ) : null;

  return (
    <section className="raf-review" aria-label={t('options.import.title')}>
      <div className="raf-review__head">
        <div>
          <h2 className="raf-heading">{t('options.import.title')}</h2>
          <p className="raf-caption">{t('options.import.lead', { name: fileName })}</p>
        </div>
        <div className="raf-review__actions">
          <Button onClick={onCancel} disabled={busy}>
            {t('common.cancel')}
          </Button>
          {canUpdate && !samePerson ? update : null}
          <Button {...(samePerson ? {} : { variant: 'primary' as const, icon: 'check-lg' as const })} disabled={busy} onClick={() => onSave({ locale, fields }, title.trim() || fileName)}>
            {t('options.import.save')}
          </Button>
          {samePerson ? update : null}
        </div>
      </div>

      {canUpdate ? <p className="raf-caption">{t('options.import.updateNote', { title: target.title })}</p> : null}
      {!canUpdate && haveLocales.includes(locale) ? <p className="raf-caption">{t('options.import.updateOther', { locale })}</p> : null}
      {problem ? <Notice tone="danger">{t(PROBLEM_TEXT[problem.kind])}</Notice> : null}
      <Notice>{toCheck > 0 ? t('options.import.toCheck', { count: toCheck }) : t('options.import.nothingToCheck')}</Notice>

      <div className="raf-review__body">
        <div className="raf-review__source" tabIndex={0} role="region" aria-label={t('options.import.source')}>
          <h3 className="raf-subheading">{t('options.import.source')}</h3>
          <Notice>{t('options.import.sourceNote')}</Notice>
          <Button onClick={() => setSourceOpen((v) => !v)} aria-expanded={sourceOpen}>
            {t(sourceOpen ? 'options.import.sourceHide' : 'options.import.sourceShow')}
          </Button>
          {sourceOpen && (
            <ol className="raf-review__lines">
              {lines.map((line, i) => (
                <li key={i} id={`raf-source-${i}`} className={i === activeLine ? 'is-active' : undefined}>
                  {line.text}
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="raf-review__fields">
          <Field label={t('options.import.resumeTitle')}>
            {(control) => <Input {...control} value={title} onChange={(e) => setTitle(e.target.value)} />}
          </Field>
          <Segmented label={t('options.newLocale')} visibleLabel value={locale} options={LOCALES.map((l) => ({ value: l, label: l }))} onChange={setLocale} />

          {groups.map((group) => {
            const title = group.module === 'selfIntroduction' ? t('options.module.about') : group.module === 'hobbies' ? t('options.field.hobbies') : t(`options.module.${group.module}` as MessageKey);
            if (group.module === 'skills') {
              return (
                <fieldset key={group.key} className="raf-review__group">
                  <legend>{title}</legend>
                  <p className="raf-caption">{t('options.import.skills', { chosen: skills.filter((f) => !f.skip).length, total: skills.length })}</p>
                  <div className="raf-review__choices">
                    {group.fields.map(({ field }) => (
                      <Checkbox key={field.path} label={field.value} checked={!field.skip} onChange={(on) => leaveOut(field.path.replace(/\.name$/, ''), !on)} />
                    ))}
                  </div>
                </fieldset>
              );
            }
            const heading = group.entry === null ? title : `${title} ${group.entry}`;
            const out = group.fields.every(({ field }) => field.skip);
            return (
            <fieldset key={group.key} className="raf-review__group">
              <legend>{heading}</legend>
              {group.entry === null ? null : (
                <div className="raf-review__keep">
                  {out ? <span className="raf-caption">{`${group.fields.find(({ field }) => /\.(?:name|school|company|language)$/.test(field.path))?.field.value ?? ''} ${t('options.import.leftOut')}`.trim()}</span> : null}
                  <Button aria-label={`${t(out ? 'options.import.putBack' : 'options.import.leaveOut')} ${heading}`} onClick={() => leaveOut(group.key, !out)}>
                    {t(out ? 'options.import.putBack' : 'options.import.leaveOut')}
                  </Button>
                </div>
              )}
              {out ? null : group.fields.map(({ field, index }) => {
                const name = lastOf(field.path);
                const domain = PAPER_KIND.test(field.path) ? 'paperKind' : ENUM_OF[name];
                const cls = field.certainty === 'check' ? 'raf-review__field is-check' : 'raf-review__field';
                return (
                  <div key={field.path} className={cls} data-path={field.path} onFocusCapture={() => showSource(field.line)}>
                    <Field
                      label={fieldLabel(field.path)}
                      help={field.certainty === 'check' ? t('options.import.check') : undefined}
                      error={refused.includes(field.path) ? t('options.import.notValid') : null}
                    >
                      {(control) =>
                        domain ? (
                          <SelectInput {...control} value={field.value} onChange={(e) => edit(index, e.target.value)}>
                            <option value="">{t('common.unset')}</option>
                            {enumOptions(domain, language).map((o) => (
                              <option key={o.value} value={o.value}>
                                {o.label}
                              </option>
                            ))}
                          </SelectInput>
                        ) : field.value.includes('\n') || name === 'description' ? (
                          <Textarea {...control} value={field.value} rows={4} onChange={(e) => edit(index, e.target.value)} />
                        ) : (
                          <Input {...control} value={field.value} onChange={(e) => edit(index, e.target.value)} />
                        )
                      }
                    </Field>
                  </div>
                );
              })}
            </fieldset>
            );
          })}
        </div>
      </div>
    </section>
  );
}
