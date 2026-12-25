// The Chinese and the English resume checked against each other: entries only one has, and dates, grades and numbers that
// differ. Each can be carried to either side; words are left for the applicant to write.
import { useMemo } from 'react';
import { carryOver, checkPair, getModule, type CompareWords, type ModuleName, type PairIssue, type Side } from '../../src/editor';
import { useLanguage, useT } from '../../src/i18n';
import { materializeResume, type Resume } from '../../src/schema';
import { PairWords } from '../../src/ui/PairWords';
import { Badge, Button, EmptyState } from './ui/controls';

interface Props {
  resume: Resume;
  other: Resume;
  allResumes: readonly Resume[];
  onEdit: (id: string, edit: (resume: Resume) => Resume) => void;
  onClose: () => void;
}

export function PairPanel({ resume, other, allResumes, onEdit, onClose }: Props) {
  const t = useT();
  const language = useLanguage();
  const words: CompareWords = useMemo(() => ({ language, yes: t('common.yes'), no: t('common.no'), present: t('options.present') }), [language, t]);
  const mine = useMemo(() => materializeResume(resume, allResumes), [resume, allResumes]);
  const theirs = useMemo(() => materializeResume(other, allResumes), [other, allResumes]);
  const groups = useMemo(() => {
    const byModule = new Map<ModuleName, PairIssue[]>();
    for (const issue of checkPair(mine, theirs, words)) byModule.set(issue.module, [...(byModule.get(issue.module) ?? []), issue]);
    return [...byModule.entries()];
  }, [mine, theirs, words]);
  const total = groups.reduce((n, [, list]) => n + list.length, 0);
  const nameOf = (side: Side) => (side === 'mine' ? resume : other).title || '—';
  const carry = (issue: PairIssue, to: Side) => {
    const source = to === 'mine' ? theirs : mine;
    onEdit((to === 'mine' ? resume : other).id, (r) => carryOver(r, materializeResume(r, allResumes), source, issue, to));
  };

  return (
    <section className="raf-card raf-form-stack" aria-label={t('pair.title')}>
      <div className="raf-row raf-diff__head">
        <h2 className="raf-heading">{t('pair.heading', { a: resume.title || '—', b: other.title || '—' })}</h2>
        <Button icon="x-lg" onClick={onClose}>
          {t('common.close')}
        </Button>
      </div>
      <p className="raf-caption">{t('pair.lead')}</p>
      {([[resume, other], [other, resume]] as const).map(([to, from]) => (
        <PairWords
          key={to.id}
          resume={to}
          other={from}
          all={allResumes}
          classes={{ box: 'raf-tracker-job', note: 'raf-caption', item: 'raf-form-stack', row: 'raf-row', input: 'raf-input', area: 'raf-textarea', button: 'raf-btn' }}
          onEdit={onEdit}
        />
      ))}
      {total === 0 ? <EmptyState icon="check-circle">{t('pair.same')}</EmptyState> : <p role="status">{t('pair.count', { n: total })}</p>}
      {groups.map(([module, issues]) => (
        <div key={module} className="raf-diff__group">
          <h3 className="raf-subheading">{t(getModule(module).labelKey)}</h3>
          <ul className="raf-diff">
            {issues.map((issue) =>
              issue.kind === 'entry' ? (
                <li key={`e:${issue.from}:${issue.index}`} className="raf-diff__row">
                  <div className="raf-diff__body">
                    <span className="raf-row">
                      <strong>{issue.title || t('options.tailor.unnamed')}</strong>
                      <Badge>{t('pair.only', { title: nameOf(issue.from) })}</Badge>
                    </span>
                    {issue.dates ? <p className="raf-caption">{issue.dates}</p> : null}
                  </div>
                  <Button onClick={() => carry(issue, issue.from === 'mine' ? 'theirs' : 'mine')}>{t('pair.begin', { title: nameOf(issue.from === 'mine' ? 'theirs' : 'mine') })}</Button>
                </li>
              ) : (
                <li key={`f:${issue.mineIndex ?? ''}:${issue.field.key}`} className="raf-diff__row">
                  <div className="raf-diff__body">
                    <strong>{[issue.title, t(issue.field.labelKey)].filter(Boolean).join(' · ')}</strong>
                    <p className="raf-caption">
                      {nameOf('mine')}: {issue.mine || t('compare.empty')}
                    </p>
                    <p className="raf-caption">
                      {nameOf('theirs')}: {issue.theirs || t('compare.empty')}
                    </p>
                  </div>
                  <div className="raf-row">
                    {issue.mine ? <Button onClick={() => carry(issue, 'theirs')}>{t('pair.use', { value: issue.mine })}</Button> : null}
                    {issue.theirs ? <Button onClick={() => carry(issue, 'mine')}>{t('pair.use', { value: issue.theirs })}</Button> : null}
                  </div>
                </li>
              ),
            )}
          </ul>
        </div>
      ))}
    </section>
  );
}
