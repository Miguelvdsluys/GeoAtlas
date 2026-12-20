/**
 * "Recht door de aarde": the antipode of a place (the point exactly on the other side of the earth), what lies there,
 * and the nearest city to it.
 */
import { geoBounds, geoContains } from 'd3-geo';
import type { AtlasData, Country } from '@/data/types';
import { distanceKm } from '@/lib/geo';

export type LngLat = [number, number];

export function antipode([lng, lat]: LngLat): LngLat {
  return [lng > 0 ? lng - 180 : lng + 180, -lat];
}

const boxes = new WeakMap<AtlasData, { id: string; b: [[number, number], [number, number]] }[]>();
function inBox(b: [[number, number], [number, number]], [lng, lat]: LngLat): boolean {
  const [[x0, y0], [x1, y1]] = b;
  if (lat < y0 || lat > y1) return false;
  return x0 <= x1 ? lng >= x0 && lng <= x1 : lng >= x0 || lng <= x1;
}

/** The country or territory at a point, or null at sea. */
export function countryAt(atlas: AtlasData, p: LngLat): Country | null {
  let list = boxes.get(atlas);
  if (!list) { list = atlas.shapes.map((s) => ({ id: s.id, b: geoBounds(s) as [[number, number], [number, number]] })); boxes.set(atlas, list); }
  for (const { id, b } of list) {
    if (!inBox(b, p)) continue;
    const s = atlas.shapeById.get(id);
    if (s && geoContains(s, p)) return atlas.byId.get(id) ?? null;
  }
  return null;
}

export type Ocean = 'arctic' | 'southern' | 'indian' | 'pacific' | 'atlantic';
/** Rough ocean for a point at sea (good enough for "somewhere in the ..."). */
export function oceanAt([lng, lat]: LngLat): Ocean {
  if (lat <= -60) return 'southern';
  if (lat >= 66) return 'arctic';
  if (lat < 30 && ((lng >= 20 && lng <= 105) || (lng > 105 && lng < 147 && lat < -10))) return 'indian';
  if (lng >= 105 || lng < -100 || (lng < -83 && lat < 20) || (lng < -70 && lat < 8)) return 'pacific';
  return 'atlantic';
}

export interface NearCity { name: string; nl?: string; country: Country; km: number }
/** The nearest city in the atlas (the larger cities and capitals of every country). */
export function nearestCity(atlas: AtlasData, p: LngLat): NearCity | null {
  let best: NearCity | null = null;
  for (const c of atlas.countries) {
    for (const ci of c.cities) {
      const km = distanceKm(p, [ci.lng, ci.lat]);
      if (!best || km < best.km) best = { name: ci.name, nl: ci.nl, country: c, km };
    }
  }
  return best;
}

export interface AntipodeInfo { from: LngLat; to: LngLat; country: Country | null; ocean: Ocean | null; near: NearCity | null }
export function antipodeInfo(atlas: AtlasData, from: LngLat): AntipodeInfo {
  const to = antipode(from);
  const country = countryAt(atlas, to);
  return { from, to, country, ocean: country ? null : oceanAt(to), near: nearestCity(atlas, to) };
}
