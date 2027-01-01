// The answer library: written answers the applicant may use again, to search, sort by tag, change, copy and add to.
import { SiteAnswerList } from '../../src/ui/SiteAnswerList';
import { useEffect, useMemo, useRef, useState } from 'react';
import { browser } from 'wxt/browser';
import { useLanguage, useT } from '../../src/i18n';
import { answersInResumes, answersToCsv, answersToMarkdown, readAnswers, withFileAnswers, dropAnswer, editAnswer, keepAnswer, readOpenQuestions, searchAnswers, stillOpen, tagsIn, ANSWER_MAX, QUESTION_MAX, type OpenQuestion, type SavedAnswer } from '../../src/library';
import type { Profile } from '../../src/schema';
import { readAskedShort, type AskedShort } from '../../src/library/askedShort';
import { ASKED_SHORT_KEY, OPEN_QUESTIONS_KEY, forgetAskedShort, forgetOpenQuestion, loadAskedShort, loadOpenQuestions, setAskedShortOn } from '../../src/storage';
import { answeredBefore } from '../../src/library/elsewhere';
import { alike } from '../../src/library/sameQuestion';
import { CommonAnswers } from '../../src/ui/CommonAnswers';
import { TaughtList } from '../../src/ui/TaughtList';
import { textOfFile } from '../../src/import/text';
import { questionBank } from '../../src/interview/bank';
import { loadApplications, type ApplicationRecord } from '../../src/tracker';
import { StoryBuilder } from '../../src/ui/StoryBuilder';
import { Shorten } from '../../src/ui/Shorten';
import { WritingHints } from '../../src/ui/WritingHints';
import { formatWhen } from './format';
import { Badge, Button, EmptyState, Field, IconButton, Input, Textarea, cx } from './ui/controls';
import { saveText } from './tracker/labels';
import { TagInput } from './ui/TagInput';
import { useToast } from './ui/Toast';

interface Props {
  profile: Profile;
  onCommit: (next: Profile, options?: { immediate?: boolean }) => Promise<void>;
  /** What to look for when the page opens. */
  start?: string;
}

interface Draft {
  question: string;
  answer: string;
  tags: string[];
  company: string;
}
const EMPTY: Draft = { question: '', answer: '', tags: [], company: '' };
/** More than this and a long answer is folded until asked for. */
const FOLD_AT = 220;

function AnswerForm({ start, companies, resumes, onSave, onCancel }: { start: Draft; companies: readonly string[]; resumes: Profile['resumes']; onSave: (draft: Draft) => void; onCancel: () => void }) {
  const t = useT();
  const [draft, setDraft] = useState(start);
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const ready = draft.question.trim() !== '' && draft.answer.trim() !== '';
  return (
    <form
      className="raf-form-stack raf-answer-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) onSave(draft);
      }}
    >
      <Field label={t('library.question')}>{(c) => <Input {...c} autoFocus value={draft.question} maxLength={QUESTION_MAX} onChange={(e) => set({ question: e.target.value })} />}</Field>
      <Field label={t('library.answer')} help={t('library.length', { n: [...draft.answer].length })}>
        {(c) => <Textarea {...c} rows={8} value={draft.answer} maxLength={ANSWER_MAX} onChange={(e) => set({ answer: e.target.value })} />}
      </Field>
      <StoryBuilder question={draft.question} text={draft.answer} resumes={resumes} classes={{ box: 'raf-tracker-job', label: 'raf-field__label', input: 'raf-input raf-textarea', button: 'raf-btn', note: 'raf-field__help', row: 'raf-row' }} onText={(answer) => set({ answer: answer.slice(0, ANSWER_MAX) })} />
      <Shorten text={draft.answer} question={draft.question} classes={{ box: 'raf-tracker-job', label: 'raf-field__label', input: 'raf-input', button: 'raf-btn', note: 'raf-field__help', row: 'raf-row', choice: 'raf-choice', check: 'raf-checkbox' }} onText={(answer) => set({ answer })} />
      <WritingHints className="raf-caption" text={draft.answer} question={draft.question} company={draft.company} companies={companies} resumes={resumes} />
      <Field label={t('library.tags')} help={t('library.tagsHelp')}>
        {(c) => <TagInput {...c} value={draft.tags} onChange={(tags) => set({ tags })} />}
      </Field>
      <Field label={t('library.company')} help={t('library.companyHelp')}>
        {(c) => <Input {...c} value={draft.company} maxLength={80} onChange={(e) => set({ company: e.target.value })} />}
      </Field>
      <div className="raf-row">
        <Button type="submit" variant="primary" disabled={!ready}>
          {t('library.save')}
        </Button>
        <Button onClick={onCancel}>{t('common.cancel')}</Button>
      </div>
    </form>
  );
}

