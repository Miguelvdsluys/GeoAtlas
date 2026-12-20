/**
 * "Volg de lijn": tap every country that the equator, a tropic, the Arctic Circle or the prime meridian runs through.
 * Which countries a line crosses is worked out from the map shapes themselves.
 */
import { geoBounds, geoContains } from 'd3-geo';
import type { AtlasData } from '@/data/types';
import type { MapLine } from '@/components/map/WorldMap';

export type LineId = 'equator' | 'cancer' | 'capricorn' | 'arctic' | 'prime';
export interface GeoLine { id: LineId; kind: 'lat' | 'lng'; value: number }
// tropics and polar circle for the current axial tilt (~23.44°)
export const GEO_LINES: GeoLine[] = [
  { id: 'equator', kind: 'lat', value: 0 },
  { id: 'prime', kind: 'lng', value: 0 },
  { id: 'cancer', kind: 'lat', value: 23.436 },
  { id: 'capricorn', kind: 'lat', value: -23.436 },
  { id: 'arctic', kind: 'lat', value: 66.564 },
];
const STEP = 0.05;

function inRange(v: number, a: number, b: number): boolean {
  // a longitude range that crosses the antimeridian has a > b
  return a <= b ? v >= a && v <= b : v >= a || v <= b;
}

/**
 * Worked out once with `computeLineCountries` (a test checks that the map data still gives the same lists): sampling
 * the shapes takes seconds on a phone, so the game uses these lists.
 */
export const LINE_COUNTRIES: Record<LineId, string[]> = {
  equator: ['ECU', 'COL', 'BRA', 'GAB', 'COG', 'COD', 'UGA', 'KEN', 'SOM', 'IDN'],
  prime: ['GBR', 'FRA', 'ESP', 'DZA', 'MLI', 'BFA', 'GHA', 'TGO'],
  cancer: ['MEX', 'BHS', 'MAR', 'MRT', 'MLI', 'DZA', 'NER', 'LBY', 'TCD', 'EGY', 'SAU', 'ARE', 'OMN', 'IND', 'BGD', 'MMR', 'CHN', 'TWN'],
  capricorn: ['CHL', 'ARG', 'PRY', 'BRA', 'NAM', 'BWA', 'ZAF', 'MOZ', 'MDG', 'AUS'],
  arctic: ['USA', 'CAN', 'NOR', 'SWE', 'FIN', 'RUS'],
};
export const lineCountries = (id: LineId) => LINE_COUNTRIES[id];

const cache = new WeakMap<AtlasData, Map<LineId, string[]>>();

/** Quiz countries the line runs through on the map, sorted from west to east (or north to south for a meridian). */
export function computeLineCountries(atlas: AtlasData, id: LineId): string[] {
  let byLine = cache.get(atlas);
  if (!byLine) { byLine = new Map(); cache.set(atlas, byLine); }
  const hit = byLine.get(id);
  if (hit) return hit;
  const line = GEO_LINES.find((l) => l.id === id)!;
  const found: { id: string; at: number }[] = [];
  for (const s of atlas.shapes) {
    if (!atlas.byId.get(s.id)?.sovereign) continue;
    const [[x0, y0], [x1, y1]] = geoBounds(s);
    if (line.kind === 'lat') {
      if (line.value < y0 || line.value > y1) continue;
      const span = x0 <= x1 ? x1 - x0 : 360 - (x0 - x1);
      for (let d = 0; d <= span; d += STEP) {
        const lng = ((x0 + d + 540) % 360) - 180;
        if (geoContains(s, [lng, line.value])) { found.push({ id: s.id, at: lng }); break; }
      }
    } else {
      if (!inRange(line.value, x0, x1)) continue;
      for (let lat = y1; lat >= y0; lat -= STEP) {
        if (geoContains(s, [line.value, lat])) { found.push({ id: s.id, at: -lat }); break; }
      }
    }
  }
  const ids = found.sort((a, b) => a.at - b.at).map((f) => f.id);
  byLine.set(id, ids);
  return ids;
}

/** The line as short segments, so a parallel is drawn as a parallel (and not as one great circle). */
export function lineSegments(id: LineId, color = 'rgb(var(--accent))'): MapLine[] {
  const line = GEO_LINES.find((l) => l.id === id)!;
  const out: MapLine[] = [];
  if (line.kind === 'lat') for (let x = -180; x < 180; x += 4) out.push({ from: [x, line.value], to: [x + 4, line.value], color });
  else for (let y = -84; y < 84; y += 4) out.push({ from: [line.value, y], to: [line.value, y + 4], color });
  return out;
}

export interface LineResult { found: number; total: number; wrong: number }
/** Score 0..1: the share of countries found, with a small deduction for every wrong tap. */
export const lineScore = (r: LineResult) => (r.total ? Math.max(0, (r.found - r.wrong * 0.5) / r.total) : 0);
/** XP: 4 per country found, 25 extra without a single mistake when you found them all. */
export const lineXp = (r: LineResult) => r.found * 4 + (r.found === r.total && r.wrong === 0 ? 25 : 0);
export const lineRecordKey = (id: LineId) => `lines:${id}`;
