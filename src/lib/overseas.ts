/**
 * Parts of countries that are separate places for "Mijn reizen". Overseas parts that the map data draws as part of
 * the mother country (French Guiana inside France, ...) and the four countries of the United Kingdom.
 *
 * Overseas parts of countries that the map data draws as part of the mother country (French Guiana inside France,
 * Bonaire inside the Netherlands, ...). For "Mijn reizen" each of them is a place of its own: visiting the
 * Netherlands doesn't mean you have been to Bonaire. They are cut out of the parent's shape by a bounding box.
 */
import { geoArea, geoCentroid } from 'd3-geo';
import UK_PARTS from '@/data/uk-parts.json';
import type { MultiPolygon, Polygon, Position } from 'geojson';
import type { AtlasData, Continent, Country, CountryShape } from '@/data/types';

export interface OverseasDef {
  id: string;
  parent: string;
  name: { nl: string; en: string };
  alt?: string[];
  continent: Continent;
  /** km² */
  area: number;
  /** [west, south, east, north]: polygons of the parent whose centre lies inside belong to this place. */
  box?: [number, number, number, number];
  /** Own shape (Natural Earth map subunits), for parts that the country shapes don't separate. */
  shape?: MultiPolygon;
  /** Visiting this part counts as visiting the parent country (England → United Kingdom), and the parent itself is
   * not a place of its own on the travel map. */
  partOfParent?: boolean;
}

const UK = UK_PARTS as unknown as Record<'ENG' | 'SCT' | 'WLS' | 'NIR', MultiPolygon>;

export const OVERSEAS: OverseasDef[] = [
  { id: 'GUF', parent: 'FRA', name: { nl: 'Frans-Guyana', en: 'French Guiana' }, alt: ['Guyane'], continent: 'south-america', area: 83534, box: [-55, 1.5, -51, 6.5] },
  { id: 'GLP', parent: 'FRA', name: { nl: 'Guadeloupe', en: 'Guadeloupe' }, continent: 'north-america', area: 1628, box: [-62, 15.7, -60.8, 16.7] },
  { id: 'MTQ', parent: 'FRA', name: { nl: 'Martinique', en: 'Martinique' }, continent: 'north-america', area: 1128, box: [-61.4, 14.2, -60.6, 15] },
  { id: 'REU', parent: 'FRA', name: { nl: 'Réunion', en: 'Réunion' }, alt: ['La Réunion'], continent: 'africa', area: 2511, box: [55, -21.6, 56, -20.7] },
  { id: 'MYT', parent: 'FRA', name: { nl: 'Mayotte', en: 'Mayotte' }, continent: 'africa', area: 374, box: [44.8, -13.2, 45.5, -12.4] },
  { id: 'BES', parent: 'NLD', name: { nl: 'Caribisch Nederland', en: 'Caribbean Netherlands' }, alt: ['Bonaire', 'Saba', 'Sint Eustatius', 'BES-eilanden', 'BES islands'], continent: 'north-america', area: 328, box: [-69, 11.8, -62.7, 17.9] },
  { id: 'ENG', parent: 'GBR', name: { nl: 'Engeland', en: 'England' }, continent: 'europe', area: 130279, shape: UK.ENG, partOfParent: true },
  { id: 'SCT', parent: 'GBR', name: { nl: 'Schotland', en: 'Scotland' }, continent: 'europe', area: 77910, shape: UK.SCT, partOfParent: true },
  { id: 'WLS', parent: 'GBR', name: { nl: 'Wales', en: 'Wales' }, continent: 'europe', area: 20779, shape: UK.WLS, partOfParent: true },
  { id: 'NIR', parent: 'GBR', name: { nl: 'Noord-Ierland', en: 'Northern Ireland' }, alt: ['Ulster'], continent: 'europe', area: 14130, shape: UK.NIR, partOfParent: true },
  { id: 'SJM', parent: 'NOR', name: { nl: 'Spitsbergen', en: 'Svalbard' }, alt: ['Svalbard', 'Spitsbergen'], continent: 'europe', area: 61022, box: [9, 74, 36, 81.5] },
];
export const OVERSEAS_BY_ID = new Map(OVERSEAS.map((o) => [o.id, o]));

