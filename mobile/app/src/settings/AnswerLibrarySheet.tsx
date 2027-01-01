// 答案库: answers written once and used again, the same list as the extension's (profile.answerLibrary). Search, sort by
// tag, add, change, copy, delete. The fill report offers them where a page asks something similar, and the resume
// keyboard has them under 关于我.
import type { AskedShort } from '../../../../src/library/askedShort';
import type { CommonAnswer } from '../../../../src/library/commonAnswers';
import { answeredBefore } from '../../../../src/library/elsewhere';
import { alike } from '../../../../src/library/sameQuestion';
import type { SiteAnswer } from '../../../../src/library/siteAnswers';
import type { TaughtRule } from '../../../../src/library/taught';
import { CommonAnswers } from '../../../../src/ui/CommonAnswers';
import { TaughtList } from '../../../../src/ui/TaughtList';
import { SiteAnswerList } from '../../../../src/ui/SiteAnswerList';
import { useId, useMemo, useRef, useState } from 'react';
import { useLanguage } from '../../../../src/i18n';
import { questionBank } from '../../../../src/interview/bank';
import type { ApplicationRecord } from '../../../../src/tracker/schema';
import { textOfFile } from '../../../../src/import/text';
import { ANSWER_MAX, QUESTION_MAX, answersInResumes, answersToCsv, answersToMarkdown, readAnswers, withFileAnswers, dropAnswer, editAnswer, keepAnswer, searchAnswers, stillOpen, tagsIn, type OpenQuestion, type SavedAnswer } from '../../../../src/library';
import type { Profile } from '../../../../src/schema';
import { StoryBuilder } from '../../../../src/ui/StoryBuilder';
import { Shorten } from '../../../../src/ui/Shorten';
import { WritingHints } from '../../../../src/ui/WritingHints';
import { Icon } from '../Icon';
import { useMT } from '../i18n';
import { IconButton, Sheet } from '../ui';
import type { SaveDocument } from './ExportSheet';

export interface AnswerLibrarySheetProps {
  open: boolean;
  profile: Profile;
  onChange: (list: SavedAnswer[]) => void;
  onSiteAnswers?: ((list: SiteAnswer[]) => void) | undefined;
  onCommonAnswers?: ((list: CommonAnswer[]) => void) | undefined;
  onTaught?: ((list: TaughtRule[]) => void) | undefined;
  /** Short questions that fills left open; null when they are not noted. */
  askedShort?: readonly AskedShort[] | null;
  onAskedShortOn?: (on: boolean) => void;
  onDropAskedShort?: (questions: readonly string[]) => void;
  /** Written questions that fills left open. */
  asked?: readonly OpenQuestion[];
  onDropOpen?: (question: string) => void;
  /** Companies applied to: another one's name left in an answer is pointed out. */
  companies?: readonly string[];
  /** The applications, for the questions their interviewers asked. */
  records?: readonly ApplicationRecord[];
  saveDocument?: SaveDocument;
  onClose: () => void;
}

interface Draft {
  id: string | null;
  question: string;
  answer: string;
  tags: string;
  company: string;
}

const PREVIEW = 120;
const NO_QUESTIONS: readonly OpenQuestion[] = [];
const NO_NAMES: readonly string[] = [];
const NO_RECORDS: readonly ApplicationRecord[] = [];
const splitTags = (text: string): string[] => text.split(/[,，、;；\n]/).map((s) => s.trim()).filter(Boolean);

export function AnswerLibrarySheet(props: AnswerLibrarySheetProps) {
  const t = useMT();
  return (
    <Sheet open={props.open} title={t('options.tab.library')} onClose={props.onClose}>
      {props.open ? <Body {...props} /> : null}
    </Sheet>
  );
}

