import type { Feature, Geometry, Position } from 'geojson';
import { geoArea, geoCentroid, geoDistance } from 'd3-geo';
import type { ClimateGrid } from '@/data/atlas';
import { koppenColor } from '@/lib/geo';
import { lerpColor } from '@/lib/mapUtil';

const DEG = 180 / Math.PI;

/** Canvas does not know CSS variables: turns `var(--x)` and `color-mix(in srgb, A p%, B)` into a plain colour. */
export function resolveColor(color: string, cssVar: (name: string) => string): string {
  const flat = color.replace(/var\((--[\w-]+)\)/g, (_, n: string) => cssVar(n));
  const mix = /^color-mix\(in srgb, (#[0-9a-f]{6}) (\d+)%, (#[0-9a-f]{6})\)$/i.exec(flat);
  return mix ? lerpColor(mix[3], mix[1], Number(mix[2]) / 100) : flat;
}

/** Centre and radius (degrees) of the cap around a shape, to skip shapes on the far side of the globe. */
export interface Cap { c: [number, number]; r: number }
export function capOf(shape: Feature | Geometry): Cap {
  const c = geoCentroid(shape) as [number, number];
  let r = 0;
  const walk = (a: unknown): void => {
    if (!Array.isArray(a)) return;
    if (typeof a[0] === 'number') r = Math.max(r, geoDistance(c, a as [number, number]) * DEG);
    else a.forEach(walk);
  };
  walk((('geometry' in shape ? shape.geometry : shape) as { coordinates?: unknown }).coordinates);
  return { c, r };
}

/** A light copy of a river, lake or region (every 4th point) for drawing while the globe moves. */
export function thinned(f: Feature): Feature {
  const thin = (line: Position[]) => (line.length <= 16 ? line : line.filter((_, i) => i % 4 === 0 || i === line.length - 1));
  const rings = (p: Position[][]) => {
    const t = p.map(thin);
    // leaving out points can turn a tiny ring inside out, which would fill the whole globe
    return geoArea({ type: 'Polygon', coordinates: t }) < 2 * Math.PI ? t : p;
  };
  const g = f.geometry;
  if (g.type === 'LineString') return { ...f, geometry: { ...g, coordinates: thin(g.coordinates) } };
  if (g.type === 'MultiLineString') return { ...f, geometry: { ...g, coordinates: g.coordinates.map(thin) } };
  if (g.type === 'Polygon') return { ...f, geometry: { ...g, coordinates: rings(g.coordinates) } };
  if (g.type === 'MultiPolygon') return { ...f, geometry: { ...g, coordinates: g.coordinates.map(rings) } };
  return f;
}

export interface ClimateRaster { cls: Uint8Array; rgb: [number, number, number][] }
/** The Köppen grid as a 360×180 lookup table (0 = no data, otherwise class + 1). */
export function climateRaster(grid: ClimateGrid): ClimateRaster {
  const cls = new Uint8Array(360 * 180);
  const { cells, classes } = grid;
  for (let i = 0; i < cells.length; i += 3) {
    const row = cells[i + 1] + 90;
    if (row >= 0 && row < 180) cls[row * 360 + ((cells[i] + 180 + 360) % 360)] = cells[i + 2] + 1;
  }
  const rgb = classes.map((k) => {
    const n = parseInt(koppenColor(k).slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as [number, number, number];
  });
  return { cls, rgb };
}

/** Paints the climate zones on a globe (orthographic) by looking up the place under every pixel. */
export function paintClimate(img: ImageData, raster: ClimateRaster, cx: number, cy: number, r: number, center: [number, number]) {
  const { data, width, height } = img;
  const sin0 = Math.sin(center[1] / DEG), cos0 = Math.cos(center[1] / DEG);
  for (let py = 0; py < height; py++) {
    const y = (cy - py - 0.5) / r;
    for (let px = 0; px < width; px++) {
      const x = (px + 0.5 - cx) / r;
      const z2 = 1 - x * x - y * y;
      if (z2 <= 0) continue;
      const z = Math.sqrt(z2);
      const lat = Math.asin(Math.max(-1, Math.min(1, z * sin0 + y * cos0))) * DEG;
      const lng = center[0] + Math.atan2(x, z * cos0 - y * sin0) * DEG;
      const col = ((Math.floor(lng + 180) % 360) + 360) % 360;
      const k = raster.cls[Math.min(179, Math.floor(lat + 90)) * 360 + col];
      if (!k) continue;
      const c = raster.rgb[k - 1], i = (py * width + px) * 4;
      data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 235;
    }
  }
}
