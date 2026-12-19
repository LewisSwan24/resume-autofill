// A suggested answer, with what it says that the resume does not marked in place. The applicant decides: use it as it
// is, or without the sentences that hold those claims. Nothing here reaches the page.
import type { ReactNode } from 'react';
import { withoutUnsupported, type AiDraftOutcome } from '../../src/ai';
import { useT } from '../../src/i18n';

export interface GroundedDraftProps {
  outcome: AiDraftOutcome;
  onUse: (text: string) => void;
}

export function GroundedDraft({ outcome, onUse }: GroundedDraftProps) {
  const t = useT();
  const grounding = outcome.grounding;
  if (!grounding) return <p className="raf-ai-text">{outcome.text}</p>;

  const claims = grounding.sentences.flatMap((s) => s.claims).sort((a, b) => a.start - b.start);
  const parts: ReactNode[] = [];
  let at = 0;
  for (const c of claims) {
    if (c.start < at) continue;
    parts.push(outcome.text.slice(at, c.start));
    parts.push(
      <mark key={c.start} className="raf-claim" title={t('panel.ai.claimTitle')}>
        {outcome.text.slice(c.start, c.end)}
      </mark>,
    );
    at = c.end;
  }
  parts.push(outcome.text.slice(at));

  // A match from the resume is the resume's own words; only a model's draft needs the all-clear said out loud.
  const fromModel = outcome.source !== 'bm25';
  const kept = grounding.ok ? '' : withoutUnsupported(grounding);
  return (
    <>
      <p className="raf-ai-text">{parts}</p>
      {!grounding.ok ? (
        <p className="raf-help raf-ai-unsupported" role="status">
          {t('panel.ai.unsupported', { claims: grounding.unsupported.map((c) => c.text).join(', ') })}
        </p>
      ) : fromModel ? (
        <p className="raf-help">{t('panel.ai.grounded')}</p>
      ) : null}
      {fromModel && grounding.sources.length > 0 ? <p className="raf-help">{t('panel.ai.sources', { sources: grounding.sources.join(', ') })}</p> : null}
      {kept.trim() ? (
        <button type="button" className="raf-btn raf-btn-small" onClick={() => onUse(kept)}>
          {t('panel.ai.dropUnsupported')}
        </button>
      ) : null}
    </>
  );
}
