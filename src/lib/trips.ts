/**
 * "Klaar voor vertrek" (Mijn reizen): trips you planned, per country. Private: a planned trip and its date are never
 * shared with friends, and adding one does not put the country on your wish list (friends can see that one).
 * The lessons themselves are in lib/tripDeck, which is only loaded on the trip page.
 */
import { addDays, daysBetween } from '@/lib/random';

export interface TripPlan {
  /** Day of departure and the day you added the trip (YYYY-MM-DD). */
  day: string;
  from: string;
  /** When the plan was last changed; the latest choice wins when two devices merge. */
  ts: number;
  /** Removed, or finished after the trip. */
  off?: boolean;
  /** The question of the day: 1 when it was right. */
  days?: Record<string, 0 | 1>;
  /** Ids of lessons you read. */
  seen?: string[];
}
export type Trips = Record<string, TripPlan>;

const MAX_PLANS = 40;
const trim = (t: Trips): Trips => Object.fromEntries(Object.entries(t).sort(([, a], [, b]) => b.ts - a.ts).slice(0, MAX_PLANS));

/** A new trip, or another date for the one you have (what you learned stays). */
export function planTrip(t: Trips | undefined, id: string, day: string, today: string, ts = Date.now()): Trips {
  const cur = t?.[id];
  const plan: TripPlan = cur && !cur.off ? { ...cur, day, ts } : { day, from: today, ts };
  return trim({ ...(t ?? {}), [id]: plan });
}
export function endTrip(t: Trips | undefined, id: string, ts = Date.now()): Trips {
  return t?.[id] ? { ...t, [id]: { ...t[id], off: true, ts } } : (t ?? {});
}
export function seeLessons(t: Trips | undefined, id: string, lessons: string[]): Trips | null {
  const cur = t?.[id];
  const fresh = lessons.filter((l) => !cur?.seen?.includes(l));
  return cur && fresh.length ? { ...t, [id]: { ...cur, seen: [...(cur.seen ?? []), ...fresh] } } : null;
}
export function answerDay(t: Trips | undefined, id: string, today: string, right: boolean): Trips | null {
  const cur = t?.[id];
  return cur && cur.days?.[today] === undefined ? { ...t, [id]: { ...cur, days: { ...(cur.days ?? {}), [today]: right ? 1 : 0 } } } : null;
}

/** Per country the latest plan wins; what you read and answered for the same trip is added up. */
export function mergeTrips(a: Trips = {}, b: Trips = {}): Trips {
  const out: Trips = { ...a };
  for (const [id, y] of Object.entries(b)) {
    const x = out[id];
    if (!x) { out[id] = y; continue; }
    const top = y.ts > x.ts ? y : x;
    out[id] = x.from !== y.from ? top : {
      ...top,
      ...(x.days || y.days ? { days: { ...x.days, ...y.days } } : {}),
      ...(x.seen || y.seen ? { seen: [...new Set([...(x.seen ?? []), ...(y.seen ?? [])])] } : {}),
    };
  }
  return trim(out);
}

/** Trips that still count, the first departure first. A trip stays for a while after you left, to tick it off. */
export const activeTrips = (t: Trips | undefined): [string, TripPlan][] =>
  Object.entries(t ?? {}).filter(([, p]) => !p.off).sort((a, b) => a[1].day.localeCompare(b[1].day) || a[0].localeCompare(b[0]));
/** Days until departure; negative once you left. */
export const daysLeft = (p: TripPlan, today: string) => daysBetween(today, p.day);

/** With more time than this, the last lesson comes two days early, so there is time left for the final quiz. */
const SPARE_FROM = 6, SPARE = 2;
/**
 * How many of `total` lessons are open on a day. They are spread evenly over the days until departure: several a day
 * when you leave soon, one every few days when it is still far away. The first day always has one.
 */
export function openLessons(p: Pick<TripPlan, 'day' | 'from'>, total: number, today: string): number {
  const span = daysBetween(p.from, p.day);
  const days = Math.max(1, span > SPARE_FROM ? span - SPARE : span);
  const at = Math.min(days, Math.max(0, daysBetween(p.from, today)) + 1);
  return daysBetween(today, p.day) <= 0 ? total : Math.min(total, Math.ceil((total * at) / days));
}
/** The day on which the next lessons open, or null when everything is open. */
export function nextLessonDay(p: Pick<TripPlan, 'day' | 'from'>, total: number, today: string): string | null {
  const now = openLessons(p, total, today);
  if (now >= total) return null;
  let d = addDays(today, 1);
  while (openLessons(p, total, d) <= now) d = addDays(d, 1);
  return d;
}

// ------------------------------------------------------------------------------------------- results
/** Best final quiz per country, in percent. */
export const prepKey = (id: string) => `prep:${id}`;
export const PREP_PASS = 80;
export const preparedCountries = (records: Record<string, { value: number }>, pct = PREP_PASS) =>
  Object.entries(records).filter(([k, r]) => k.startsWith('prep:') && r.value >= pct).length;