function Body({ profile, onChange, onSiteAnswers, onCommonAnswers, onTaught, askedShort = null, onAskedShortOn, onDropAskedShort, asked = NO_QUESTIONS, onDropOpen, companies = NO_NAMES, records = NO_RECORDS, saveDocument }: AnswerLibrarySheetProps) {
  const t = useMT();
  const language = useLanguage();
  const fileInput = useRef<HTMLInputElement>(null);
  const list = useMemo(() => profile.answerLibrary ?? [], [profile.answerLibrary]);
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState<string | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [before, setBefore] = useState<{ list: readonly SavedAnswer[]; said?: string } | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const waiting = useMemo(() => stillOpen(asked, list).filter((q) => !askedShort?.some((a) => alike(a.question, q.question)) && !answeredBefore(q.question, profile, null)), [asked, list, askedShort, profile]);
  const bank = useMemo(() => questionBank(records, list), [records, list]);
  const tags = useMemo(() => tagsIn(list), [list]);
  const usedTag = tag !== null && tags.some((x) => x.tag === tag) ? tag : null;
  const shown = useMemo(() => searchAnswers(list, query, usedTag), [list, query, usedTag]);
  const inResumes = useMemo(() => answersInResumes(profile.resumes, list), [profile.resumes, list]);

  if (draft) {
    return (
      <AnswerForm
        draft={draft}
        companies={companies}
        resumes={profile.resumes}
        onCancel={() => setDraft(null)}
        onSave={(d) => {
          const input = { question: d.question, answer: d.answer, tags: splitTags(d.tags), company: d.company };
          onChange(d.id ? editAnswer(list, d.id, input) : keepAnswer(list, input));
          setDraft(null);
          setBefore(null);
        }}
      />
    );
  }

  const saveFile = async (kind: 'md' | 'csv') => {
    if (!saveDocument) return;
    const text = kind === 'md' ? answersToMarkdown(list, language) : answersToCsv(list, language);
    const name = `answers-${new Date().toLocaleDateString('sv-SE')}.${kind}`;
    try {
      if ((await saveDocument({ name, mimeType: kind === 'md' ? 'text/markdown' : 'text/csv', bytes: new TextEncoder().encode(text) })) === 'saved') setSaid(t('m.export.done'));
    } catch {
      setSaid(t('m.list.saveFailed'));
    }
  };
  const bringIn = async (file: File | undefined) => {
    if (!file) return;
    const read = readAnswers(await textOfFile(file));
    setBefore(null);
    if (read.length === 0) return setSaid(t('library.file.none'));
    const { list: next, added, changed, left } = withFileAnswers(list, read);
    if (added + changed === 0 && left === 0) return setSaid(t('library.file.same'));
    onChange(next);
    setBefore({ list, said: t(left > 0 ? 'library.file.full' : 'library.file.done', { added, changed, left }) });
  };

  const copy = (text: string) =>
    navigator.clipboard.writeText(text).then(
      () => setSaid(t('library.copied')),
      () => setSaid(t('library.copyFailed')),
    );

  return (
    <div className="m-sheet-stack">
      <p className="m-help">{t('m.library.lead')}</p>
      <button type="button" className="m-button m-button--primary m-button--wide" onClick={() => setDraft({ id: null, question: '', answer: '', tags: usedTag ?? '', company: '' })}>
        <Icon name="plus-lg" />
        <span>{t('library.add')}</span>
      </button>
      {inResumes.length > 0 ? (
        <button type="button" className="m-button m-button--wide" onClick={() => onChange(inResumes.reduce<SavedAnswer[]>((all, a) => keepAnswer(all, a), [...list]))}>
          {t('library.fromResumes', { n: inResumes.length })}
        </button>
      ) : null}
      <details>
        <summary className="m-label">{t('library.file.title')}</summary>
        <div className="m-sheet-stack">
          <p className="m-help">{t('library.file.lead')}</p>
          <button type="button" className="m-button m-button--wide" disabled={!saveDocument || list.length === 0} onClick={() => void saveFile('md')}>
            <Icon name="download" />
            <span>{t('library.file.md')}</span>
          </button>
          <button type="button" className="m-button m-button--wide" disabled={!saveDocument || list.length === 0} onClick={() => void saveFile('csv')}>
            <Icon name="download" />
            <span>{t('library.file.csv')}</span>
          </button>
          <input
            ref={fileInput}
            type="file"
            accept=".md,.markdown,.txt,.csv,.tsv,text/plain,text/markdown,text/csv,text/comma-separated-values"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              void bringIn(file);
            }}
          />
          <button type="button" className="m-button m-button--wide" onClick={() => fileInput.current?.click()}>
            <Icon name="upload" />
            <span>{t('library.file.import')}</span>
          </button>
        </div>
      </details>
      <div role="status">
        {before ? (
          <p className="m-help">
            {before.said ?? t('library.deleted')}{' '}
            <button
              type="button"
              className="m-button m-button--small"
              onClick={() => {
                onChange([...before.list]);
                setBefore(null);
              }}
            >
              {t('options.undo')}
            </button>
          </p>
        ) : said ? (
          <p className="m-help">{said}</p>
        ) : null}
      </div>
      {waiting.length > 0 ? (
        <details open={list.length === 0 || undefined}>
          <summary className="m-label">
            {t('open.title')} ({waiting.length})
          </summary>
          <p className="m-help">{t('open.lead')}</p>
          <ul className="m-library">
            {waiting.map((q) => (
              <li key={q.question} className="m-library__item">
                <p className="m-row__name">{q.question}</p>
                <p className="m-row__caption">{[q.host ? t('open.asked', { host: q.host }) : '', q.times > 1 ? t('open.times', { n: q.times }) : ''].filter(Boolean).join(' · ')}</p>
                <div className="m-library__actions">
                  <button type="button" className="m-button m-button--small m-button--primary" onClick={() => setDraft({ id: null, question: q.question, answer: '', tags: '', company: '' })}>
                    {t('open.answer')}
                  </button>
                  {onDropOpen ? (
                    <button type="button" className="m-button m-button--small" onClick={() => onDropOpen(q.question)}>
                      {t('open.drop')}
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {bank.length > 0 ? (
        <details>
          <summary className="m-label">
            {t('bank.title')} ({bank.length})
          </summary>
          <p className="m-help">{t('bank.lead')}</p>
          <ul className="m-library">
            {bank.map((q) => (
              <li key={q.question} className="m-library__item">
                <p className="m-row__name">{q.question}</p>
                <p className="m-row__caption">
                  {[t('bank.by', { companies: q.companies.slice(0, 3).join(language === 'zh' ? '、' : ', ') }), q.times > 1 ? t('bank.times', { n: q.times }) : '', q.answered ? t('bank.answered') : ''].filter(Boolean).join(' · ')}
                </p>
                {q.note ? <p className="m-library__text">{q.note}</p> : null}
                {q.answered ? null : (
                  <div className="m-library__actions">
                    <button type="button" className="m-button m-button--small" onClick={() => setDraft({ id: null, question: q.question, answer: q.note, tags: '', company: '' })}>
                      {t('bank.write')}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {onCommonAnswers && onAskedShortOn && onDropAskedShort ? (
        <CommonAnswers
          profile={profile}
          asked={askedShort}
          onChange={onCommonAnswers}
          onAskedOn={onAskedShortOn}
          onDropAsked={onDropAskedShort}
          classes={{ box: 'm-sheet-stack', title: 'm-label', note: 'm-help', row: 'm-row-actions', button: 'm-button m-button--small', primary: 'm-button m-button--small m-button--primary', field: 'm-field', label: 'm-label', input: 'm-input', list: 'm-library', item: 'm-library__item', check: 'm-check' }}
        />
      ) : null}
      {onTaught ? <TaughtList list={profile.taught} classes={{ box: 'm-sheet-stack', title: 'm-label', note: 'm-help', row: 'm-row-actions', button: 'm-button m-button--small', list: 'm-library', item: 'm-library__item' }} onChange={onTaught} /> : null}
      {onSiteAnswers ? <SiteAnswerList list={profile.siteAnswers} classes={{ box: 'm-sheet-stack', title: 'm-label', note: 'm-help', row: 'm-row-actions', button: 'm-button m-button--small' }} onChange={onSiteAnswers} /> : null}
      {list.length === 0 ? (
        <p className="m-help">{t('m.library.empty')}</p>
      ) : (
        <>
          <input type="search" className="m-input" aria-label={t('library.search')} placeholder={t('library.search')} value={query} onChange={(e) => setQuery(e.target.value)} />
          {tags.length > 0 ? (
            <div className="rt-chips" role="group" aria-label={t('library.tags')}>
              <button type="button" className="rt-chip" aria-pressed={usedTag === null} onClick={() => setTag(null)}>
                {t('library.allTags', { n: list.length })}
              </button>
              {tags.map((x) => (
                <button key={x.tag} type="button" className="rt-chip" aria-pressed={usedTag === x.tag} onClick={() => setTag(usedTag === x.tag ? null : x.tag)}>
                  {x.tag} {x.count}
                </button>
              ))}
            </div>
          ) : null}
          {shown.length === 0 ? <p className="m-help">{t('library.nothingFound')}</p> : null}
          <ul className="m-library">
            {shown.map((a) => {
              const long = a.answer.length > PREVIEW;
              const whole = opened === a.id || !long;
              return (
                <li key={a.id} className="m-library__item">
                  <p className="m-row__name">{a.question}</p>
                  {a.company || a.tags.length > 0 ? (
                    <p className="m-row__caption">{[a.company ? t('library.for', { company: a.company }) : '', ...a.tags].filter(Boolean).join(' · ')}</p>
                  ) : null}
                  <p className="m-library__text">{whole ? a.answer : `${a.answer.slice(0, PREVIEW).trimEnd()}…`}</p>
                  <div className="m-library__actions">
                    {long ? (
                      <button type="button" className="m-button m-button--small" aria-expanded={whole} onClick={() => setOpened(whole ? null : a.id)}>
                        {t(whole ? 'library.less' : 'library.more')}
                      </button>
                    ) : null}
                    <IconButton icon="copy" label={t('library.copy')} onClick={() => void copy(a.answer)} />
                    <IconButton icon="pencil" label={t('library.edit')} onClick={() => setDraft({ id: a.id, question: a.question, answer: a.answer, tags: a.tags.join('，'), company: a.company })} />
                    <IconButton
                      icon="trash"
                      danger
                      label={t('library.delete')}
                      onClick={() => {
                        setBefore({ list });
                        setSaid(null);
                        onChange(dropAnswer(list, a.id));
                      }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}

function AnswerForm({ draft: start, companies, resumes, onSave, onCancel }: { draft: Draft; companies: readonly string[]; resumes: Profile['resumes']; onSave: (d: Draft) => void; onCancel: () => void }) {
  const t = useMT();
  const id = useId();
  const [draft, setDraft] = useState(start);
  const ready = draft.question.trim() !== '' && draft.answer.trim() !== '';
  const set = (change: Partial<Draft>) => setDraft((d) => ({ ...d, ...change }));
  return (
    <form
      className="m-sheet-stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) onSave(draft);
      }}
    >
      <div className="m-field">
        <label className="m-label" htmlFor={`${id}-q`}>
          {t('library.question')}
        </label>
        <input id={`${id}-q`} className="m-input" maxLength={QUESTION_MAX} value={draft.question} onChange={(e) => set({ question: e.target.value })} />
      </div>
      <div className="m-field">
        <label className="m-label" htmlFor={`${id}-a`}>
          {t('library.answer')}
        </label>
        <textarea id={`${id}-a`} className="m-input m-textarea" rows={8} maxLength={ANSWER_MAX} value={draft.answer} onChange={(e) => set({ answer: e.target.value })} />
        <p className="m-help">{t('library.length', { n: [...draft.answer].length })}</p>
        <StoryBuilder question={draft.question} text={draft.answer} resumes={resumes} classes={{ box: 'm-library__item', label: 'm-label', input: 'm-input', button: 'm-button m-button--small', note: 'm-help', row: 'm-library__actions' }} onText={(answer) => set({ answer: answer.slice(0, ANSWER_MAX) })} />
        <Shorten text={draft.answer} question={draft.question} classes={{ box: 'm-library__item', label: 'm-label', input: 'm-input', button: 'm-button m-button--small', note: 'm-help', row: 'm-library__actions', choice: 'm-check' }} onText={(answer) => set({ answer })} />
        <WritingHints className="m-help" text={draft.answer} question={draft.question} company={draft.company} companies={companies} resumes={resumes} />
      </div>
      <div className="m-field">
        <label className="m-label" htmlFor={`${id}-t`}>
          {t('library.tags')}
        </label>
        <input id={`${id}-t`} className="m-input" value={draft.tags} onChange={(e) => set({ tags: e.target.value })} />
        <p className="m-help">{t('m.library.tagsHelp')}</p>
      </div>
      <div className="m-field">
        <label className="m-label" htmlFor={`${id}-c`}>
          {t('library.company')}
        </label>
        <input id={`${id}-c`} className="m-input" maxLength={80} value={draft.company} onChange={(e) => set({ company: e.target.value })} />
        <p className="m-help">{t('library.companyHelp')}</p>
      </div>
      <button type="submit" className="m-button m-button--primary m-button--wide" disabled={!ready}>
        {t('library.save')}
      </button>
      <button type="button" className="m-button m-button--wide" onClick={onCancel}>
        {t('common.cancel')}
      </button>
    </form>
  );
}
