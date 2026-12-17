/**
 * Fun facts about a set of visited countries, for "Mijn reizen" and for comparing with a friend. Only uses the list
 * of countries (what friends share), never towns, days or years.
 */
import type { AtlasData, Country } from '@/data/types';
import { distanceKm } from '@/lib/geo';
import { countsAs } from '@/lib/overseas';
import { TRAVEL_CONTINENTS } from '@/lib/travel';

export interface TravelFacts {
  countries: number;
  continents: number;
  area: number;
  population: number;
  /** Share of the world's population living in the countries you visited. */
  popShare: number;
  languages: number;
  currencies: number;
  /** Different UTC offsets of the countries' time zones. */
  timezones: number;
  /** Hemispheres touched (N, S, E, W). */
  hemispheres: { n: boolean; s: boolean; e: boolean; w: boolean };
  landlocked: number;
  /** Capitals furthest north/south/east/west, and the distance between the extremes. */
  north?: Country; south?: Country; east?: Country; west?: Country;
  nsKm: number; ewKm: number;
  /** The two visited countries whose capitals are furthest apart. */
  farthest?: { a: Country; b: Country; km: number };
  biggest?: Country; smallest?: Country;
}

const cap = (c: Country): [number, number] => (c.capitals?.[0] ? [c.capitals[0].lng, c.capitals[0].lat] : [c.latlng[1], c.latlng[0]]);

export function travelFacts(atlas: AtlasData, ids: Iterable<string>): TravelFacts {
  const set = countsAs(ids);
  const list = atlas.playable.filter((c) => set.has(c.id));
  const worldPop = atlas.playable.reduce((a, c) => a + (c.population?.value ?? 0), 0);
  const pop = list.reduce((a, c) => a + (c.population?.value ?? 0), 0);
  const distinct = (f: (c: Country) => (string | number)[]) => new Set(list.flatMap(f)).size;
  const pick = (better: (a: Country, b: Country) => boolean) => list.reduce<Country | undefined>((best, c) => (!best || better(c, best) ? c : best), undefined);
  const north = pick((a, b) => cap(a)[1] > cap(b)[1]), south = pick((a, b) => cap(a)[1] < cap(b)[1]);
  const east = pick((a, b) => cap(a)[0] > cap(b)[0]), west = pick((a, b) => cap(a)[0] < cap(b)[0]);
  let farthest: TravelFacts['farthest'];
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const km = distanceKm(cap(list[i]), cap(list[j]));
    if (!farthest || km > farthest.km) farthest = { a: list[i], b: list[j], km };
  }
  const b = (c: Country) => c.bounds ?? [[c.latlng[1], c.latlng[0]], [c.latlng[1], c.latlng[0]]];
  return {
    countries: list.length,
    continents: TRAVEL_CONTINENTS.filter((k) => list.some((c) => c.continent === k)).length,
    area: list.reduce((a, c) => a + (c.area ?? 0), 0),
    population: pop,
    popShare: worldPop ? pop / worldPop : 0,
    languages: distinct((c) => (c.languages ?? []).map((l) => l.code)),
    currencies: distinct((c) => (c.currencies ?? []).map((x) => x.code)),
    timezones: distinct((c) => c.timezones ?? []),
    hemispheres: {
      n: list.some((c) => b(c)[1][1] > 0), s: list.some((c) => b(c)[0][1] < 0),
      e: list.some((c) => b(c)[1][0] > 0), w: list.some((c) => b(c)[0][0] < 0),
    },
    landlocked: list.filter((c) => c.landlocked).length,
    north, south, east, west,
    nsKm: north && south ? distanceKm(cap(north), cap(south)) : 0,
    ewKm: east && west ? distanceKm(cap(east), cap(west)) : 0,
    farthest,
    biggest: pick((x, y) => (x.area ?? 0) > (y.area ?? 0)),
    smallest: pick((x, y) => (x.area ?? Infinity) < (y.area ?? Infinity)),
  };
}

/** Two travel lists side by side: what you share and what only one of you has seen. */
export function travelCompare(mine: Iterable<string>, theirs: Iterable<string>, atlas: AtlasData) {
  const a = countsAs(mine), b = countsAs(theirs);
  const ids = atlas.playable.map((c) => c.id);
  const both = ids.filter((id) => a.has(id) && b.has(id));
  const onlyMe = ids.filter((id) => a.has(id) && !b.has(id));
  const onlyThem = ids.filter((id) => !a.has(id) && b.has(id));
  const union = both.length + onlyMe.length + onlyThem.length;
  return { both, onlyMe, onlyThem, match: union ? both.length / union : 0 };
}

/** Distance between two points ([lng, lat]) in km, for towns. */
export const kmBetween = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => distanceKm([a.lng, a.lat], [b.lng, b.lat]);

export interface TownPoint { i: string; n: string; c: string; la: number; lo: number; p?: number }
/** Facts about a list of towns: how many, in how many countries, the extremes and the pair furthest apart. */
export function townFacts(towns: TownPoint[]) {
  const pick = (better: (a: TownPoint, b: TownPoint) => boolean) => towns.reduce<TownPoint | undefined>((best, t) => (!best || better(t, best) ? t : best), undefined);
  const north = pick((a, b) => a.la > b.la), south = pick((a, b) => a.la < b.la);
  const km = (a?: TownPoint, b?: TownPoint) => (a && b ? distanceKm([a.lo, a.la], [b.lo, b.la]) : 0);
  const big = [...towns].sort((a, b) => (b.p ?? 0) - (a.p ?? 0)).slice(0, 600);
  let farthest: { a: TownPoint; b: TownPoint; km: number } | undefined;
  for (let i = 0; i < big.length; i++) for (let j = i + 1; j < big.length; j++) {
    const d = km(big[i], big[j]);
    if (!farthest || d > farthest.km) farthest = { a: big[i], b: big[j], km: d };
  }
  return {
    towns: towns.length,
    countries: new Set(towns.map((t) => t.c)).size,
    nsKm: km(north, south),
    farthest,
    biggest: pick((a, b) => (a.p ?? 0) > (b.p ?? 0)),
    /** Inhabitants of all these towns together. */
    people: towns.reduce((s, t) => s + (t.p ?? 0), 0),
  };
}
