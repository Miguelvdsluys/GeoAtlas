import type { AtlasData, Country } from '@/data/types';
import { fame, regionPool } from '@/lib/quiz/engine';
import type { QuizConfig } from '@/lib/quiz/types';
import { bearing, compass, distanceKm, type Compass } from '@/lib/geo';
import { seeded, pick, type RNG } from '@/lib/random';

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

/* ---------- Free play: practice (endless) and quiz (several countries, score by guesses) ---------- */

/** Share of the region's best-known countries that can be the mystery country, per difficulty. */
const DIFF_SHARE: Record<string, number> = { beginner: 0.4, medium: 0.7, advanced: 1, expert: 1, adaptive: 0.7 };

/** Countries that can be the mystery country in free play: the region, trimmed to the best-known ones on easier levels. */
export function freePool(atlas: AtlasData, cfg: Pick<QuizConfig, 'region' | 'customIds' | 'difficulty'>): Country[] {
  const all = regionPool(atlas, cfg);
  if (cfg.region === 'custom') return all;
  const sorted = all.slice().sort((a, b) => fame(b) - fame(a) || a.id.localeCompare(b.id));
  return sorted.slice(0, Math.max(Math.min(8, sorted.length), Math.round(sorted.length * (DIFF_SHARE[cfg.difficulty] ?? 1))));
}

/** The next mystery country: random from the pool, avoiding the ones you just had. */
export function nextTarget(pool: Country[], recent: string[], rng: RNG = Math.random): Country {
  const avoid = new Set(recent.slice(-Math.floor(pool.length / 2)));
  const fresh = pool.filter((c) => !avoid.has(c.id));
  return pick(fresh.length ? fresh : pool, rng);
}

/** Points for one quiz round: 6 for a first-guess hit down to 1 for the last try, 0 when not solved. */
export const roundPoints = (guesses: number, hit: boolean) => (hit ? Math.max(1, MAX_GUESSES + 1 - guesses) : 0);
