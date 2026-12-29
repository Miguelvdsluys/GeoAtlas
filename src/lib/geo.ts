import { geoContains, geoDistance } from 'd3-geo';
import type { Geometry, Position } from 'geojson';
import type { Country } from '@/data/types';

export const EARTH_RADIUS_KM = 6371.0088;

/** Great-circle distance in km between [lng, lat] points. */
export function distanceKm(a: [number, number], b: [number, number]): number {
  return geoDistance(a, b) * EARTH_RADIUS_KM;
}

/** Initial bearing in degrees from a to b ([lng, lat]). */
export function bearing(a: [number, number], b: [number, number]): number {
  const toR = Math.PI / 180;
  const [l1, p1] = [a[0] * toR, a[1] * toR];
  const [l2, p2] = [b[0] * toR, b[1] * toR];
  const y = Math.sin(l2 - l1) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(l2 - l1);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export type Compass = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';
export function compass(deg: number): Compass {
  return (['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as Compass[])[Math.round(deg / 45) % 8];
}

function positions(g: Geometry): Position[] {
  const out: Position[] = [];
  const walk = (c: unknown): void => {
    if (Array.isArray(c) && typeof c[0] === 'number') out.push(c as Position);
    else if (Array.isArray(c)) c.forEach(walk);
  };
  if (g.type === 'GeometryCollection') g.geometries.forEach((x) => out.push(...positions(x)));
  else walk((g as { coordinates: unknown }).coordinates);
  return out;
}

/** Distance in km from a point to a geometry (0 when inside a polygon). Uses vertices + segment sampling. */
export function distanceToGeometry(p: [number, number], g: Geometry): number {
  return nearestPointToGeometry(p, g).km;
}

export function nearestPointToGeometry(p: [number, number], g: Geometry) {
  if ((g.type === 'Polygon' || g.type === 'MultiPolygon') && geoContains({ type: 'Feature', geometry: g, properties: {} }, p)) return { km: 0, point: p };
  if (g.type === 'Point') return { km: distanceKm(p, g.coordinates as [number, number]), point: g.coordinates as [number, number] };
  let point = p;
  let best = Infinity;
  const pts = positions(g);
  // a degree of latitude is over 111 km: points further north or south than the best so far need no exact distance
  const far = (lat: number) => Math.abs(lat - p[1]) * 111 > best;
  for (let i = 0; i < pts.length; i++) {
    const d = far(pts[i][1]) ? Infinity : distanceKm(p, pts[i] as [number, number]);
    if (d < best) { best = d; point = pts[i] as [number, number]; }
    // sample midpoint of segments for long edges
    if (i > 0) {
      const a = pts[i - 1], b = pts[i];
      if (Math.abs(a[0] - b[0]) < 30) {
        const m: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const dm = far(m[1]) ? Infinity : distanceKm(p, m);
        if (dm < best) { best = dm; point = m; }
      }
    }
  }
  return { km: best, point };
}

/** Breadth-first shortest path over land borders. Returns list of ids incl. start & end, or null. */
export function shortestBorderPath(from: string, to: string, borders: (id: string) => string[], allowed?: Set<string>): string[] | null {
  if (from === to) return [from];
  const prev = new Map<string, string | null>([[from, null]]);
  const queue = [from];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const n of borders(cur)) {
      if (prev.has(n) || (allowed && !allowed.has(n))) continue;
      prev.set(n, cur);
      if (n === to) {
        const path = [to];
        let p: string | null = cur;
        while (p) { path.unshift(p); p = prev.get(p) ?? null; }
        return path;
      }
      queue.push(n);
    }
  }
  return null;
}

/** Validate that a route of country ids is connected by land borders, starting/ending correctly. */
export function validateRoute(route: string[], from: string, to: string, borders: (id: string) => string[]): { valid: boolean; brokenAt: number | null } {
  if (route[0] !== from) return { valid: false, brokenAt: 0 };
  for (let i = 1; i < route.length; i++) {
    if (!borders(route[i - 1]).includes(route[i])) return { valid: false, brokenAt: i };
  }
  return { valid: route[route.length - 1] === to, brokenAt: null };
}

/** Sub-solar point for a date: [lng, lat]. NOAA approximation (±0.1°). */
export function subsolarPoint(date: Date): [number, number] {
  const rad = Math.PI / 180;
  const jd = date.getTime() / 86400000 + 2440587.5;
  const n = jd - 2451545.0;
  const L = (280.46 + 0.9856474 * n) % 360;
  const g = ((357.528 + 0.9856003 * n) % 360) * rad;
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
  const eps = (23.439 - 0.0000004 * n) * rad;
  const decl = Math.asin(Math.sin(eps) * Math.sin(lambda)) / rad;
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda)) / rad;
  const gmst = (280.46061837 + 360.98564736629 * n) % 360;
  let lng = ra - gmst;
  lng = ((lng + 540) % 360) - 180;
  return [lng, decl];
}

