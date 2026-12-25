// The toolbar number and the notifications for what is coming up in the application list. One alarm at a time: the next
// reminder or the next midnight, whichever is first. Everything is worked out again from the list each time, so nothing
// here can go stale when a date moves or the browser was closed.
import { browser } from 'wxt/browser';
import { translate, resolveLanguage, type Language } from '../i18n';
import { TRACKER_STORAGE_KEY, loadApplications } from '../tracker/store';
import { shiftDate, wallClock } from '../tracker/events';
import { LATE_HOURS, dueReminders, nearCount, planReminders, readReminderSettings, wallToMs, type Reminder, type ReminderSettings } from '../tracker/reminders';
import { loadProfile } from '../storage';
import { openApplicationRecord } from '../ui/pages';

export const REMINDERS_KEY = 'trackerReminders';
/** The reminders given lately: id to the time they were given. */
const TOLD_KEY = 'trackerRemindersTold';
const ALARM = 'raf-reminders';
const PREFIX = 'raf-app:';
const KEEP_TOLD_MS = 7 * 86_400_000;

export async function loadReminderSettings(): Promise<ReminderSettings> {
  return readReminderSettings((await browser.storage.local.get(REMINDERS_KEY))[REMINDERS_KEY]);
}
export const saveReminderSettings = (settings: ReminderSettings): Promise<void> => browser.storage.local.set({ [REMINDERS_KEY]: settings });

async function language(): Promise<Language> {
  // A locked vault keeps the setting to itself; the browser's language does then.
  const chosen = await loadProfile().then((p) => p.settings.uiLanguage, () => 'auto' as const);
  return resolveLanguage(chosen, browser.i18n?.getUILanguage?.() ?? navigator.language);
}

function wordsOf({ item, dayBefore }: Reminder, lang: Language): { title: string; message: string } {
  const what = item.title || translate(lang, `tracker.kind.${item.kind}`);
  const name = [item.name, item.position].filter(Boolean).join(' · ');
  return {
    title: translate(lang, dayBefore ? 'reminder.tomorrow' : 'reminder.today', { what: item.time ? `${item.time} ${what}` : what }),
    message: [name, /^https?:/i.test(item.place) ? '' : item.place].filter(Boolean).join('\n'),
  };
}

async function tell(reminders: readonly Reminder[]): Promise<Reminder[]> {
  if (reminders.length === 0 || !browser.notifications?.create) return [];
  const lang = await language();
  const given: Reminder[] = [];
  for (const r of reminders) {
    const { title, message } = wordsOf(r, lang);
    try {
      await browser.notifications.create(`${PREFIX}${r.item.recordId}:${r.id}`, { type: 'basic', iconUrl: browser.runtime.getURL('/icon/128.png'), title, message, ...(r.dayBefore ? {} : { requireInteraction: true }) });
      given.push(r);
    } catch {
      /* the permission was taken back: it stays untold */
    }
  }
  return given;
}

let running: Promise<void> = Promise.resolve();
/** Work out the badge, give what is due and set the next alarm. Calls run one after another. */
export function refreshReminders(): Promise<void> {
  running = running.then(refresh, refresh);
  return running;
}

async function refresh(): Promise<void> {
  const now = Date.now();
  const wall = wallClock(now);
  const [records, settings, stored] = await Promise.all([loadApplications(), loadReminderSettings(), browser.storage.local.get(TOLD_KEY)]);

  const near = settings.badge ? nearCount(records, wall) : 0;
  await browser.action?.setBadgeText?.({ text: near > 0 ? String(near) : '' });
  if (near > 0) {
    await browser.action?.setBadgeBackgroundColor?.({ color: '#0066cc' });
    await browser.action?.setBadgeTextColor?.({ color: '#ffffff' });
  }

  const raw: unknown = stored[TOLD_KEY];
  const told = Object.fromEntries(
    Object.entries(typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}).filter((e): e is [string, number] => typeof e[1] === 'number' && now - e[1] < KEEP_TOLD_MS),
  );
  const plan = settings.notify ? planReminders(records, settings, wall) : [];
  const given = await tell(dueReminders(plan, new Set(Object.keys(told)), now));
  if (given.length > 0) {
    // Both of one date's reminders count as given: the earlier one says nothing new any more.
    const done = new Set(given.map((g) => g.item.key));
    for (const r of plan) if (done.has(r.item.key) && wallToMs(r.at) <= now) told[r.id] = now;
    await browser.storage.local.set({ [TOLD_KEY]: told });
  }

  const midnight = wallToMs(`${shiftDate(wall.slice(0, 10), 1)}T00:00`) + 60_000;
  const next = plan.map((r) => wallToMs(r.at)).find((at) => at > now);
  if (records.length === 0 || (!settings.badge && !settings.notify)) await browser.alarms?.clear?.(ALARM);
  else await browser.alarms?.create?.(ALARM, { when: Math.min(midnight, next ?? midnight) });
}

/** What was due before notifications were turned on is not news: only what comes due from now on. */
export async function startNotifying(settings: ReminderSettings): Promise<void> {
  const now = Date.now();
  const past = planReminders(await loadApplications(), settings).filter((r) => wallToMs(r.at) <= now && now - wallToMs(r.at) <= LATE_HOURS * 3_600_000);
  const stored: unknown = (await browser.storage.local.get(TOLD_KEY))[TOLD_KEY];
  await browser.storage.local.set({ [TOLD_KEY]: { ...(typeof stored === 'object' ? stored : {}), ...Object.fromEntries(past.map((r) => [r.id, now])) } });
  await saveReminderSettings({ ...settings, notify: true });
}

export function registerReminders(): void {
  const again = () => void refreshReminders().catch(() => undefined);
  browser.runtime.onStartup?.addListener(again);
  browser.runtime.onInstalled.addListener(again);
  browser.alarms?.onAlarm.addListener((alarm) => {
    if (alarm.name === ALARM) again();
  });
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && (TRACKER_STORAGE_KEY in changes || REMINDERS_KEY in changes)) again();
  });
  listenForClicks();
  // The notification events exist only once the permission is given, which can be long after this worker started.
  browser.permissions?.onAdded?.addListener(() => {
    listenForClicks();
    again();
  });
}

let listening = false;
function listenForClicks(): void {
  if (listening || !browser.notifications?.onClicked) return;
  listening = true;
  browser.notifications.onClicked.addListener((id) => {
    if (!id.startsWith(PREFIX)) return;
    openApplicationRecord(id.slice(PREFIX.length).split(':')[0]!);
    void browser.notifications.clear(id);
  });
}

