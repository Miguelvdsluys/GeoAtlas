/**
 * Daily-challenge reminder: one local notification in the afternoon, only on days the challenge is still open.
 * The next days are scheduled one by one (not as a repeating alarm) so today's reminder can be dropped once the
 * challenge is done; the schedule is refreshed whenever the app is opened or the challenge is completed.
 */
import { isNative } from './native';
import { translate } from '@/i18n';
import type { Lang } from '@/data/types';

export const REMINDER_HOUR = 14;
const BASE_ID = 4200;
const DAYS = 10;
const CHANNEL = 'daily-challenge';
const BODIES = ['reminder.body1', 'reminder.body2', 'reminder.body3'] as const;

/** The reminder times to schedule: today's (if still ahead and not done) and the following days. */
export function reminderTimes(now: Date, doneToday: boolean, days = DAYS, hour = REMINDER_HOUR): Date[] {
  const res: Date[] = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, hour, 0, 0, 0);
    if (i === 0 && (doneToday || d <= now)) continue;
    res.push(d);
  }
  return res;
}

let running: Promise<boolean> = Promise.resolve(true);
/** Re-plans the reminders; resolves to false when notifications are not allowed. */
export function syncDailyReminders(opts: { enabled: boolean; doneToday: boolean; lang: Lang; ask: boolean }): Promise<boolean> {
  running = running.then(() => sync(opts)).catch(() => true /* plugin missing in an older app build */);
  return running;
}

async function sync({ enabled, doneToday, lang, ask }: { enabled: boolean; doneToday: boolean; lang: Lang; ask: boolean }): Promise<boolean> {
  if (!isNative) return true;
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  const pending = await LocalNotifications.getPending();
  const ours = pending.notifications.filter((n) => n.id >= BASE_ID && n.id < BASE_ID + DAYS);
  if (ours.length) await LocalNotifications.cancel({ notifications: ours.map((n) => ({ id: n.id })) });
  if (!enabled) return true;
  let perm = (await LocalNotifications.checkPermissions()).display;
  if (perm !== 'granted' && ask) perm = (await LocalNotifications.requestPermissions()).display;
  if (perm !== 'granted') return false;
  await LocalNotifications.createChannel({ id: CHANNEL, name: translate(lang, 'reminder.channel'), importance: 4, visibility: 1 }).catch(() => undefined);
  const times = reminderTimes(new Date(), doneToday);
  await LocalNotifications.schedule({
    notifications: times.map((at, i) => ({
      id: BASE_ID + i,
      title: translate(lang, 'reminder.title'),
      body: translate(lang, BODIES[at.getDate() % BODIES.length]),
      schedule: { at, allowWhileIdle: true },
      // A few minutes' slack is fine; an exact alarm would make Android open its "Alarms & reminders" settings page.
      isExactNotification: false,
      channelId: CHANNEL,
      smallIcon: 'ic_stat_geoatlas',
      iconColor: '#1f9d74',
      autoCancel: true,
      extra: { route: '/daily' },
    })),
  });
  return true;
}

/** Opens the daily challenge when a reminder is tapped. */
let tapListening = false;
export async function onReminderTap(go: (route: string) => void) {
  if (!isNative || tapListening) return;
  tapListening = true;
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    await LocalNotifications.addListener('localNotificationActionPerformed', (e) => {
      const route = (e.notification.extra as { route?: string } | undefined)?.route;
      if (route) go(route);
    });
  } catch { /* plugin missing */ }
}
