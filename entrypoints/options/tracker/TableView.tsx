// The applications as a table: sort by any column, tick several and move or delete them together.
import { useLanguage, useT, type MessageKey } from '../../../src/i18n';
import { agendaOf, type ApplicationRecord } from '../../../src/tracker';
import { Icon } from '../../../src/ui/Icon';
import { formatWhen } from '../format';
import { AGENDA_KEY, OUTCOME_KEY, STATUS_KEY, formatDay, nameOf } from './labels';
import type { Sort, SortKey } from './sorting';

interface Props {
  records: readonly ApplicationRecord[];
  sort: Sort;
  onSort: (key: SortKey) => void;
  chosen: ReadonlySet<string>;
  onChoose: (ids: ReadonlySet<string>) => void;
  onOpen: (id: string) => void;
}

const HEADS: { key: SortKey; label: MessageKey }[] = [
  { key: 'company', label: 'options.tracker.company' },
  { key: 'position', label: 'options.tracker.position' },
  { key: 'status', label: 'options.tracker.status' },
  { key: 'deadline', label: 'options.tracker.deadline' },
  { key: 'next', label: 'tracker.table.next' },
  { key: 'updated', label: 'tracker.table.updated' },
];

export function TableView({ records, sort, onSort, chosen, onChoose, onOpen }: Props) {
  const t = useT();
  const language = useLanguage();
  const allChosen = records.length > 0 && records.every((r) => chosen.has(r.id));
  const toggle = (id: string) => {
    const next = new Set(chosen);
    if (!next.delete(id)) next.add(id);
    onChoose(next);
  };
  return (
    <div className="raf-table-wrap">
      <table className="raf-table">
        <thead>
          <tr>
            <th scope="col">
              <input
                type="checkbox"
                className="raf-checkbox"
                aria-label={t('tracker.table.chooseAll')}
                checked={allChosen}
                onChange={() => onChoose(allChosen ? new Set() : new Set(records.map((r) => r.id)))}
              />
            </th>
            {HEADS.map((h) => (
              <th key={h.key} scope="col" aria-sort={sort.key === h.key ? (sort.down ? 'descending' : 'ascending') : 'none'}>
                <button type="button" onClick={() => onSort(h.key)}>
                  {t(h.label)}
                  {sort.key === h.key ? <Icon name={sort.down ? 'arrow-down' : 'arrow-up'} size={14} /> : null}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {records.map((r) => {
            const next = agendaOf([r]).find((i) => i.kind !== 'deadline');
            return (
              <tr key={r.id} className={chosen.has(r.id) ? 'is-chosen' : undefined}>
                <td>
                  <input type="checkbox" className="raf-checkbox" aria-label={t('tracker.table.choose', { name: nameOf(r) })} checked={chosen.has(r.id)} onChange={() => toggle(r.id)} />
                </td>
                <th scope="row">
                  <button type="button" className="raf-table__name" onClick={() => onOpen(r.id)}>
                    {nameOf(r)}
                  </button>
                </th>
                <td>{r.position}</td>
                <td>{t(r.outcome && r.outcome !== 'pending' ? OUTCOME_KEY[r.outcome] : STATUS_KEY[r.status])}</td>
                <td>{r.deadline ? `${formatDay(r.deadline.date, language)}${r.deadline.time ? ` ${r.deadline.time}` : ''}` : ''}</td>
                <td>{next ? `${next.title || t(AGENDA_KEY[next.kind])} ${formatDay(next.date, language)}${next.time ? ` ${next.time}` : ''}` : ''}</td>
                <td>{formatWhen(r.updatedAt, language, t('tracker.day.today'))}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
