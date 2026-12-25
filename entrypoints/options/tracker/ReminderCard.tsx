// Whether and when the browser speaks up about a deadline, a test or an interview.
import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { REMINDERS_KEY, loadReminderSettings, saveReminderSettings, startNotifying } from '../../../src/background/reminders';
import { useT } from '../../../src/i18n';
import { readReminderSettings, type ReminderSettings } from '../../../src/tracker/reminders';
import { Checkbox, Field, Input, Notice, Switch } from '../ui/controls';

const PERMISSION = { permissions: ['notifications' as const] };

export function ReminderCard() {
  const t = useT();
  const [settings, setSettings] = useState<ReminderSettings | null>(null);
  const [refused, setRefused] = useState(false);

  useEffect(() => {
    let active = true;
    void loadReminderSettings().then(async (stored) => {
      // The permission can be taken back in the browser's own settings.
      const allowed = !stored.notify || (await browser.permissions.contains(PERMISSION).catch(() => false));
      if (active) setSettings(allowed ? stored : { ...stored, notify: false });
    });
    const onChanged = (changes: Record<string, { newValue?: unknown }>, area: string) => {
      if (area === 'local' && REMINDERS_KEY in changes) setSettings(readReminderSettings(changes[REMINDERS_KEY]!.newValue));
    };
    browser.storage.onChanged.addListener(onChanged);
    return () => {
      active = false;
      browser.storage.onChanged.removeListener(onChanged);
    };
  }, []);

  if (!settings) return null;
  const save = (change: Partial<ReminderSettings>) => {
    const next = { ...settings, ...change };
    setSettings(next);
    void saveReminderSettings(next);
  };
  const setNotify = (on: boolean) => {
    setRefused(false);
    if (!on) return save({ notify: false });
    // Asked for in the click itself: the browser takes the question only then.
    void browser.permissions.request(PERMISSION).then(
      (given) => {
        if (!given) return setRefused(true);
        setSettings({ ...settings, notify: true });
        return startNotifying(settings);
      },
      () => setRefused(true),
    );
  };

  return (
    <details className="raf-tracker-job raf-reminders">
      <summary>{t('reminder.title')}</summary>
      <div className="raf-form-stack">
        <Switch label={t('reminder.badge')} checked={settings.badge} onChange={(badge) => save({ badge })} help={t('reminder.badgeHelp')} />
        <Switch label={t('reminder.notify')} checked={settings.notify} onChange={setNotify} help={t('reminder.notifyHelp')} />
        {refused ? <Notice>{t('reminder.refused')}</Notice> : null}
        {settings.notify ? (
          <>
            <Checkbox label={t('reminder.dayBefore')} checked={settings.dayBefore} onChange={(dayBefore) => save({ dayBefore })} />
            <Checkbox label={t('reminder.dayOf')} checked={settings.dayOf} onChange={(dayOf) => save({ dayOf })} />
            <Field label={t('reminder.time')} help={t('reminder.timeHelp')}>
              {(c) => <Input {...c} type="time" value={settings.time} onChange={(e) => e.target.value && save({ time: e.target.value })} />}
            </Field>
          </>
        ) : null}
      </div>
    </details>
  );
}
