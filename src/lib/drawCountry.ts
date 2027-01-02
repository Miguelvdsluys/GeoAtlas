/**
 * "Teken het land": draw the outline of a country from memory. A drawing is compared on shape alone: where you draw
 * it and how big makes no difference, but which way is up does. Both shapes are made equally large, laid on top of
 * each other, and compared on a grid.
 */
import { geoAzimuthalEqualArea, geoCentroid, type GeoProjection } from 'd3-geo';
import * as d3gp from 'd3-geo-projection';
import type { MultiPolygon, Polygon } from 'geojson';
import type { AtlasData, Country } from '@/data/types';
import { focusGeometry } from '@/lib/mapUtil';
import { fame } from '@/lib/quiz/engine';
import { seeded, shuffle } from '@/lib/random';

// missing in @types/d3-geo-projection
const geoProject = (d3gp as unknown as { geoProject: (o: object, p: GeoProjection) => object }).geoProject;

export type Pt = [number, number];
/** One or more closed outlines (islands are drawn apart). */
export type Outline = Pt[][];

export type DrawLevel = 'easy' | 'medium' | 'hard';
export const DRAW_LEVELS: DrawLevel[] = ['easy', 'medium', 'hard'];
export const DRAW_ROUND = 5;
/** Shapes almost everybody has seen. */
const FAMOUS = ['ITA', 'FRA', 'ESP', 'PRT', 'GBR', 'NLD', 'BEL', 'IRL', 'NOR', 'SWE', 'FIN', 'DEU', 'POL', 'TUR', 'GRC', 'ISL', 'USA', 'CAN', 'MEX', 'CUB', 'BRA', 'ARG', 'CHL', 'AUS', 'NZL', 'IND', 'CHN', 'JPN', 'THA', 'VNM', 'EGY', 'ZAF', 'MDG', 'SAU'];

const area = (r: Pt[]) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(a / 2); };
const total = (o: Outline) => o.reduce((n, r) => n + area(r), 0);

/** The outline of a country on a flat map around its middle: its largest parts, without the smallest islands. */
export function countryOutline(atlas: AtlasData, id: string): Outline {
  const shape = atlas.shapeById.get(id);
  if (!shape) return [];
  const geo = focusGeometry(shape);
  const [lng, lat] = geoCentroid(geo);
  const flat = geoProject(geo, geoAzimuthalEqualArea().rotate([-lng, -lat]).scale(1000).translate([0, 0])) as unknown as { geometry: Polygon | MultiPolygon };
  const g = flat.geometry;
  const rings = (g.type === 'Polygon' ? [g.coordinates[0]] : g.coordinates.map((p) => p[0])) as Pt[][];
  const sorted = rings.sort((a, b) => area(b) - area(a));
  const all = total(sorted);
  return sorted.filter((r, i) => i === 0 || area(r) >= all * 0.03);
}

/** Moves and scales an outline so that its middle is at 0,0 and its area is 1. */
export function normalise(o: Outline): Outline {
  const rings = o.filter((r) => r.length >= 3);
  let a = 0, cx = 0, cy = 0;
  for (const r of rings) {
    let s = 0, x = 0, y = 0;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const f = r[j][0] * r[i][1] - r[i][0] * r[j][1]; s += f; x += (r[j][0] + r[i][0]) * f; y += (r[j][1] + r[i][1]) * f; }
    if (!s) continue;
    const w = Math.abs(s / 2);
    a += w; cx += (x / (3 * s)) * w; cy += (y / (3 * s)) * w;
  }
  if (!a) return [];
  const k = 1 / Math.sqrt(a);
  return rings.map((r) => r.map(([x, y]): Pt => [(x - cx / a) * k, (y - cy / a) * k]));
}

const CELL = 0.035;
/** The cells an outline covers. Overlapping parts count once. */
function cells(o: Outline): Set<number> {
  const out = new Set<number>();
  for (const r of o) {
    let y0 = Infinity, y1 = -Infinity;
    for (const [, y] of r) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    for (let row = Math.floor(y0 / CELL); row <= Math.ceil(y1 / CELL); row++) {
      const y = (row + 0.5) * CELL;
      const xs: number[] = [];
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y)) xs.push(r[i][0] + ((y - r[i][1]) / (r[j][1] - r[i][1])) * (r[j][0] - r[i][0]));
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) for (let c = Math.ceil(xs[i] / CELL - 0.5); (c + 0.5) * CELL < xs[i + 1]; c++) out.add((row + 2000) * 5000 + c + 2000);
    }
  }
  return out;
}
/** Shared area divided by the area of both together, 0 to 1. */
export function overlap(a: Outline, b: Outline): number {
  const A = cells(a), B = cells(b);
  let both = 0;
  for (const c of A) if (B.has(c)) both++;
  const either = A.size + B.size - both;
  return either ? both / either : 0;
}

const shift = (o: Outline, dx: number, dy: number): Outline => o.map((r) => r.map(([x, y]): Pt => [x + dx, y + dy]));
/**
 * The overlap that counts as 100%. Nobody draws a country perfectly, and a long, thin country (Chile) hardly overlaps
 * any more when you are off by a little: so it depends on how much the shape suffers from a small shift.
 */
