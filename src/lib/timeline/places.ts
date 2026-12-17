/** Main-thread helpers for the Timeline import: the shapes and towns the worker geocodes with. */
import type { AtlasData, City, Lang } from '@/data/types';
import { OVERSEAS, travelAreas, travelPlaceById } from '@/lib/overseas';
import { Geocoder, type CityRow, type GeoPlace } from './geocode';

/** ISO codes of the overseas places, which inherit the parent's code in the atlas. */
const OVERSEAS_CC: Record<string, string> = { GUF: 'GF', GLP: 'GP', MTQ: 'MQ', REU: 'RE', MYT: 'YT', BES: 'BQ', SJM: 'SJ' };

/** Everything that can be marked in "Mijn reizen", most specific first (overseas parts, UK countries, then countries). */
export function geoPlaces(atlas: AtlasData): GeoPlace[] {
  const places = travelPlaceById(atlas);
  const overseas = new Set(OVERSEAS.map((o) => o.id));
  const parts: GeoPlace[] = travelAreas(atlas).map((a) => ({ id: a.id, cca2: OVERSEAS_CC[a.id], geometry: a.geometry }));
  const countries: GeoPlace[] = atlas.shapes
    .filter((s) => places.has(s.id) && !overseas.has(s.id))
    .map((s) => ({ id: s.id, cca2: atlas.byId.get(s.id)?.cca2?.toUpperCase(), geometry: s.geometry }));
  return [...parts, ...countries];
}

let citiesPromise: Promise<CityRow[]> | null = null;
/** Towns for the import (public/data/cities.json, GeoNames). Loaded from the app itself, only when importing. */
export function loadCities(): Promise<CityRow[]> {
  citiesPromise ??= fetch(`${import.meta.env.BASE_URL || '/'}data/cities.json`)
    .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json() as Promise<{ rows: CityRow[] }>; })
    .then((d) => d.rows)
    .catch((e) => { citiesPromise = null; throw e; });
  return citiesPromise;
}

const CITY_NAMES = new WeakMap<object, Map<string, City>>();
/** Name of a town in the app's language: the atlas knows Dutch names of larger cities (Parijs, Milaan), matched by
 * their GeoNames centre; other towns keep their own name. */
export function cityLabel(atlas: AtlasData, lang: Lang, c: { n: string; lat: number; lng: number }): string {
  let m = CITY_NAMES.get(atlas);
  if (!m) {
    m = new Map();
    for (const country of atlas.countries) for (const ci of country.cities) m.set(`${ci.lat.toFixed(2)},${ci.lng.toFixed(2)}`, ci);
    CITY_NAMES.set(atlas, m);
  }
  const hit = m.get(`${c.lat.toFixed(2)},${c.lng.toFixed(2)}`);
  return lang === 'nl' && hit?.nl ? hit.nl : hit?.name ?? c.n;
}

const COUNTRY_FINDER = new WeakMap<object, Geocoder>();
/** Country or territory of a town (by the shapes at its centre, else its ISO code), as the import assigns it. */
export function townCountry(atlas: AtlasData, row: CityRow): string | null {
  let g = COUNTRY_FINDER.get(atlas);
  if (!g) { g = new Geocoder(geoPlaces(atlas), []); COUNTRY_FINDER.set(atlas, g); }
  return g.cityCountry(row);
}
