/**
 * Offline reverse geocoding for the Timeline import: which country (or territory) and which town a point lies in.
 * Uses only data that ships with the app (country shapes and public/data/cities.json); no geocoding service is
 * called, so the coordinates never leave the device.
 */
import type { Geometry, Position } from 'geojson';

export interface GeoPlace { id: string; cca2?: string; geometry: Geometry }
/** [geonamesId, name, ISO2 country, lat, lng, population] */
export type CityRow = [number, string, string, number, number, number];

/** A polygon with its edges sorted into latitude bands, so a point test only looks at the edges at its latitude. */
interface Poly { id: string; bbox: [number, number, number, number]; bands: Map<number, number[]> }
const BAND = 0.25;

function ringsOf(g: Geometry): Position[][][] {
  if (g.type === 'Polygon') return [g.coordinates];
  if (g.type === 'MultiPolygon') return g.coordinates;
  if (g.type === 'GeometryCollection') return g.geometries.flatMap(ringsOf);
  return [];
}

function bandEdges(rings: Position[][]): Map<number, number[]> {
  const bands = new Map<number, number[]>();
  for (const r of rings) {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const xi = r[i][0], yi = r[i][1], xj = r[j][0], yj = r[j][1];
      if (yi === yj) continue;
      for (let b = Math.floor(Math.min(yi, yj) / BAND); b <= Math.floor(Math.max(yi, yj) / BAND); b++) {
        const l = bands.get(b);
        if (l) l.push(xi, yi, xj, yj); else bands.set(b, [xi, yi, xj, yj]);
      }
    }
  }
  return bands;
}

