// My contact details as a code for someone else's phone: at a career fair, or after an interview. Drawn on this device.
import { useMemo, useState } from 'react';
import { useT } from '../i18n';
import { CARD_LATER, cardParts, vCardOf, type CardPart } from '../letters/contactCard';
import type { Resume } from '../schema';
import { PageQr } from './PageQr';

interface Props {
  /** With what it inherits. */
  resume: Resume;
  classes: { box: string; summary?: string; note: string };
}

export function ContactCard({ resume, classes: c }: Props) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const parts = useMemo(() => cardParts(resume), [resume]);
  const [changed, setChanged] = useState<Partial<Record<CardPart, boolean>>>({});
  const on = (part: CardPart): boolean => changed[part] ?? !CARD_LATER.has(part);
  const card = open ? vCardOf(resume, new Set(parts.filter((p) => on(p.part)).map((p) => p.part))) : null;
  if (parts.length === 0) return null;
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className={c.summary}>{t('card.title')}</summary>
      {open ? (
        <div className={c.box}>
          {card ? <PageQr url={card} label={t('card.label')} how={t('card.how')} /> : <p className={c.note}>{t('card.noName')}</p>}
          {parts.map(({ part, value }) => (
            <label key={part}>
              <input type="checkbox" checked={on(part)} onChange={(e) => setChanged((prev) => ({ ...prev, [part]: e.target.checked }))} /> {t(`card.part.${part}`)} <span className={c.note}>{value}</span>
            </label>
          ))}
          <p className={c.note}>{t('card.help')}</p>
        </div>
      ) : null}
    </details>
  );
}
