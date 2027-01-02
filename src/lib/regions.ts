/**
 * "Provincies en staten": the provinces, states and other regions inside a country, each on a detailed map of that
 * country alone (public/data/regions/<country>.json, made by scripts/build-regions.mjs and loaded when you open it).
 */
import { useEffect, useState } from 'react';
import index from '@/data/regionIndex.json';
import type { Lang, LocalName } from '@/data/types';
import { shuffle, type RNG } from '@/lib/random';

export type RegionGame = 'find' | 'name' | 'capital';
export const REGION_GAMES: RegionGame[] = ['find', 'name', 'capital'];
/** What the regions of a country are called (i18n `regions.kind.<kind>`). */
export interface RegionCountry { id: string; kind: string; n: number; /** how many capitals can be asked */ caps: number }
export const REGION_COUNTRIES: RegionCountry[] = index;
export const regionCountry = (id: string | null | undefined) => REGION_COUNTRIES.find((c) => c.id === id);

/** One region: `d` is its outline, `b` its box, `m` the box of its largest part, `p` the middle of that part, `at` its capital. */
export interface Region extends LocalName { id: string; d: string; b: number[]; m: number[]; p: number[]; cap?: LocalName; at?: number[]; alt?: string[] }
export interface RegionMapData { id: string; w: number; h: number; regions: Region[]; land: string; lakes: string; rivers: string; insets: number[][] }

const cache = new Map<string, Promise<RegionMapData>>();
export function loadRegionMap(id: string): Promise<RegionMapData> {
  let p = cache.get(id);
  if (!p) {
    p = fetch(`${import.meta.env.BASE_URL}data/regions/${id}.json`).then((r) => { if (!r.ok) throw new Error(`regions ${id}: ${r.status}`); return r.json() as Promise<RegionMapData>; });
    p.catch(() => cache.delete(id));
    cache.set(id, p);
  }
  return p;
}
export function useRegionMap(id: string | null): { data: RegionMapData | null; error: boolean; retry: () => void } {
  const [data, setData] = useState<RegionMapData | null>(null);
  const [error, setError] = useState(false);
  const [n, setN] = useState(0);
  useEffect(() => {
    setData(null); setError(false);
    if (!id) return;
    let alive = true;
    loadRegionMap(id).then((d) => { if (alive) setData(d); }, () => { if (alive) setError(true); });
    return () => { alive = false; };
  }, [id, n]);
  return { data, error, retry: () => setN((x) => x + 1) };
}

/** A capital with the same name as its region (Utrecht, São Paulo) gives the answer away, so it is never asked. */
export const askCapital = (r: Region) => !!r.cap && r.cap.nl !== r.nl && r.cap.en !== r.en;
/** The regions a game can ask about. */
export const askable = (regions: Region[], game: RegionGame) => (game === 'capital' ? regions.filter(askCapital) : regions);
/** A game needs at least this many questions. */
export const MIN_ASK = 5;
export const hasGame = (c: RegionCountry, game: RegionGame) => (game === 'capital' ? c.caps : c.n) >= MIN_ASK;
/** Long lists can also be played in a short round; only a full round counts for the stars. */
export const SHORT_ROUND = 15;

export function regionRound(regions: Region[], game: RegionGame, short: boolean, rng: RNG): Region[] {
  const list = shuffle(askable(regions, game), rng);
  return short ? list.slice(0, SHORT_ROUND) : list;
}

/** Every spelling that counts as an answer. */
export const spellings = (r: Region) => [r.nl, r.en, ...(r.alt ?? [])];
export const regionName = (r: Region, lang: Lang) => r[lang];

export const regionKey = (country: string, game: RegionGame) => `regions:${country}:${game}`;
export const regionStars = (pct: number | undefined) => (pct === undefined ? 0 : pct >= 100 ? 3 : pct >= 85 ? 2 : pct >= 60 ? 1 : 0);
/** XP for a round: 4 per good answer (typing and capitals 6), and 20 extra when a full round has no mistakes. */
export const regionXp = (correct: number, total: number, game: RegionGame, full: boolean) => correct * (game === 'find' ? 4 : 6) + (full && total > 0 && correct === total ? 20 : 0);

type Records = Record<string, { value: number }>;
/** Stars per country, out of 3 for every game it has. */
export function countryRegionStars(records: Records, c: RegionCountry) {
  const games = REGION_GAMES.filter((g) => hasGame(c, g));
  return { stars: games.reduce((n, g) => n + regionStars(records[regionKey(c.id, g)]?.value), 0), max: games.length * 3 };
}
/** Countries where a full round of this game went without a mistake. */
export const perfectRegions = (records: Records, game: RegionGame) => REGION_COUNTRIES.filter((c) => (records[regionKey(c.id, game)]?.value ?? 0) >= 100).length;
