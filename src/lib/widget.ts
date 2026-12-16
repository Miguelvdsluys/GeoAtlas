/**
 * Data for the Android home screen widget "Land van de dag" (android/.../DailyWidget.java). The app sends the
 * country of the day for the coming week, so the widget stays right when the app is not opened for a few days.
 * Does nothing on the web and in app builds without the widget.
 */
import { Capacitor, registerPlugin } from '@capacitor/core';
import type { AtlasData, Lang } from '@/data/types';
import type { ProgressData } from '@/state/progress';
import { countryOfDay } from './stats';
import { addDays } from './random';
import { translate } from '@/i18n';

const GeoWidget = registerPlugin<{ update(o: { data: string }): Promise<void> }>('GeoWidget');
export const DAYS_AHEAD = 7;

/** Flag emoji from a two-letter country code. */
export const flagEmoji = (cca2: string) => (/^[A-Z]{2}$/i.test(cca2) ? String.fromCodePoint(...[...cca2.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0))) : '🌍');

export function widgetData(atlas: AtlasData, p: Pick<ProgressData, 'streak' | 'daily'>, lang: Lang, today: string) {
  const days = Array.from({ length: DAYS_AHEAD }, (_, i) => {
    const day = addDays(today, i);
    const c = countryOfDay(atlas, day);
    return { day, name: c.name[lang], flag: flagEmoji(c.cca2) };
  });
  const { lastDay, current, freezes } = p.streak;
  return {
    label: translate(lang, 'widget.label'),
    fallback: translate(lang, 'widget.open'),
    days,
    streak: lastDay ? current : 0,
    // the streak stays alive through the next day, plus one day per streak freeze
    streakUntil: lastDay ? addDays(lastDay, 1 + (freezes ?? 0)) : '',
    dailyDone: p.daily[today] ? today : '',
    doneText: translate(lang, 'widget.done'),
    todoText: translate(lang, 'widget.todo'),
  };
}

let last = '';
export async function syncWidget(data: ReturnType<typeof widgetData>) {
  if (Capacitor.getPlatform() !== 'android' || !Capacitor.isPluginAvailable('GeoWidget')) return;
  const json = JSON.stringify(data);
  if (json === last) return;
  last = json;
  try { await GeoWidget.update({ data: json }); } catch { last = ''; }
}