/** Even-odd ray casting over all rings, so holes (Lesotho in South Africa) are handled. */
function inPoly(p: Poly, x: number, y: number): boolean {
  const e = p.bands.get(Math.floor(y / BAND));
  if (!e) return false;
  let inside = false;
  for (let k = 0; k < e.length; k += 4) {
    const xi = e[k], yi = e[k + 1], xj = e[k + 2], yj = e[k + 3];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Grid size (degrees) of the town index, and the largest town radius in degrees of latitude. */
const CG = 0.25;
const MAX_RADIUS_DEG = 30 / 111.2;
const R = 6371;
export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad, dLng = (lng2 - lng1) * toRad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** How far from its centre a point still counts as being in a town: larger for large cities. */
export function cityRadiusKm(pop: number): number {
  return pop >= 2_000_000 ? 30 : pop >= 500_000 ? 18 : pop >= 100_000 ? 12 : pop >= 30_000 ? 8 : 6;
}

export class Geocoder {
  private polys: Poly[] = [];
  private grid = new Map<string, Poly[]>();
  private cityGrid = new Map<string, CityRow[]>();
  private byCc = new Map<string, string>();
  /** Per 0.1° tile: the country when the tile's corners and centre all lie in the same one, so most points need
   * no polygon test at all. Tiles across a border (or the coast) are tested point by point. */
  private tiles = new Map<string, string | null | undefined>();

  /** `places` in order of priority: overseas parts and UK countries before the countries that contain them. */
  constructor(places: GeoPlace[], cities: CityRow[]) {
    for (const p of places) {
      if (p.cca2 && !this.byCc.has(p.cca2)) this.byCc.set(p.cca2, p.id);
      for (const rings of ringsOf(p.geometry)) {
        let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
        for (const [x, y] of rings[0] ?? []) { if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y; }
        if (!Number.isFinite(w)) continue;
        const poly: Poly = { id: p.id, bbox: [w, s, e, n], bands: bandEdges(rings) };
        this.polys.push(poly);
        // index on a 5° grid by bounding box
        for (let gx = Math.floor(w / 5); gx <= Math.floor(e / 5); gx++)
          for (let gy = Math.floor(s / 5); gy <= Math.floor(n / 5); gy++) {
            const k = `${gx},${gy}`;
            const l = this.grid.get(k);
            if (l) l.push(poly); else this.grid.set(k, [poly]);
          }
      }
    }
    for (const c of cities) {
      const k = `${Math.floor(c[3] / CG)},${Math.floor(c[4] / CG)}`;
      const l = this.cityGrid.get(k);
      if (l) l.push(c); else this.cityGrid.set(k, [c]);
    }
  }

  /** Country or territory id at a point, or null at sea / outside the map. */
  placeAt(lat: number, lng: number): string | null {
    const ty = Math.floor(lat * 10), tx = Math.floor(lng * 10);
    const key = `${ty},${tx}`;
    let tile = this.tiles.get(key);
    if (tile === undefined && !this.tiles.has(key)) {
      const y0 = ty / 10, x0 = tx / 10;
      const ids = [[y0, x0], [y0 + 0.1, x0], [y0, x0 + 0.1], [y0 + 0.1, x0 + 0.1], [y0 + 0.05, x0 + 0.05]].map(([a, b]) => this.exactPlace(a, b));
      tile = ids[0] && ids.every((i) => i === ids[0]) ? ids[0] : undefined;
      this.tiles.set(key, tile);
    }
    return tile ?? this.exactPlace(lat, lng);
  }

  private exactPlace(lat: number, lng: number): string | null {
    const cand = this.grid.get(`${Math.floor(lng / 5)},${Math.floor(lat / 5)}`);
    if (cand) for (const p of cand) {
      const [w, s, e, n] = p.bbox;
      if (lng >= w && lng <= e && lat >= s && lat <= n && inPoly(p, lng, lat)) return p.id;
    }
    return null;
  }

  /** The town a point belongs to: the nearest one relative to its size, within its radius. */
  cityAt(lat: number, lng: number): CityRow | null {
    let best: CityRow | null = null, bestScore = 1;
    const cos = Math.max(0.05, Math.cos((lat * Math.PI) / 180));
    const by = Math.floor(lat / CG), bx = Math.floor(lng / CG);
    const ry = Math.ceil(MAX_RADIUS_DEG / CG), rx = Math.min(20, Math.ceil(MAX_RADIUS_DEG / cos / CG));
    for (let dy = -ry; dy <= ry; dy++) for (let dx = -rx; dx <= rx; dx++) {
      for (const c of this.cityGrid.get(`${by + dy},${bx + dx}`) ?? []) {
        // flat-earth distance is accurate enough within 30 km, and much faster than the haversine
        const ky = (c[3] - lat) * 111.2, kx = (c[4] - lng) * 111.2 * cos;
        const score = Math.sqrt(ky * ky + kx * kx) / cityRadiusKm(c[5]);
        if (score < bestScore) { bestScore = score; best = c; }
      }
    }
    return best;
  }

  /** Country of the nearest town within `km`, for points just off the simplified coastline (beaches, boats,
   * small islands). */
  nearbyCountry(lat: number, lng: number, km = 40): string | null {
    let best: CityRow | null = null, bestD = km;
    const cos = Math.max(0.05, Math.cos((lat * Math.PI) / 180));
    const by = Math.floor(lat / CG), bx = Math.floor(lng / CG);
    const ry = Math.ceil(km / 111.2 / CG), rx = Math.min(40, Math.ceil(km / 111.2 / cos / CG));
    for (let dy = -ry; dy <= ry; dy++) for (let dx = -rx; dx <= rx; dx++) {
      for (const c of this.cityGrid.get(`${by + dy},${bx + dx}`) ?? []) {
        const ky = (c[3] - lat) * 111.2, kx = (c[4] - lng) * 111.2 * cos;
        const d = Math.sqrt(ky * ky + kx * kx);
        if (d < bestD) { bestD = d; best = c; }
      }
    }
    return best ? this.cityCountry(best) : null;
  }

  /** Country of a point; near the coast (simplified shapes) falls back on a nearby town's country. */
  countryAt(lat: number, lng: number): string | null {
    const p = this.placeAt(lat, lng);
    if (p) return p;
    const c = this.cityAt(lat, lng);
    return c ? this.cityCountry(c) : this.nearbyCountry(lat, lng);
  }

  /** Country of a town: from the shapes at its centre, else from its ISO code. */
  cityCountry(c: CityRow): string | null {
    return this.placeAt(c[3], c[4]) ?? this.byCc.get(c[2]) ?? null;
  }
}