function AnswerCard({ item, onEdit, onDrop }: { item: SavedAnswer; onEdit: () => void; onDrop: () => void }) {
  const t = useT();
  const language = useLanguage();
  const toast = useToast();
  const [all, setAll] = useState(false);
  const long = item.answer.length > FOLD_AT;
  const copy = () =>
    navigator.clipboard.writeText(item.answer).then(
      () => toast.push({ text: t('library.copied') }),
      () => toast.push({ text: t('library.copyFailed') }),
    );
  return (
    <li className="raf-answer">
      <div className="raf-answer__head">
        <h3 className="raf-answer__question">{item.question}</h3>
        <span className="raf-answer__buttons">
          <IconButton icon="copy" label={t('library.copy')} onClick={() => void copy()} />
          <IconButton icon="pencil" label={t('library.edit')} onClick={onEdit} />
          <IconButton icon="trash" danger label={t('library.delete')} onClick={onDrop} />
        </span>
      </div>
      <p className="raf-answer__text">{long && !all ? `${item.answer.slice(0, FOLD_AT).trimEnd()}…` : item.answer}</p>
      {long ? (
        <button type="button" className="raf-linklike" aria-expanded={all} onClick={() => setAll(!all)}>
          {t(all ? 'library.less' : 'library.more')}
        </button>
      ) : null}
      <div className="raf-answer__foot">
        {item.company ? <Badge>{t('library.for', { company: item.company })}</Badge> : null}
        {item.tags.map((tag) => (
          <Badge key={tag}>{tag}</Badge>
        ))}
        <span className="raf-caption">
          {t('library.length', { n: [...item.answer].length })}
          {' · '}
          {item.uses > 0 && item.usedAt ? t('library.used', { n: item.uses, when: formatWhen(item.usedAt, language, t('options.today')) }) : t('library.neverUsed')}
        </span>
      </div>
    </li>
  );
}

function useOpenQuestions(): readonly OpenQuestion[] {
  const [list, setList] = useState<readonly OpenQuestion[]>([]);
  useEffect(() => {
    void loadOpenQuestions().then(setList, () => undefined);
    const onChanged = (changes: Record<string, { newValue?: unknown }>, area: string) => {
      const change = area === 'local' ? changes[OPEN_QUESTIONS_KEY] : undefined;
      if (change) setList(readOpenQuestions(change.newValue));
    };
    browser.storage.onChanged.addListener(onChanged);
    return () => browser.storage.onChanged.removeListener(onChanged);
  }, []);
  return list;
}

function useAskedShort(): readonly AskedShort[] | null {
  const [list, setList] = useState<readonly AskedShort[] | null>(null);
  useEffect(() => {
    void loadAskedShort().then(setList, () => undefined);
    const onChanged = (changes: Record<string, { newValue?: unknown }>, area: string) => {
      const change = area === 'local' ? changes[ASKED_SHORT_KEY] : undefined;
      if (change) setList(readAskedShort(change.newValue, Date.now()));
    };
    browser.storage.onChanged.addListener(onChanged);
    return () => browser.storage.onChanged.removeListener(onChanged);
  }, []);
  return list;
}

