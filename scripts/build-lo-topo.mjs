// Derives a low-detail country topology from public/data/countries.topo.json for the first paint of the world map.
// Projecting the detailed borders (~100k points) froze slow phones for seconds; the overview map only needs a
// fraction of that detail, and WorldMap switches to the detailed shapes of the visible countries once you zoom in.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ts from 'topojson-simplify';
import * as tc from 'topojson-client';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/data');
const src = JSON.parse(fs.readFileSync(path.join(OUT, 'countries.topo.json'), 'utf8'));
// Unquantize first so the spherical weights are computed on real lon/lat.
let topo = ts.presimplify(untransform(src), ts.sphericalTriangleArea);
topo = ts.simplify(topo, 1e-6);
for (const arc of topo.arcs) for (const p of arc) p.length = 2;
topo = tc.quantize(topo, 1e4);
const before = src.objects.countries.geometries.length, after = topo.objects.countries.geometries.length;
if (before !== after) throw new Error(`lost countries: ${before} -> ${after}`);
fs.writeFileSync(path.join(OUT, 'countries-lo.topo.json'), JSON.stringify(topo));
const pts = (t) => t.arcs.reduce((a, r) => a + r.length, 0);
console.log('countries-lo topology', pts(src), '->', pts(topo), 'points,', (fs.statSync(path.join(OUT, 'countries-lo.topo.json')).size / 1024).toFixed(0), 'KB');

function untransform(t) {
  if (!t.transform) return t;
  const { scale: [kx, ky], translate: [dx, dy] } = t.transform;
  const arcs = t.arcs.map((arc) => { let x = 0, y = 0; return arc.map(([a, b]) => [(x += a) * kx + dx, (y += b) * ky + dy]); });
  const fix = (g) => (g.type === 'Point' ? { ...g, coordinates: [g.coordinates[0] * kx + dx, g.coordinates[1] * ky + dy] } : g);
  return { ...t, transform: undefined, arcs, objects: Object.fromEntries(Object.entries(t.objects).map(([k, o]) => [k, o.geometries ? { ...o, geometries: o.geometries.map(fix) } : fix(o)])) };
}
