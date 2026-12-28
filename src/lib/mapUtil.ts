import {
  geoNaturalEarth1, geoEqualEarth, geoMercator, geoEquirectangular, geoOrthographic, geoArea, geoCentroid, geoDistance,
  type GeoProjection,
} from 'd3-geo';
import { geoRobinson, geoWinkel3, geoMollweide } from 'd3-geo-projection';
import type { Feature, MultiPolygon, Polygon, Position } from 'geojson';
import type { Country, CountryShape } from '@/data/types';
import type { ProjectionId } from '@/state/settings';

export function makeProjection(id: ProjectionId): GeoProjection {
  switch (id) {
    case 'equalEarth': return geoEqualEarth();
    case 'mercator': return geoMercator();
    case 'robinson': return geoRobinson() as unknown as GeoProjection;
    case 'winkel3': return geoWinkel3() as unknown as GeoProjection;
    case 'mollweide': return geoMollweide() as unknown as GeoProjection;
    case 'equirectangular': return geoEquirectangular();
    case 'orthographic': return geoOrthographic();
    default: return geoNaturalEarth1();
  }
}

export const PROJECTIONS: { id: ProjectionId; equalArea: boolean; conformal: boolean }[] = [
  { id: 'naturalEarth', equalArea: false, conformal: false },
  { id: 'equalEarth', equalArea: true, conformal: false },
  { id: 'robinson', equalArea: false, conformal: false },
  { id: 'winkel3', equalArea: false, conformal: false },
  { id: 'mollweide', equalArea: true, conformal: false },
  { id: 'mercator', equalArea: false, conformal: true },
  { id: 'equirectangular', equalArea: false, conformal: false },
];

function polygons(g: Polygon | MultiPolygon): Position[][][] {
  return g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
}

const focusCache = new WeakMap<object, Feature<MultiPolygon>>();
/**
 * The "recognisable" part of a country: polygons that are at least 3% of the largest one and lie within
 * 2,000 km of it. Removes far-flung overseas territories (e.g. French Guiana for France) for zooming & silhouettes.
 */
export function focusGeometry(shape: CountryShape): Feature<MultiPolygon> {
  const hit = focusCache.get(shape);
  if (hit) return hit;
  const g = shape.geometry as Polygon | MultiPolygon;
  const polys = polygons(g).map((p) => {
    const f: Feature<Polygon> = { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: p } };
    return { p, area: geoArea(f), c: geoCentroid(f) };
  });
  polys.sort((a, b) => b.area - a.area);
  const main = polys[0];
  const keep = polys.filter((x) => x === main || (x.area >= main.area * 0.03 && geoDistance(x.c, main.c) * 6371 < 2000) || (main.area < 2e-6 && geoDistance(x.c, main.c) * 6371 < 600));
  const res: Feature<MultiPolygon> = { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: keep.map((x) => x.p) } };
  focusCache.set(shape, res);
  return res;
}

/** Greedy graph colouring over land borders so neighbouring countries never share a colour. */
export function politicalColoring(countries: Country[], ncolors = 6): Map<string, number> {
  const res = new Map<string, number>();
  const order = countries.slice().sort((a, b) => b.borders.length - a.borders.length || (a.id < b.id ? -1 : 1));
  for (const c of order) {
    const used = new Set(c.borders.map((b) => res.get(b)).filter((x) => x !== undefined));
    let col = (c.id.charCodeAt(0) + c.id.charCodeAt(1)) % ncolors;
    for (let i = 0; i < ncolors && used.has(col); i++) col = (col + 1) % ncolors;
    res.set(c.id, col);
  }
  return res;
}

/** Colour of countries still under the fog on the discovery map. */
export const FOG = '#5d6b7a';
export const MASTERY_COLORS = ['var(--m0)', 'var(--m1)', 'var(--m2)', 'var(--m3)', 'var(--m4)'];

export function lerpColor(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) + (((pb >> 16) & 255) - ((pa >> 16) & 255)) * t);
  const g = Math.round(((pa >> 8) & 255) + (((pb >> 8) & 255) - ((pa >> 8) & 255)) * t);
  const bl = Math.round((pa & 255) + ((pb & 255) - (pa & 255)) * t);
  return `#${((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1)}`;
}
export function ramp(stops: string[], t: number): string {
  const x = Math.max(0, Math.min(0.9999, t)) * (stops.length - 1);
  const i = Math.floor(x);
  return lerpColor(stops[i], stops[i + 1], x - i);
}
export const DENSITY_STOPS = ['#f3ead2', '#e9c98d', '#de9a5a', '#c9643b', '#9b3a2b', '#5e1f22'];
export const ELEV_STOPS = ['#cfe3c1', '#a7c98b', '#d9c27c', '#c08e52', '#8f5f3e', '#f1ece4'];
export const TZ_COLORS = ['#c9dcd5', '#e4d6b3', '#c6d3e6', '#dcc8d6', '#d0e0bd', '#e7cdbb'];

export function densityT(density: number): number {
  return Math.log10(Math.max(1, density)) / Math.log10(25000);
}
export function elevT(m: number): number { return Math.min(1, Math.max(0, m / 8849)) ** 0.7; }

/** Quantised UTC offset in hours for colouring the time-zone layer. */
export function tzBand(offsetMin: number): number { return ((Math.round(offsetMin / 60) % 6) + 6) % 6; }