const inBox = (b: [number, number, number, number], [lng, lat]: [number, number]) => lng >= b[0] && lng <= b[2] && lat >= b[1] && lat <= b[3];

/** d3-geo wants exterior rings clockwise; GeoJSON files often have them the other way round. */
function d3Winding(g: MultiPolygon): MultiPolygon {
  return { type: 'MultiPolygon', coordinates: g.coordinates.map((p) => (geoArea({ type: 'Polygon', coordinates: p }) > 2 * Math.PI ? p.map((r) => [...r].reverse()) : p)) };
}

function polygons(s: CountryShape | undefined): Position[][][] {
  if (!s) return [];
  const g = s.geometry;
  if (g.type === 'Polygon') return [g.coordinates];
  if (g.type === 'MultiPolygon') return g.coordinates;
  return [];
}

/** The part of the parent's shape that belongs to an overseas place, or null when the map has none. */
export function overseasGeometry(def: OverseasDef, shape: CountryShape | undefined): MultiPolygon | null {
  if (def.shape) return d3Winding(def.shape);
  const box = def.box;
  if (!box) return null;
  const parts = polygons(shape).filter((p) => inBox(box, geoCentroid({ type: 'Polygon', coordinates: p } as Polygon)));
  return parts.length ? { type: 'MultiPolygon', coordinates: parts } : null;
}

/** An overseas place as a Country (names, continent and area of its own; flag, languages etc. of the parent). */
export function overseasCountry(def: OverseasDef, parent: Country): Country {
  return {
    ...parent, id: def.id, sovereign: false, status: 'territory',
    name: def.name, official: def.name, alt: def.alt ?? [], continent: def.continent, area: def.area,
    population: null, density: null, capitals: [], borders: [], cities: [], landmarks: [],
  } as Country;
}

export interface TravelArea { id: string; country: Country; geometry: MultiPolygon; tiny: boolean; covers?: string }

const AREA_CACHE = new WeakMap<object, TravelArea[]>();
/** Overseas places that can be marked on the travel map, with their shapes (simplified shapes when available). */
export function travelAreas(atlas: AtlasData): TravelArea[] {
  const hit = AREA_CACHE.get(atlas);
  if (hit) return hit;
  const lo = new Map(atlas.shapesLo.map((s) => [s.id, s]));
  const out: TravelArea[] = [];
  for (const def of OVERSEAS) {
    const parent = atlas.byId.get(def.parent);
    const geometry = overseasGeometry(def, lo.get(def.parent) ?? atlas.shapeById.get(def.parent));
    if (!parent || !geometry) continue;
    out.push({ id: def.id, country: overseasCountry(def, parent), geometry, tiny: geoArea(geometry) * 6371 ** 2 < 3000, covers: def.partOfParent ? def.parent : undefined });
  }
  AREA_CACHE.set(atlas, out);
  return out;
}

/** Everything you can mark in "Mijn reizen": countries, territories and the overseas places above. */
export function travelPlaces(atlas: AtlasData): Country[] {
  const replaced = new Set(OVERSEAS.filter((o) => o.partOfParent).map((o) => o.parent));
  return [...atlas.countries.filter((c) => c.status !== 'special' && !replaced.has(c.id)), ...travelAreas(atlas).map((a) => a.country)];
}

const PLACE_CACHE = new WeakMap<object, Map<string, Country>>();
export function travelPlaceById(atlas: AtlasData): Map<string, Country> {
  let m = PLACE_CACHE.get(atlas);
  // also the countries that are split into parts, so an older visit to the whole United Kingdom still shows
  if (!m) { m = new Map([...atlas.countries.filter((c) => c.status !== 'special'), ...travelPlaces(atlas)].map((c) => [c.id, c])); PLACE_CACHE.set(atlas, m); }
  return m;
}

/** Ids that count as a visit to a country: the country itself and its parts (England, Scotland, ... for the UK). */
export function countsAs(ids: Iterable<string>): Set<string> {
  const out = new Set(ids);
  for (const id of [...out]) { const o = OVERSEAS_BY_ID.get(id); if (o?.partOfParent) out.add(o.parent); }
  return out;
}
