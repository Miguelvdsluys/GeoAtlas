/**
 * "Mijn reizen": countries you really visited and countries on your wish list. Stored per country with the time of
 * the last change, so two devices merge by the most recent choice (also when a country was removed again).
 */
import type { AtlasData, Continent, Country } from '@/data/types';
import { countsAs, travelPlaceById } from '@/lib/overseas';

export type TravelState = 'been' | 'wish' | 'none';
export interface TravelEntry { s: TravelState; ts: number }
export type Travel = Record<string, TravelEntry>;

export const TRAVEL_CONTINENTS: Exclude<Continent, 'antarctica' | 'other'>[] = ['europe', 'asia', 'africa', 'north-america', 'south-america', 'oceania'];

export function travelState(t: Travel | undefined, id: string): TravelState {
  return t?.[id]?.s ?? 'none';
}

/** Ids in a state, sorted by when they were added (newest first). */
export function travelIds(t: Travel | undefined, s: Exclude<TravelState, 'none'>): string[] {
  return Object.entries(t ?? {}).filter(([, e]) => e.s === s).sort((a, b) => b[1].ts - a[1].ts || a[0].localeCompare(b[0])).map(([id]) => id);
}

export function setTravel(t: Travel | undefined, id: string, s: TravelState, ts = Date.now()): Travel {
  return { ...(t ?? {}), [id]: { s, ts } };
}

/** Per country the most recent choice wins. */
export function mergeTravel(a: Travel = {}, b: Travel = {}): Travel {
  const out: Travel = { ...a };
  for (const [id, e] of Object.entries(b)) if (!out[id] || e.ts > out[id].ts) out[id] = e;
  return out;
}

export interface TravelStats {
  been: number;
  wish: number;
  /** Share of all quiz countries you visited. */
  share: number;
  continents: { id: (typeof TRAVEL_CONTINENTS)[number]; been: number; total: number }[];
  /** Number of continents with at least one visited country. */
  continentCount: number;
  /** Total area of the countries you visited (km²). */
  area: number;
  /** Visited territories and overseas places (Aruba, Bonaire, Réunion, ...), which don't count as countries. */
  places: number;
}

export function travelStats(atlas: AtlasData, t: Travel | undefined): TravelStats {
  const been = countsAs(travelIds(t, 'been'));
  const countries = atlas.playable;
  const continents = TRAVEL_CONTINENTS.map((id) => {
    const all = countries.filter((c) => c.continent === id);
    return { id, been: all.filter((c) => been.has(c.id)).length, total: all.length };
  });
  const visited = countries.filter((c) => been.has(c.id));
  return {
    been: visited.length,
    wish: travelIds(t, 'wish').filter((id) => travelPlaceById(atlas).has(id)).length,
    share: countries.length ? visited.length / countries.length : 0,
    continents,
    continentCount: continents.filter((c) => c.been > 0).length,
    area: visited.reduce((a, c) => a + (c.area ?? 0), 0),
    places: [...been].filter((id) => !atlas.playable.some((c) => c.id === id) && travelPlaceById(atlas).has(id)).length,
  };
}

/** The travel lists shared with friends (known countries and places, at most 250 each). */
export interface SocialTravel { been: string[]; wish: string[] }
export function socialTravel(atlas: AtlasData, t: Travel | undefined): SocialTravel {
  const places = travelPlaceById(atlas);
  const ok = (id: string) => places.has(id);
  return { been: travelIds(t, 'been').filter(ok).slice(0, 250), wish: travelIds(t, 'wish').filter(ok).slice(0, 250) };
}

/** Countries you and a friend both visited, and countries a friend visited that are on your wish list. */
export function travelOverlap(mine: Travel | undefined, theirs: SocialTravel | undefined): { both: string[]; tips: string[] } {
  if (!theirs) return { both: [], tips: [] };
  const been = new Set(travelIds(mine, 'been'));
  const wish = new Set(travelIds(mine, 'wish'));
  return { both: theirs.been.filter((id) => been.has(id)), tips: theirs.been.filter((id) => wish.has(id)) };
}

/** Text for sharing your travel map. */
export function travelShareText(s: TravelStats, names: { title: string; line: string }): string {
  return `✈️ GeoAtlas · ${names.title}\n${names.line}\n${'🟩'.repeat(s.continentCount)}${'⬜'.repeat(TRAVEL_CONTINENTS.length - s.continentCount)}`;
}

/** Visited countries that can be used for a quiz (needs at least 3). */
export const travelQuizIds = (t: Travel | undefined, s: 'been' | 'wish', atlas: AtlasData): string[] =>
  [...countsAs(travelIds(t, s))].filter((id) => atlas.playable.some((c: Country) => c.id === id));
