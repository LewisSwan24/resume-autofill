// A resume next to a job: what the job asks for and the resume says, which entries speak to it, and a version of the
// resume made for it. The job comes from the application list or is pasted.
import { useEffect, useMemo, useState } from 'react';
import { useT } from '../../src/i18n';
import { materializeResume, type Profile, type Resume } from '../../src/schema';
import { analyzeResumeAgainstJd, createJobVariant, generateTailoredSummaryDraft, type ExperienceRelevance, type JdAnalysisResult, type TailoredRewriteDraft } from '../../src/tailor';
import { loadApplications, updateApplication, type ApplicationRecord } from '../../src/tracker';
import { RecipesCard } from './RecipesCard';
import { nameOf } from './tracker/labels';
import { readFileText } from '../../src/import/read';
import { TextFromFile } from '../../src/ui/TextFromFile';
import { Badge, Button, Checkbox, EmptyState, Field, Input, Notice, SelectInput, Textarea } from './ui/controls';
import { useToast } from './ui/Toast';

interface TailorPanelProps {
  profile: Profile;
  resume: Resume | null;
  onCommit: (next: Profile, options?: { immediate?: boolean }) => Promise<void>;
  onSelectResume: (id: string) => void;
}

const entryKey = (e: ExperienceRelevance) => `${e.section}:${e.index}`;

/** Entries of a long section that say nothing the job asks for start unticked. */
function firstHidden(analysis: JdAnalysisResult): Set<string> {
  const hidden = new Set<string>();
  for (const section of ['work', 'projects'] as const) {
    const entries = analysis.experienceRelevance.filter((e) => e.section === section);
    if (entries.length > 2 && entries.some((e) => e.score > 0)) for (const e of entries) if (e.score === 0) hidden.add(entryKey(e));
  }
  return hidden;
}

