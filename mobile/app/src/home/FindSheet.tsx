// The search over everything on this phone: resumes, saved answers, applications. An answer opens here; the rest open
// where they live.
import { useMemo, useState } from 'react';
import { findEverywhere, type Hit } from '../../../../src/editor/find';
import type { MessageKey } from '../../../../src/i18n';
import type { Profile } from '../../../../src/schema';
import { useMT } from '../i18n';
import type { AppState } from '../store/appStateStore';
import { IconButton, Sheet } from '../ui';
import type { JumpTarget } from './summary';

export interface FindSheetProps {
  open: boolean;
  profile: Profile;
  appState: AppState;
  onJump: (resumeId: string, target?: JumpTarget) => void;
  onOpenApplication: (id: string) => void;
  onClose: () => void;
}

const GROUPS: readonly { kind: Hit['kind']; title: MessageKey }[] = [
  { kind: 'application', title: 'options.tab.tracker' },
  { kind: 'answer', title: 'options.tab.library' },
  { kind: 'resume', title: 'options.tab.editor' },
];

export function FindSheet(props: FindSheetProps) {
  const t = useMT();
  return (
    <Sheet open={props.open} title={t('find.label')} onClose={props.onClose}>
      {props.open ? <Body {...props} /> : null}
    </Sheet>
  );
}

function Body({ profile, appState, onJump, onOpenApplication, onClose }: FindSheetProps) {
  const t = useMT();
  const [query, setQuery] = useState('');
  const [opened, setOpened] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const answers = profile.answerLibrary;
  const { hits, more } = useMemo(() => findEverywhere(query, profile.resumes, answers ?? [], appState.applications), [query, profile.resumes, answers, appState.applications]);
  const whole = (id: string) => answers?.find((a) => a.id === id)?.answer ?? '';
  const open = (hit: Hit) => {
    if (hit.kind === 'answer') return setOpened(opened === hit.id ? null : hit.id);
    onClose();
    if (hit.kind === 'application') onOpenApplication(hit.recordId);
    else onJump(hit.resumeId, hit.target);
  };
  const copy = (id: string) =>
    navigator.clipboard.writeText(whole(id)).then(
      () => setCopied(t('library.copied')),
      () => setCopied(t('library.copyFailed')),
    );
  return (
    <div className="m-sheet-stack">
      <input
        type="search"
        className="m-input"
        autoFocus
        aria-label={t('find.label')}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setCopied(null);
        }}
      />
      <p className="m-help" role="status">
        {copied ?? (query.trim() === '' ? '' : hits.length === 0 ? t('find.none') : more ? t('find.more') : t('find.count', { n: hits.length }))}
      </p>
      {GROUPS.map(({ kind, title }) => {
        const own = hits.filter((h) => h.kind === kind);
        return own.length === 0 ? null : (
          <section key={kind} aria-label={t(title)}>
            <h3 className="m-label">{t(title)}</h3>
            <ul className="m-library">
              {own.map((h) => (
                <li key={h.id}>
                  <button type="button" className="m-find__hit" {...(h.kind === 'answer' ? { 'aria-expanded': opened === h.id } : {})} onClick={() => open(h)}>
                    <span className="m-row__name">{h.kind === 'resume' ? `${h.resumeTitle || '—'} · ${t(h.moduleKey as MessageKey)} · ${t(h.labelKey as MessageKey)}` : h.kind === 'answer' ? h.question : h.name}</span>
                    {h.text && opened !== h.id ? <span className="m-row__caption">{h.text}</span> : null}
                  </button>
                  {h.kind === 'answer' && opened === h.id ? (
                    <div className="m-find__answer">
                      <p className="m-library__text">{whole(h.id)}</p>
                      <IconButton icon="copy" label={t('library.copy')} onClick={() => void copy(h.id)} />
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
