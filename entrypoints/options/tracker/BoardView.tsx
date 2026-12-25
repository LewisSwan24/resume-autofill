// The applications as a board, a column per status. A card is dragged across, or moved with its own menu.
import { useState } from 'react';
import { useT } from '../../../src/i18n';
import { APPLICATION_STATUSES, agendaOf, type ApplicationRecord, type ApplicationStatus } from '../../../src/tracker';
import { SelectInput } from '../ui/controls';
import { AGENDA_KEY, OUTCOME_KEY, STATUS_KEY, dayWord, nameOf } from './labels';

interface Props {
  records: readonly ApplicationRecord[];
  onMove: (id: string, status: ApplicationStatus) => void;
  onOpen: (id: string) => void;
}

export function BoardView({ records, onMove, onOpen }: Props) {
  const t = useT();
  const [dragged, setDragged] = useState<string | null>(null);
  const [over, setOver] = useState<ApplicationStatus | null>(null);
  return (
    <div className="raf-board">
      {APPLICATION_STATUSES.map((status) => {
        const cards = records.filter((r) => r.status === status);
        return (
          <section
            key={status}
            className={`raf-board__column${over === status ? ' is-over' : ''}`}
            aria-label={t(STATUS_KEY[status])}
            onDragOver={(e) => {
              if (dragged === null) return;
              e.preventDefault();
              setOver(status);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver((o) => (o === status ? null : o));
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (dragged !== null && !cards.some((c) => c.id === dragged)) onMove(dragged, status);
              setDragged(null);
              setOver(null);
            }}
          >
            <h4 className="raf-board__title">
              {t(STATUS_KEY[status])} <span className="raf-caption">{cards.length}</span>
            </h4>
            {cards.map((r) => {
              const next = agendaOf([r])[0];
              return (
                <article
                  key={r.id}
                  className={`raf-board__card${dragged === r.id ? ' is-dragged' : ''}`}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', nameOf(r));
                    setDragged(r.id);
                  }}
                  onDragEnd={() => {
                    setDragged(null);
                    setOver(null);
                  }}
                >
                  <button type="button" className="raf-board__open" onClick={() => onOpen(r.id)}>
                    <strong>{nameOf(r)}</strong>
                    {r.position ? <span>{r.position}</span> : null}
                    {next ? (
                      <span className="raf-caption">
                        {next.title || t(AGENDA_KEY[next.kind])} · {dayWord(t, next.days)}
                      </span>
                    ) : r.outcome && r.outcome !== 'pending' ? (
                      <span className="raf-caption">{t(OUTCOME_KEY[r.outcome])}</span>
                    ) : null}
                  </button>
                  <SelectInput aria-label={t('tracker.board.move', { name: nameOf(r) })} value={r.status} onChange={(e) => onMove(r.id, e.target.value as ApplicationStatus)}>
                    {APPLICATION_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {t(STATUS_KEY[st])}
                      </option>
                    ))}
                  </SelectInput>
                </article>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