export function LibraryPanel({ profile, onCommit, start = '' }: Props) {
  const t = useT();
  const toast = useToast();
  const list = useMemo(() => profile.answerLibrary ?? [], [profile.answerLibrary]);
  const [query, setQuery] = useState(start);
  const [tag, setTag] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [records, setRecords] = useState<readonly ApplicationRecord[]>([]);
  const companies = useMemo(() => [...new Set(records.filter((r) => !r.companyGuessed && r.company).map((r) => r.company))], [records]);
  useEffect(() => {
    void loadApplications().then(setRecords, () => undefined);
  }, []);
  const language = useLanguage();
  /** The question to answer, taken from those left open. */
  const [asked, setAsked] = useState('');
  /** What the applicant noted about it, to start the answer from. */
  const [noted, setNoted] = useState('');
  const bank = useMemo(() => questionBank(records, list), [records, list]);
  const answerTo = (question: string, note = '') => {
    setAsked(question);
    setNoted(note);
    setEditing('new');
    window.scrollTo({ top: 0 });
  };
  const open = useOpenQuestions();
  const askedShort = useAskedShort();
  const waiting = useMemo(() => stillOpen(open, list).filter((q) => !askedShort?.some((a) => alike(a.question, q.question)) && !answeredBefore(q.question, profile, null)), [open, list, askedShort, profile]);
  const tags = useMemo(() => tagsIn(list), [list]);
  const usedTag = tag !== null && tags.some((x) => x.tag === tag) ? tag : null;
  const shown = useMemo(() => searchAnswers(list, query, usedTag), [list, query, usedTag]);
  const inResumes = useMemo(() => answersInResumes(profile.resumes, list), [profile.resumes, list]);

  const save = (answerLibrary: SavedAnswer[]) => onCommit({ ...profile, answerLibrary }, { immediate: true });
  const drop = (item: SavedAnswer) => {
    void save(dropAnswer(list, item.id));
    toast.push({ text: t('library.deleted'), action: { label: t('options.undo'), onClick: () => void save(list) } });
  };

  const fileInput = useRef<HTMLInputElement>(null);
  const today = new Date().toLocaleDateString('sv-SE');
  const bringIn = async (file: File | undefined) => {
    if (!file) return;
    const read = readAnswers(await textOfFile(file));
    if (read.length === 0) return toast.push({ text: t('library.file.none'), danger: true });
    const { list: next, added, changed, left } = withFileAnswers(list, read);
    if (added + changed === 0 && left === 0) return toast.push({ text: t('library.file.same') });
    await save(next);
    toast.push({ text: t(left > 0 ? 'library.file.full' : 'library.file.done', { added, changed, left }), action: { label: t('options.undo'), onClick: () => void save(list) } });
  };

  return (
    <div className="raf-form-stack">
      <p className="raf-caption">{t('library.lead')}</p>
      <div className="raf-row">
        <Button icon="plus-lg" variant="primary" onClick={() => answerTo('')}>
          {t('library.add')}
        </Button>
        {inResumes.length > 0 ? (
          <Button onClick={() => void save(inResumes.reduce<SavedAnswer[]>((all, a) => keepAnswer(all, a), list))}>{t('library.fromResumes', { n: inResumes.length })}</Button>
        ) : null}
      </div>
      <details className="raf-form-stack">
        <summary>{t('library.file.title')}</summary>
        <p className="raf-caption">{t('library.file.lead')}</p>
        <div className="raf-row">
          <Button icon="download" disabled={list.length === 0} onClick={() => saveText(answersToMarkdown(list, language), `answers-${today}.md`, 'text/markdown;charset=utf-8')}>
            {t('library.file.md')}
          </Button>
          <Button icon="download" disabled={list.length === 0} onClick={() => saveText(answersToCsv(list, language), `answers-${today}.csv`, 'text/csv;charset=utf-8')}>
            {t('library.file.csv')}
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept=".md,.markdown,.txt,.csv,.tsv,text/plain,text/markdown,text/csv"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              void bringIn(file);
            }}
          />
          <Button icon="upload" onClick={() => fileInput.current?.click()}>
            {t('library.file.import')}
          </Button>
        </div>
      </details>
      {editing === 'new' ? (
        <AnswerForm
          key={asked}
          companies={companies}
          resumes={profile.resumes}
          start={{ ...EMPTY, question: asked, answer: noted, tags: usedTag ? [usedTag] : [] }}
          onCancel={() => setEditing(null)}
          onSave={(draft) => {
            void save(keepAnswer(list, draft));
            setEditing(null);
          }}
        />
      ) : null}
      {waiting.length > 0 ? (
        <details className="raf-form-stack" open={list.length === 0 || undefined}>
          <summary>
            {t('open.title')} ({waiting.length})
          </summary>
          <p className="raf-caption">{t('open.lead')}</p>
          <ul className="raf-answers">
            {waiting.map((q) => (
              <li key={q.question} className="raf-answer">
                <div className="raf-answer__head">
                  <h3 className="raf-answer__question">{q.question}</h3>
                  <Button
                    icon="pencil"
                    onClick={() => answerTo(q.question)}
                  >
                    {t('open.answer')}
                  </Button>
                  <Button onClick={() => void forgetOpenQuestion(q.question)}>{t('open.drop')}</Button>
                </div>
                <span className="raf-caption">
                  {[q.host ? t('open.asked', { host: q.host }) : '', q.times > 1 ? t('open.times', { n: q.times }) : '', formatWhen(q.at, language, t('options.today'))].filter(Boolean).join(' · ')}
                </span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {bank.length > 0 ? (
        <details className="raf-form-stack">
          <summary>
            {t('bank.title')} ({bank.length})
          </summary>
          <p className="raf-caption">{t('bank.lead')}</p>
          <ul className="raf-answers">
            {bank.map((q) => (
              <li key={q.question} className="raf-answer">
                <div className="raf-answer__head">
                  <h3 className="raf-answer__question">{q.question}</h3>
                  {q.answered ? (
                    <Badge>{t('bank.answered')}</Badge>
                  ) : (
                    <Button icon="pencil" onClick={() => answerTo(q.question, q.note)}>
                      {t('bank.write')}
                    </Button>
                  )}
                </div>
                {q.note ? <p className="raf-answer__text">{q.note}</p> : null}
                <span className="raf-caption">
                  {[t('bank.by', { companies: q.companies.slice(0, 4).join(language === 'zh' ? '、' : ', ') }), q.times > 1 ? t('bank.times', { n: q.times }) : '', q.last].filter(Boolean).join(' · ')}
                </span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      <CommonAnswers
        profile={profile}
        asked={askedShort}
        onChange={(commonAnswers) => void onCommit({ ...profile, commonAnswers }, { immediate: true })}
        onAskedOn={(on) => void setAskedShortOn(on)}
        onDropAsked={(questions) => void forgetAskedShort(questions)}
        classes={{ box: 'raf-form-stack', note: 'raf-caption', row: 'raf-row', button: 'raf-btn', primary: 'raf-btn raf-btn--primary', field: 'raf-field', label: 'raf-field__label', input: 'raf-input', list: 'raf-answers', item: 'raf-answer', check: 'raf-choice', tick: 'raf-checkbox' }}
      />
      <TaughtList list={profile.taught} classes={{ box: 'raf-form-stack', note: 'raf-caption', row: 'raf-row', button: 'raf-btn', list: 'raf-answers', item: 'raf-answer' }} onChange={(taught) => void onCommit({ ...profile, taught }, { immediate: true })} />
      <SiteAnswerList list={profile.siteAnswers} classes={{ box: 'raf-form-stack', note: 'raf-caption', row: 'raf-row', button: 'raf-btn' }} onChange={(siteAnswers) => void onCommit({ ...profile, siteAnswers }, { immediate: true })} />
      {list.length === 0 ? (
        editing === 'new' ? null : <EmptyState icon="chat-left-text">{t('library.empty')}</EmptyState>
      ) : (
        <>
          <Input type="search" aria-label={t('library.search')} placeholder={t('library.search')} value={query} onChange={(e) => setQuery(e.target.value)} />
          {tags.length > 0 ? (
            <div className="raf-answer-tags" role="group" aria-label={t('library.tags')}>
              <button type="button" className={cx('raf-answer-tag', usedTag === null && 'is-on')} aria-pressed={usedTag === null} onClick={() => setTag(null)}>
                {t('library.allTags', { n: list.length })}
              </button>
              {tags.map((x) => (
                <button key={x.tag} type="button" className={cx('raf-answer-tag', usedTag === x.tag && 'is-on')} aria-pressed={usedTag === x.tag} onClick={() => setTag(usedTag === x.tag ? null : x.tag)}>
                  {x.tag} {x.count}
                </button>
              ))}
            </div>
          ) : null}
          {shown.length === 0 ? <p className="raf-caption">{t('library.nothingFound')}</p> : null}
          <ul className="raf-answers">
            {shown.map((item) =>
              editing === item.id ? (
                <li key={item.id} className="raf-answer">
                  <AnswerForm
                    companies={companies}
                    resumes={profile.resumes}
                    start={{ question: item.question, answer: item.answer, tags: item.tags, company: item.company }}
                    onCancel={() => setEditing(null)}
                    onSave={(draft) => {
                      void save(editAnswer(list, item.id, draft));
                      setEditing(null);
                    }}
                  />
                </li>
              ) : (
                <AnswerCard key={item.id} item={item} onEdit={() => setEditing(item.id)} onDrop={() => drop(item)} />
              ),
            )}
          </ul>
        </>
      )}
    </div>
  );
}