const ceiling = (real: Outline) => 0.98 * Math.min(1, Math.min(overlap(real, shift(real, 0.08, 0)), overlap(real, shift(real, 0, 0.08))) / 0.84);
/** Any blob covers about half of a country, so the score starts a little above that. */
const FLOOR = 0.59;
function grade(mine: Outline, real: Outline): number {
  const top = ceiling(real);
  return (overlap(mine, real) - FLOOR * top) / (top - FLOOR * top);
}
/** How much a drawing looks like the country (0 to 1). Leaving out the islands is fine, drawing them too. */
export function drawScore(drawing: Outline, real: Outline): number {
  const mine = drawing.filter((r) => r.length >= 3).sort((a, b) => area(b) - area(a));
  if (!mine.length || !real.length || !total(mine)) return 0;
  return Math.max(0, Math.min(1, Math.max(grade(normalise(mine), normalise(real)), grade(normalise(mine.slice(0, 1)), normalise(real.slice(0, 1))))));
}
export const drawStars = (score: number) => (score >= 0.85 ? 3 : score >= 0.65 ? 2 : score >= 0.4 ? 1 : 0);
export const drawXp = (score: number) => Math.round(score * 15) + (score >= 0.85 ? 5 : 0);

/** Countries you can draw at a level: not too small, and mostly one piece. */
export function drawPool(atlas: AtlasData, level: DrawLevel): Country[] {
  if (level === 'easy') return FAMOUS.map((id) => atlas.byId.get(id)!).filter(Boolean);
  const rest = atlas.playable.filter((c) => (c.area ?? 0) >= 5000 && atlas.shapeById.has(c.id) && !FAMOUS.includes(c.id) && mainShare(atlas, c.id) >= 0.6)
    .sort((a, b) => fame(b) - fame(a) || a.id.localeCompare(b.id));
  return level === 'medium' ? rest.slice(0, 50) : rest.slice(50);
}
function mainShare(atlas: AtlasData, id: string) { const o = countryOutline(atlas, id); return o.length ? area(o[0]) / total(o) : 0; }

export function drawRound(atlas: AtlasData, seed: string, level: DrawLevel, avoid: string[] = []): string[] {
  const pool = drawPool(atlas, level).map((c) => c.id);
  const fresh = pool.filter((id) => !avoid.includes(id));
  return shuffle(fresh.length >= DRAW_ROUND ? fresh : pool, seeded(`draw:${seed}`)).slice(0, DRAW_ROUND);
}
const RECENT = 'geoatlas-recent-drawn';
export function recentDrawn(): string[] { try { const l = JSON.parse(localStorage.getItem(RECENT) || '[]') as unknown; return Array.isArray(l) ? l.filter((x): x is string => typeof x === 'string') : []; } catch { return []; } }
export function rememberDrawn(id: string) { try { localStorage.setItem(RECENT, JSON.stringify([id, ...recentDrawn().filter((x) => x !== id)].slice(0, 20))); } catch { /* ignore */ } }

/** Leaves out points that lie almost on the line between their neighbours, until at most `max` are left. */
export function simplifyRing(r: Pt[], max: number): Pt[] {
  const out = r.slice();
  const weight = (i: number) => { const a = out[(i + out.length - 1) % out.length], b = out[i], c = out[(i + 1) % out.length]; return Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])); };
  while (out.length > Math.max(3, max)) {
    let low = 0, best = Infinity;
    for (let i = 0; i < out.length; i++) { const w = weight(i); if (w < best) { best = w; low = i; } }
    out.splice(low, 1);
  }
  return out;
}

// ---- a drawing in a link, for a friend to guess ---------------------------------------------------------------
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const GRID = 511;
/** The country is lightly scrambled, so you don't read the answer in the link by accident. */
const scramble = (id: string, by: number) => [...id].map((ch, i) => String.fromCharCode(((ch.charCodeAt(0) - 65 + by * (7 + i) + 260) % 26) + 65)).join('');

export function encodeDrawing(id: string, o: Outline): string {
  const rings = o.filter((r) => r.length >= 3).sort((a, b) => area(b) - area(a)).slice(0, 6);
  const pts = rings.flat();
  const x0 = Math.min(...pts.map((p) => p[0])), y0 = Math.min(...pts.map((p) => p[1]));
  const size = Math.max(Math.max(...pts.map((p) => p[0])) - x0, Math.max(...pts.map((p) => p[1])) - y0) || 1;
  return `1${scramble(id, 1)}${rings.map((r, i) => simplifyRing(r, i ? 14 : 70).map(([x, y]) => {
    const n = Math.round(((x - x0) / size) * GRID) * 512 + Math.round(((y - y0) / size) * GRID);
    return ABC[n >> 12] + ABC[(n >> 6) & 63] + ABC[n & 63];
  }).join('')).join('.')}`;
}
export function decodeDrawing(atlas: AtlasData, code: string | null): { id: string; drawing: Outline } | null {
  if (!code || !/^1[A-Z]{3}[\w.-]+$/.test(code) || code.length > 1200) return null;
  const id = scramble(code.slice(1, 4), -1);
  if (!atlas.playable.some((c) => c.id === id) || !atlas.shapeById.has(id)) return null;
  const drawing = code.slice(4).split('.').map((s) => (s.match(/.{3}/g) ?? []).map((w): Pt => {
    const n = [...w].reduce((v, ch) => v * 64 + ABC.indexOf(ch), 0);
    return [(n >> 9) & 511, n & 511];
  })).filter((r) => r.length >= 3);
  return drawing.length && total(drawing) > 0 ? { id, drawing } : null;
}
