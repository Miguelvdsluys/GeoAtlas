/**
 * Wereldklok: local times, where the sun is up right now, and a quiz about the time elsewhere in the world.
 * Day and night follow the real position of the sun (not a fixed 6 to 18 o'clock).
 */
import type { AtlasData, Country } from '@/data/types';
import { subsolarPoint, zoneOffsetMinutes } from '@/lib/geo';
import { fame } from '@/lib/quiz/engine';
import { pick, sample, shuffle, type RNG } from '@/lib/random';

const RAD = Math.PI / 180;

/** Height of the sun above the horizon in degrees at a place (negative at night). */
export function sunAltitude(lat: number, lng: number, date = new Date()): number {
  const [slng, slat] = subsolarPoint(date);
  const cos = Math.sin(lat * RAD) * Math.sin(slat * RAD) + Math.cos(lat * RAD) * Math.cos(slat * RAD) * Math.cos((lng - slng) * RAD);
  return 90 - Math.acos(Math.max(-1, Math.min(1, cos))) / RAD;
}
export type SunPhase = 'day' | 'twilight' | 'night';
/** Day when the sun is above the horizon (incl. refraction), twilight down to 6° below it. */
export function sunPhase(lat: number, lng: number, date = new Date()): SunPhase {
  const alt = sunAltitude(lat, lng, date);
  return alt > -0.833 ? 'day' : alt > -6 ? 'twilight' : 'night';
}
/** Whether the sun is rising (true) or setting (false) at a place right now. */
export function sunRising(lat: number, lng: number, date = new Date()): boolean {
  return sunAltitude(lat, lng, new Date(date.getTime() + 10 * 60000)) > sunAltitude(lat, lng, date);
}

/** Minutes since local midnight in a zone, and the local day relative to UTC (-1, 0 or +1). */
export function localMinutes(zone: string, date = new Date()): { min: number; day: number } | null {
  const off = zoneOffsetMinutes(zone, date);
  if (off == null) return null;
  const utc = date.getUTCHours() * 60 + date.getUTCMinutes();
  const raw = utc + off;
  return { min: ((raw % 1440) + 1440) % 1440, day: raw < 0 ? -1 : raw >= 1440 ? 1 : 0 };
}
export const fmtClock = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

export interface ClockPlace { c: Country; lat: number; lng: number; zone: string }
/** Capitals with a time zone, best-known countries first. */
export function clockPlaces(atlas: AtlasData): ClockPlace[] {
  return atlas.playable
    .filter((c) => c.capitalTz && c.capitals[0])
    .sort((a, b) => fame(b) - fame(a) || a.id.localeCompare(b.id))
    .map((c) => ({ c, lat: c.capitals[0].lat, lng: c.capitals[0].lng, zone: c.capitalTz! }));
}

export type ClockQ =
  | { kind: 'time'; place: ClockPlace; options: string[]; answer: string }
  | { kind: 'sun'; place: ClockPlace; options: SunPhase[]; answer: SunPhase }
  | { kind: 'latest'; places: ClockPlace[]; answer: string };

/** Ten questions for "now": what time is it there, is the sun up, and where is it latest in the day. */
export function clockQuiz(atlas: AtlasData, rng: RNG, date = new Date(), n = 10): ClockQ[] {
  const pool = clockPlaces(atlas).slice(0, 120);
  const kinds: ClockQ['kind'][] = shuffle<ClockQ['kind']>(['time', 'time', 'time', 'time', 'sun', 'sun', 'sun', 'latest', 'latest', 'latest'], rng).slice(0, n);
  const used = new Set<string>();
  const fresh = () => { const free = pool.filter((p) => !used.has(p.c.id)); const p = pick(free.length ? free : pool, rng); used.add(p.c.id); return p; };
  return kinds.map((kind): ClockQ => {
    if (kind === 'time') {
      const place = fresh();
      const lm = localMinutes(place.zone, date)!;
      const answer = fmtClock(lm.min);
      const shifts = shuffle([-5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 7, -7, 9, -9], rng);
      const opts = new Set([answer]);
      for (const s of shifts) { if (opts.size >= 4) break; opts.add(fmtClock((((lm.min + s * 60) % 1440) + 1440) % 1440)); }
      return { kind, place, answer, options: shuffle([...opts], rng) };
    }
    if (kind === 'sun') {
      // always the same two answers, so only places where it is clearly day or night (not twilight)
      let place = fresh();
      let answer = sunPhase(place.lat, place.lng, date);
      while (answer === 'twilight') { place = fresh(); answer = sunPhase(place.lat, place.lng, date); }
      return { kind, place, answer, options: ['day', 'night'] };
    }
    // four capitals with clearly different local times
    for (let tries = 0; ; tries++) {
      const free = pool.filter((p) => !used.has(p.c.id));
      const places = sample(free.length >= 4 ? free : pool, 4, rng);
      const t = places.map((p) => { const l = localMinutes(p.zone, date)!; return l.day * 1440 + l.min; });
      const sorted = [...t].sort((a, b) => b - a);
      if (sorted[0] - sorted[1] >= 60 || tries > 30) {
        places.forEach((p) => used.add(p.c.id));
        return { kind, places, answer: places[t.indexOf(sorted[0])].c.id };
      }
    }
  });
}

/** XP for the clock quiz: 6 per right answer, a bonus for ten out of ten. */
export const clockXp = (correct: number, total: number) => correct * 6 + (correct === total ? 20 : 0);
