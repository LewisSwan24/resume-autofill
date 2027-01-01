// "Phone numbers and addresses kept from before": copies made when these were still kept unasked. It says so and takes them
// out in one go, or leaves them be. Nothing is removed on its own. Shared by the options page and the phone.
import { useT } from '../i18n';
import { withReach, withoutReach, type WithSent } from '../tracker/sent';
import type { ApplicationRecord, SentCopy } from '../tracker/schema';

interface Props {
  records: readonly ApplicationRecord[];
  /** Null where nothing of a copy is left. False when it could not be saved. */
  change: (change: (record: WithSent) => SentCopy | null, records: readonly WithSent[]) => Promise<boolean>;
  classes: { box: string; title: string; note: string; row: string; button: string };
  onSay: (text: string, undo?: () => void) => void;
}

export function KeptPhones({ records, change, classes: c, onSay }: Props) {
  const t = useT();
  const found = withReach(records);
  if (found.length === 0) return null;
  const names = [...new Set(found.map((r) => r.company || r.host))];
  const run = async (how: (record: WithSent) => SentCopy | null, said: 'keptPhones.cleared' | 'keptPhones.stay') => {
    // As they are now, for the way back.
    const before = new Map(found.map((r) => [r.id, r.sent]));
    if (!(await change(how, found).catch(() => false))) return onSay(t('keptPhones.failed'));
    onSay(t(said, { n: found.length }), () => void change((r) => before.get(r.id) ?? r.sent, found).catch(() => undefined));
  };
  return (
    <section className={c.box} aria-label={t('keptPhones.title')}>
      <h3 className={c.title}>{t('keptPhones.title')}</h3>
      <p className={c.note} style={{ overflowWrap: 'anywhere' }}>
        {t('keptPhones.lead', { n: found.length, names: names.slice(0, 5).join(t('pack.join')) + (names.length > 5 ? '…' : '') })}
      </p>
      <div className={c.row}>
        <button type="button" className={c.button} onClick={() => void run((r) => withoutReach(r.sent), 'keptPhones.cleared')}>
          {t('keptPhones.clear')}
        </button>
        <button type="button" className={c.button} onClick={() => void run((r) => ({ ...r.sent, phones: true }), 'keptPhones.stay')}>
          {t('keptPhones.leave')}
        </button>
      </div>
    </section>
  );
}