/** UTC offset in minutes of an IANA zone right now. */
export function zoneOffsetMinutes(zone: string, date = new Date()): number | null {
  try {
    const dtf = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const parts = Object.fromEntries(dtf.formatToParts(date).map((p) => [p.type, p.value]));
    const asUTC = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
    return Math.round((asUTC - date.getTime()) / 60000);
  } catch {
    return null;
  }
}

export function formatOffset(min: number): string {
  const sign = min >= 0 ? '+' : '−';
  const a = Math.abs(min);
  const h = Math.floor(a / 60), m = a % 60;
  return `UTC${sign}${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export const KOPPEN_GROUP_COLORS: Record<string, string> = {
  Af: '#0b5d3b', Am: '#1f7a4d', Aw: '#4f9d5c', As: '#69ab62',
  BWh: '#e3b25b', BWk: '#d8c18b', BSh: '#c99a4b', BSk: '#d4b984',
  Csa: '#a6c05c', Csb: '#8db55a', Csc: '#7aa758', Cwa: '#6fb39a', Cwb: '#5ea58b', Cwc: '#4f977d', Cfa: '#7cc39a', Cfb: '#5daf83', Cfc: '#469b70',
  Dsa: '#8a7fb8', Dsb: '#7c72ad', Dsc: '#6e66a2', Dsd: '#615a96', Dwa: '#6b8fc7', Dwb: '#5e83bd', Dwc: '#5277b3', Dwd: '#466ba8',
  Dfa: '#5aa0c8', Dfb: '#4a92bd', Dfc: '#3a83b0', Dfd: '#2c75a3',
  ET: '#a9b8c4', EF: '#e6ecf1',
};
export function koppenColor(k: string): string { return KOPPEN_GROUP_COLORS[k] ?? '#999'; }


/** Dominant Köppen main group of a country. */
export function mainClimateGroup(c: Country): 'A' | 'B' | 'C' | 'D' | 'E' | null {
  if (!c.climate.length) return null;
  const sums: Record<string, number> = {};
  for (const { k, p } of c.climate) sums[k[0]] = (sums[k[0]] || 0) + p;
  return Object.entries(sums).sort((a, b) => b[1] - a[1])[0][0] as 'A' | 'B' | 'C' | 'D' | 'E';
}

/** Hemisphere description for a country (based on its bounding box). */
export function hemispheres(c: Country): { ns: 'N' | 'S' | 'both'; ew: 'E' | 'W' | 'both' } {
  const [[w, s], [e, n]] = c.bounds;
  const ns = s >= 0 ? 'N' : n <= 0 ? 'S' : 'both';
  const crosses = w > e; // crosses antimeridian
  const ew = crosses ? 'both' : w >= 0 ? 'E' : e <= 0 ? 'W' : 'both';
  return { ns, ew };
}