export function TailorPanel({ profile, resume, onCommit, onSelectResume }: TailorPanelProps) {
  const t = useT();
  const toast = useToast();
  const [records, setRecords] = useState<readonly ApplicationRecord[]>([]);
  const [recordId, setRecordId] = useState('');
  const [jdText, setJdText] = useState('');
  const [role, setRole] = useState('');
  const [analysis, setAnalysis] = useState<JdAnalysisResult | null>(null);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [rewrite, setRewrite] = useState<TailoredRewriteDraft | null>(null);
  const [draftSummary, setDraftSummary] = useState('');
  const [rewriting, setRewriting] = useState(false);

  useEffect(() => {
    let gone = false;
    void loadApplications().then((list) => !gone && setRecords(list.filter((r) => r.job?.text)), () => undefined);
    return () => {
      gone = true;
    };
  }, []);

  // A variant is matched as it fills: with what it inherits from its base.
  const view = useMemo(() => (resume ? materializeResume(resume, profile.resumes) : null), [resume, profile.resumes]);
  const record = records.find((r) => r.id === recordId);

  const analyze = (text: string, known?: string) => {
    if (!view || !text.trim()) return;
    const result = analyzeResumeAgainstJd(view, text, known ? { role: known } : {});
    setRewrite(null);
    setDraftSummary('');
    setAnalysis(result);
    setRole(result.targetRole);
    setHidden(firstHidden(result));
  };

  const chooseRecord = (id: string) => {
    setRecordId(id);
    const chosen = records.find((r) => r.id === id);
    if (!chosen?.job) return;
    setJdText(chosen.job.text);
    analyze(chosen.job.text, chosen.position);
  };

  const draft = async () => {
    if (!view || !analysis) return;
    setRewriting(true);
    try {
      const res = await generateTailoredSummaryDraft({ resume: view, targetRole: role, matchedKeywords: analysis.matchedKeywords, settings: profile.settings });
      if (res) {
        setRewrite(res);
        setDraftSummary(res.rewrittenText);
      } else toast.push({ text: t('options.tailor.noIntro') });
    } finally {
      setRewriting(false);
    }
  };

  const save = async () => {
    if (!resume || !analysis) return;
    const hiddenOf = (section: 'work' | 'projects') => analysis.experienceRelevance.filter((e) => e.section === section && hidden.has(entryKey(e))).map((e) => e.index);
    const { profile: next, variant } = createJobVariant(
      profile,
      resume,
      { ...analysis, targetRole: role.trim() },
      { summary: draftSummary, hidden: { work: hiddenOf('work'), projects: hiddenOf('projects') }, ...(record ? { company: record.company } : {}) },
    );
    await onCommit(next, { immediate: true });
    if (record) await updateApplication(record.id, { variantId: variant.id, variantTitle: variant.title }).catch(() => undefined);
    onSelectResume(variant.id);
    toast.push({ text: t('options.tailor.variantSaved', { title: variant.title }) });
  };

  return (
    <div className="raf-form-stack">
      <section className="raf-card raf-form-stack" aria-label={t('options.tailor.title')}>
        <h2 className="raf-heading">{t('options.tailor.title')}</h2>
        <p className="raf-caption">{t('options.tailor.lead')}</p>

        {!resume ? (
          <EmptyState icon="file-earmark-text">{t('options.empty')}</EmptyState>
        ) : (
          <>
            {records.length > 0 ? (
              <Field label={t('options.tailor.fromList')}>
                {(ctrl) => (
                  <SelectInput {...ctrl} value={recordId} onChange={(e) => chooseRecord(e.target.value)}>
                    <option value="">{t('options.tailor.paste')}</option>
                    {records.map((r) => (
                      <option key={r.id} value={r.id}>
                        {nameOf(r)}
                        {r.position ? ` · ${r.position}` : ''}
                      </option>
                    ))}
                  </SelectInput>
                )}
              </Field>
            ) : null}
            <Field label={t('options.tailor.jdLabel')}>
              {(ctrl) => (
                <Textarea {...ctrl} rows={record ? 8 : 5} value={jdText} placeholder={t('options.tailor.jdPlaceholder')} onChange={(e) => setJdText(e.target.value)} />
              )}
            </Field>
            <TextFromFile read={readFileText} onText={setJdText} classes={{ button: 'raf-btn', note: 'raf-caption' }} />
            <div className="raf-row-actions">
              <Button variant="primary" disabled={!jdText.trim()} onClick={() => analyze(jdText, record?.position)}>
                {t('options.tailor.analyze')}
              </Button>
            </div>

            {analysis ? (
              <div className="raf-form-stack">
                <Notice tone="info">
                  {t('options.tailor.score', { score: analysis.matchScore, hit: analysis.matchedKeywords.length, total: analysis.totalKeywords })}
                </Notice>
                {analysis.matchedKeywords.length > 0 ? (
                  <div className="raf-keywords">
                    <strong>{t('options.tailor.matched')}: </strong>
                    {analysis.matchedKeywords.map((kw) => (
                      <Badge key={kw}>{kw}</Badge>
                    ))}
                  </div>
                ) : null}
                {analysis.missingKeywords.length > 0 ? (
                  <p className="raf-caption">
                    <strong>{t('options.tailor.missing')}: </strong>
                    {analysis.missingKeywords.join(', ')}. {t('job.onlyTrue')}
                  </p>
                ) : null}

                <Field label={t('options.tailor.role')}>{(ctrl) => <Input {...ctrl} maxLength={80} value={role} onChange={(e) => setRole(e.target.value)} />}</Field>

                {analysis.experienceRelevance.length > 0 ? (
                  <fieldset className="raf-tailor-entries">
                    <legend className="raf-subheading">{t('options.tailor.entries')}</legend>
                    <p className="raf-caption">{t('options.tailor.entriesHelp')}</p>
                    {analysis.experienceRelevance.map((e) => {
                      const key = entryKey(e);
                      return (
                        <div key={key} className="raf-tailor-entry">
                          <Checkbox
                            label={e.title.replace(/^ ?· |· $/g, '') || t('options.tailor.unnamed')}
                            checked={!hidden.has(key)}
                            onChange={(on) =>
                              setHidden((prev) => {
                                const next = new Set(prev);
                                if (on) next.delete(key);
                                else next.add(key);
                                return next;
                              })
                            }
                          />
                          <span className="raf-caption">{e.matchedTerms.length > 0 ? t('options.tailor.speaksTo', { list: e.matchedTerms.slice(0, 8).join(', ') }) : t('options.tailor.speaksToNone')}</span>
                        </div>
                      );
                    })}
                  </fieldset>
                ) : null}

                <div className="raf-row-actions">
                  <Button disabled={rewriting} onClick={() => void draft()}>
                    {t('options.tailor.rewriteSummary')}
                  </Button>
                  <Button variant="primary" onClick={() => void save()}>
                    {t('options.tailor.saveVariant')}
                  </Button>
                </div>
              </div>
            ) : null}

            {rewrite ? (
              <div className="raf-form-stack">
                <p className="raf-caption">
                  {rewrite.source === 'bm25' ? t('options.tailor.source.template') : t('options.tailor.source.ai', { source: t(`panel.ai.source.${rewrite.source}`) })}
                </p>
                {rewrite.fallbackUsed ? (
                  <Notice tone="info">{rewrite.source === 'bm25' ? t('options.tailor.fallbackTemplate') : t(`panel.ai.fallbackNotice.${rewrite.source}`)}</Notice>
                ) : null}
                {!rewrite.factCheck.ok ? <Notice tone="danger">{t('options.tailor.factWarn', { metrics: rewrite.factCheck.inventedMetrics.join(', ') })}</Notice> : null}
                <Field label={t('options.field.selfIntroduction')}>
                  {(ctrl) => <Textarea {...ctrl} rows={4} value={draftSummary} onChange={(e) => setDraftSummary(e.target.value)} />}
                </Field>
              </div>
            ) : null}
          </>
        )}
      </section>

      <RecipesCard profile={profile} onCommit={onCommit} />
    </div>
  );
}
