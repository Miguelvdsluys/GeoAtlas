import type { AtlasData, Country } from '@/data/types';
import { fame } from '@/lib/quiz/engine';
import { bearing, compass, distanceKm, type Compass } from '@/lib/geo';
import { seeded, pick } from '@/lib/random';

/**
 * "Warmer/kouder": the daily country puzzle. Everyone gets the same mystery country; after every guess you see
 * how far away it is, in which direction, and how warm (close) you are.
 */
export const MAX_GUESSES = 6;
const POOL = 140;
const HALF_EARTH_KM = 20_000;

export function puzzleTarget(atlas: AtlasData, day: string): Country {
  const pool = atlas.playable.slice().sort((a, b) => fame(b) - fame(a) || a.id.localeCompare(b.id)).slice(0, POOL);
  return pick(pool, seeded(`hotcold:${day}`));
}

export interface Clue { km: number; dir: Compass | null; deg: number; warmth: number; neighbour: boolean; hit: boolean }

export function clueFor(guess: Country, target: Country): Clue {
  if (guess.id === target.id) return { km: 0, dir: null, deg: 0, warmth: 1, neighbour: false, hit: true };
  const neighbour = guess.borders.includes(target.id);
  const km = Math.round(distanceKm(guess.centroid, target.centroid));
  const deg = bearing(guess.centroid, target.centroid);
  const warmth = neighbour ? Math.max(0.95, 1 - km / HALF_EARTH_KM) : Math.max(0, Math.min(0.94, 1 - Math.sqrt(km / HALF_EARTH_KM)));
  return { km, dir: compass(deg), deg, warmth, neighbour, hit: false };
}

export const solved = (guesses: string[], target: Country) => guesses.includes(target.id);
export const finished = (guesses: string[], target: Country) => solved(guesses, target) || guesses.length >= MAX_GUESSES;

/** XP for solving: more when you needed fewer guesses. */
export const puzzleXp = (guesses: number) => 20 + (MAX_GUESSES - guesses) * 10;

export function warmthEmoji(c: Clue): string {
  return c.hit ? '🟩' : c.warmth >= 0.9 ? '🟨' : c.warmth >= 0.75 ? '🟧' : '🟥';
}
