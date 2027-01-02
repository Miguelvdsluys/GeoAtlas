/**
 * Daily-challenge reminder: one local notification in the afternoon, only on days the challenge is still open.
 * The next days are scheduled one by one (not as a repeating alarm) so today's reminder can be dropped once the
 * challenge is done; the schedule is refreshed whenever the app is opened or the challenge is completed.
 */
import { isNative } from './native';
import { translate } from '@/i18n';
import { dayKey, daysBetween } from '@/lib/random';
import type { Lang } from '@/data/types';

export const REMINDER_HOUR = 14;
const BASE_ID = 4200;
const DAYS = 10;
const CHANNEL = 'daily-challenge';
/** A trip you are getting ready for. */
export interface ReminderTrip { id: string; day: string; name: string }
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

/**
 * The trip a reminder is about, if any: every other day, and each of the last three days before you leave. The other
 * days are about the daily challenge as always, so there is still at most one reminder a day.
 */
export function tripForReminder(trips: readonly ReminderTrip[], at: Date): { trip: ReminderTrip; days: number } | null {
  const today = dayKey(at);
  const trip = trips.filter((x) => x.day > today).sort((a, b) => a.day.localeCompare(b.day))[0];
  if (!trip) return null;
  const days = daysBetween(today, trip.day);
  return days <= 3 || days % 2 === 0 ? { trip, days } : null;
}

let running: Promise<boolean> = Promise.resolve(true);
/** Re-plans the reminders; resolves to false when notifications are not allowed. */
export function syncDailyReminders(opts: { enabled: boolean; doneToday: boolean; lang: Lang; ask: boolean; trips?: readonly ReminderTrip[] }): Promise<boolean> {
  running = running.then(() => sync(opts)).catch(() => true /* plugin missing in an older app build */);
  return running;
}

async function sync({ enabled, doneToday, lang, ask, trips = [] }: { enabled: boolean; doneToday: boolean; lang: Lang; ask: boolean; trips?: readonly ReminderTrip[] }): Promise<boolean> {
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
    notifications: times.map((at, i) => {
      const going = tripForReminder(trips, at);
      return {
      id: BASE_ID + i,
      title: going ? translate(lang, going.days === 1 ? 'reminder.tripOne' : 'reminder.trip', { n: going.days, country: going.trip.name }) : translate(lang, 'reminder.title'),
      body: translate(lang, going ? 'reminder.tripBody' : BODIES[at.getDate() % BODIES.length]),
      schedule: { at, allowWhileIdle: true },
      // A few minutes' slack is fine; an exact alarm would make Android open its "Alarms & reminders" settings page.
      isExactNotification: false,
      channelId: CHANNEL,
      smallIcon: 'ic_stat_geoatlas',
      iconColor: '#1f9d74',
      autoCancel: true,
      extra: { route: going ? `/travels/prep?c=${going.trip.id}` : '/daily' },
    }; }),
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
