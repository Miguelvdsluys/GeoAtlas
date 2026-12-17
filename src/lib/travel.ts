/**
 * "Mijn reizen": countries you really visited and countries on your wish list. Stored per country with the time of
 * the last change, so two devices merge by the most recent choice (also when a country was removed again).
 */
import type { AtlasData, Continent, Country } from '@/data/types';
import { countsAs, travelPlaceById } from '@/lib/overseas';

export type TravelState = 'been' | 'wish' | 'none';
/**
 * `d`, `y0` and `y1` (days, first and last year) are only set by a Google Maps Timeline import, when you chose to keep
 * them. They stay private: they are never part of what friends can see.
 */
export interface TravelEntry { s: TravelState; ts: number; d?: number; y0?: number; y1?: number }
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

/** A town shared with friends (opt-in): GeoNames id, name, country and the town's public centre. */
export interface SharedTown { i: string; n: string; c: string; la: number; lo: number; p?: number }
/** Your visited towns for friends: the 500 largest, without days or years. */
export function socialCities(c: TravelCities | undefined): SharedTown[] {
  return visitedCities(c).sort((a, b) => (b[1].pop ?? 0) - (a[1].pop ?? 0)).slice(0, 500)
    .map(([i, e]) => ({ i, n: e.n, c: e.c, la: e.lat, lo: e.lng, ...(e.pop ? { p: e.pop } : {}) }));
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

/**
 * Towns you visited, from a Google Maps Timeline import (or added by hand). Keyed by GeoNames id. Only the town and its
 * public centre are stored (never your own coordinates or times); `d`, `y0`, `y1` as for countries. A removed town
 * stays as `s: 'none'` so that devices merge the removal. Private: towns are not shared with friends.
 */
export interface CityEntry { n: string; c: string; lat: number; lng: number; pop?: number; s: 'been' | 'none'; ts: number; d?: number; y0?: number; y1?: number }
export type TravelCities = Record<string, CityEntry>;
export const MAX_CITIES = 3000;

export function mergeCities(a: TravelCities = {}, b: TravelCities = {}): TravelCities {
  const out: TravelCities = { ...a };
  for (const [id, e] of Object.entries(b)) if (!out[id] || e.ts > out[id].ts) out[id] = e;
  return out;
}

export const visitedCities = (c: TravelCities | undefined): [string, CityEntry][] =>
  Object.entries(c ?? {}).filter(([, e]) => e.s === 'been').sort((x, y) => (y[1].d ?? 0) - (x[1].d ?? 0) || (y[1].pop ?? 0) - (x[1].pop ?? 0) || x[1].n.localeCompare(y[1].n));

export interface TravelImport {
  countries: { id: string; d?: number; y0?: number; y1?: number }[];
  cities: { id: string; n: string; c: string; lat: number; lng: number; pop?: number; d?: number; y0?: number; y1?: number }[];
}

const span = (a: { d?: number; y0?: number; y1?: number } | undefined, b: { d?: number; y0?: number; y1?: number }) => {
  const d = Math.max(a?.d ?? 0, b.d ?? 0);
  const y0 = [a?.y0, b.y0].filter((y): y is number => y != null);
  const y1 = [a?.y1, b.y1].filter((y): y is number => y != null);
  return { ...(d ? { d } : {}), ...(y0.length ? { y0: Math.min(...y0) } : {}), ...(y1.length ? { y1: Math.max(...y1) } : {}) };
};

/** Adds an import: chosen countries become 'been' (also from the wish list), chosen towns are added. */
export function applyImport(t: Travel | undefined, c: TravelCities | undefined, imp: TravelImport, ts = Date.now()): { travel: Travel; cities: TravelCities } {
  const travel: Travel = { ...(t ?? {}) };
  for (const x of imp.countries) {
    const cur = travel[x.id];
    travel[x.id] = { s: 'been', ts, ...span(cur?.s === 'been' ? cur : undefined, x) };
  }
  const cities: TravelCities = { ...(c ?? {}) };
  for (const x of imp.cities) {
    const cur = cities[x.id];
    const { id: _id, d: _d, y0: _y0, y1: _y1, ...rest } = x;
    cities[x.id] = { ...rest, s: 'been', ts, ...span(cur?.s === 'been' ? cur : undefined, x) };
  }
  // keep the list bounded (the cloud copy of your progress is one document): drop old removals first, then the
  // towns with the fewest days
  const ids = Object.keys(cities);
  if (ids.length > MAX_CITIES) {
    const order = ids.sort((a, b) => (cities[a].s === 'none' ? 0 : 1) - (cities[b].s === 'none' ? 0 : 1) || (cities[a].d ?? 0) - (cities[b].d ?? 0) || cities[a].ts - cities[b].ts);
    for (const id of order.slice(0, ids.length - MAX_CITIES)) delete cities[id];
  }
  return { travel, cities };
}

/** Removes the private day counts and years of every country and town (keeps the places themselves). */
export function stripTravelDetails(t: Travel | undefined, c: TravelCities | undefined, ts = Date.now()): { travel: Travel; cities: TravelCities } {
  const travel: Travel = {};
  for (const [id, e] of Object.entries(t ?? {})) travel[id] = e.d != null || e.y0 != null || e.y1 != null ? { s: e.s, ts } : e;
  const cities: TravelCities = {};
  for (const [id, e] of Object.entries(c ?? {})) {
    const { d, y0, y1, ...rest } = e;
    cities[id] = d != null || y0 != null || y1 != null ? { ...rest, ts } : e;
  }
  return { travel, cities };
}

export interface TimelineStats {
  cities: number;
  /** Countries and towns by the year you first went there (only with stored years). */
  perYear: { year: number; countries: number; cities: number }[];
  topCountries: { id: string; d: number }[];
  topCities: { id: string; n: string; c: string; d: number }[];
  /** Towns per country, most first. */
  citiesPerCountry: { id: string; n: number }[];
  extremes: { north?: CityEntry; south?: CityEntry; east?: CityEntry; west?: CityEntry; biggest?: CityEntry };
  /** Days in all countries together and the number of years with travel data. */
  days: number;
  years: number;
}

export function timelineStats(t: Travel | undefined, c: TravelCities | undefined): TimelineStats {
  const cities = visitedCities(c);
  const countries = Object.entries(t ?? {}).filter(([, e]) => e.s === 'been');
  const perYear = new Map<number, { countries: number; cities: number }>();
  const bump = (y: number | undefined, k: 'countries' | 'cities') => {
    if (y == null) return;
    const r = perYear.get(y) ?? { countries: 0, cities: 0 };
    r[k]++;
    perYear.set(y, r);
  };
  for (const [, e] of countries) bump(e.y0, 'countries');
  for (const [, e] of cities) bump(e.y0, 'cities');
  const perCountry = new Map<string, number>();
  for (const [, e] of cities) perCountry.set(e.c, (perCountry.get(e.c) ?? 0) + 1);
  const pick = (f: (a: CityEntry, b: CityEntry) => boolean) => cities.reduce<CityEntry | undefined>((best, [, e]) => (!best || f(e, best) ? e : best), undefined);
  const yrs = [...perYear.keys()];
  const allYears = [...countries.map(([, e]) => e), ...cities.map(([, e]) => e)].flatMap((e) => [e.y0, e.y1]).filter((y): y is number => y != null);
  const minY = allYears.length ? Math.min(...allYears) : 0, maxY = allYears.length ? Math.max(...allYears) : -1;
  return {
    cities: cities.length,
    perYear: yrs.length ? Array.from({ length: Math.max(...yrs) - Math.min(...yrs) + 1 }, (_, i) => Math.min(...yrs) + i).map((year) => ({ year, ...(perYear.get(year) ?? { countries: 0, cities: 0 }) })) : [],
    topCountries: countries.filter(([, e]) => e.d).map(([id, e]) => ({ id, d: e.d! })).sort((a, b) => b.d - a.d).slice(0, 8),
    topCities: cities.filter(([, e]) => e.d).map(([id, e]) => ({ id, n: e.n, c: e.c, d: e.d! })).sort((a, b) => b.d - a.d).slice(0, 8),
    citiesPerCountry: [...perCountry].map(([id, n]) => ({ id, n })).sort((a, b) => b.n - a.n).slice(0, 8),
    extremes: {
      north: pick((a, b) => a.lat > b.lat), south: pick((a, b) => a.lat < b.lat),
      east: pick((a, b) => a.lng > b.lng), west: pick((a, b) => a.lng < b.lng),
      biggest: pick((a, b) => (a.pop ?? 0) > (b.pop ?? 0)),
    },
    days: countries.reduce((a, [, e]) => a + (e.d ?? 0), 0),
    years: maxY >= minY ? maxY - minY + 1 : 0,
  };
}
