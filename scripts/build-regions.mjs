// Builds the detailed maps of "Provincies en staten" (public/data/regions/<country>.json) and src/data/regionIndex.json.
//   scripts/fetch-regions.sh [raw dir]   downloads the sources
//   node scripts/build-regions.mjs [raw dir]
// Every map is already projected to a flat drawing 1000 units wide, so the phone only has to draw it. It holds the
// regions, the land around the country, lakes, rivers and where the capitals are.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { geoAlbers, geoAlbersUsa, geoAzimuthalEqualArea, geoBounds, geoPath } from 'd3-geo';
import { geoProject } from 'd3-geo-projection';
import * as server from 'topojson-server';
import * as tc from 'topojson-client';
import * as ts from 'topojson-simplify';
import { REGION_COUNTRIES } from './curated/regions.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.resolve(process.argv[2] || path.join(ROOT, 'scripts/raw/regions'));
const OUT = path.join(ROOT, 'public/data/regions');
const W = 1000, PAD = 46;
const read = (f) => JSON.parse(fs.readFileSync(path.join(RAW, f), 'utf8'));
const ne1 = read('ne_10m_admin_1_states_provinces.geojson').features;
const ne0 = read('ne_10m_admin_0_countries.geojson').features;
const lakes = [...read('ne_10m_lakes.geojson').features, ...read('ne_10m_lakes_europe.geojson').features];
const rivers = [...read('ne_10m_rivers_lake_centerlines.geojson').features.filter((f) => f.properties.scalerank <= 7), ...read('ne_10m_rivers_europe.geojson').features.filter((f) => f.properties.scalerank <= 10)];

const polys = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []);
const planar = geoPath();
const ringArea = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[i][0] - r[j][0]) * (r[j][1] + r[i][1]); return a / 2; };
/** GeoJSON files differ in winding order; d3 wants the outside of a polygon clockwise on the globe. */
const rewind = (f) => ({ ...f, geometry: { type: 'MultiPolygon', coordinates: polys(f.geometry).map((p) => p.map((r, i) => ((ringArea(r) > 0) === (i === 0) ? r : r.slice().reverse()))) } });

function sourceFeatures(c) {
  const [kind, a, b] = c.src.split(':');
  const key = {
    'cth-nl': (p) => p.name, gb: (p) => p.shapeName,
    ne: (p) => (a === 'iso' ? p.iso_3166_2 : a === 'uk' ? (p.geonunit === 'England' ? p.region : p.geonunit) : p.region),
  }[kind];
  const list = kind === 'ne' ? ne1.filter((f) => f.properties.adm0_a3 === c.id) : read(kind === 'gb' ? `gb-${a}-${b}.geojson` : 'the-netherlands.geojson').features;
  const keep = c.keep;
  const wanted = new Set(c.rows.map((r) => r.key));
  const out = [];
  for (const f0 of list) {
    const f = rewind(f0);
    let k = key(f0.properties);
    k = c.join?.[k] ?? k;
    if (!wanted.has(k)) { if (!c.drop?.includes(k)) console.log(`  ${c.id}: leaving out ${k}`); continue; }
    // far-away islands would make the rest of the country tiny
    if (keep && k !== c.inset?.key) f.geometry.coordinates = f.geometry.coordinates.filter((p) => { const [x, y] = p[0][0]; return x >= keep[0] && y >= keep[1] && x <= keep[2] && y <= keep[3]; });
    if (f.geometry.coordinates.length) out.push({ type: 'Feature', properties: { k }, geometry: f.geometry });
  }
  for (const k of wanted) if (!out.some((f) => f.properties.k === k)) throw new Error(`${c.id}: no shape for ${k}`);
  return out;
}

/** Topology, simplified to what you can still see when zoomed in: triangles under `min` square units go. */
function shrink(objects, min, q = 1e5) {
  let t = ts.presimplify(server.topology(objects));
  t = ts.simplify(t, min);
  t = ts.filter(t, ts.filterAttachedWeight(t, min * 4));
  return { raw: t, q };
}
const places = new Map();
/** Capitals that GeoNames lists under another name ([lat, lng] when it does not have them at all). */
const PLACE = {
  'Klagenfurt': 'Klagenfurt am Wörthersee', Sion: 'Sitten', 'Łódź': 'Łódź', Durango: 'Victoria de Durango', 'Querétaro': 'Santiago de Querétaro', Pachuca: 'Pachuca de Soto',
  Xalapa: 'Xalapa de Enríquez', 'Tuxtla Gutiérrez': 'Tuxtla', Catamarca: 'San Fernando del Valle de Catamarca', 'Tucumán': 'San Miguel de Tucumán', Mbombela: 'Nelspruit',
  Fukui: 'Fukui-shi', Gifu: 'Gifu-shi', Nara: 'Nara-shi', 'Vitoria-Gasteiz': [42.846, -2.672],
};
function findPlace(cc, names) {
  for (const n0 of names) {
    const n = PLACE[n0] ?? n0;
    if (Array.isArray(n)) return [[0, n0, cc, ...n, 0]];
    const first = n.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/^'s-/, 's').replace(/^Ł/, 'L')[0].toLowerCase();
    if (!places.has(first)) { const f = path.join(ROOT, 'public/data/places', `${first}.json`); places.set(first, fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : []); }
    const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').replace(/[’'.]/g, '').toLowerCase();
    const hit = places.get(first).filter((r) => r[2] === cc && norm(r[1]) === norm(n)).sort((x, y) => y[5] - x[5]);
    if (hit.length) return hit;
  }
  return [];
}

fs.mkdirSync(OUT, { recursive: true });
const index = [];
for (const c of REGION_COUNTRIES) {
  const feats = sourceFeatures(c);
  const main = { type: 'FeatureCollection', features: feats.filter((f) => f.properties.k !== c.inset?.key) };
  let proj, H;
  if (c.projection === 'albersUsa') proj = geoAlbersUsa();
  else { const [[w, s], [e, n]] = geoBounds(main); proj = geoAzimuthalEqualArea().rotate([-(w + e) / 2, -(s + n) / 2]); }
  proj.precision?.(0.05);
  proj.fitWidth(W - 2 * PAD, main);
  const b = geoPath(proj).bounds(main);
  const tr = proj.translate();
  proj.translate([tr[0] - b[0][0] + PAD, tr[1] - b[0][1] + PAD]);
  H = Math.ceil(b[1][1] - b[0][1] + 2 * PAD);
  const insets = [];
  let project = (o) => geoProject(o, proj);
  if (c.projection === 'albersUsa') {
    const k = proj.scale(), [x, y] = proj.translate();
    insets.push([x - 0.425 * k, y + 0.12 * k, 0.211 * k, 0.114 * k], [x - 0.214 * k, y + 0.166 * k, 0.099 * k, 0.068 * k]);
    H = Math.max(H, Math.ceil(y + 0.234 * k + 12));
  }
  let flat = main.features.map((f) => project(f));
  let insetProj = null;
  if (c.inset) {
    const f = feats.filter((x) => x.properties.k === c.inset.key);
    const fc = { type: 'FeatureCollection', features: f };
    const iw = 250, ih = 130;
    const [[w, s], [e, n]] = geoBounds(fc);
    if (c.inset.corner === 'bl') H += 40;
    const x = 14, y = c.inset.corner === 'tl' ? 14 : H - ih - 14;
    insetProj = geoAzimuthalEqualArea().rotate([-(w + e) / 2, -(s + n) / 2]).fitExtent([[x + 12, y + 12], [x + iw - 12, y + ih - 12]], fc);
    flat.push(...f.map((g) => geoProject(g, insetProj)));
    insets.push([x, y, iw, ih]);
  }
  const unit = 0.6;
  const regions = { type: 'FeatureCollection', features: flat };
  const { raw } = shrink({ regions }, unit);
  const geoms = raw.objects.regions.geometries;
  raw.objects.regions.geometries = c.rows.map((r) => {
    const g = tc.mergeArcs(raw, geoms.filter((x) => x.properties.k === r.key));
    return { ...g, id: r.key };
  });
  // the land, lakes and rivers around it, cut off at the edge of the drawing (with some room to pan)
  // also enough to fill a screen that is wider or taller than the country
  const MX = Math.max(160, (1.8 * H - W) / 2), MY = Math.max(160, (1.5 * W - H) / 2);
  // the United States without its insets, so the land around it carries on
  const around0 = c.projection === 'albersUsa' ? geoAlbers().scale(proj.scale()).translate(proj.translate()) : proj;
  around0.clipExtent([[-MX, -MY], [W + MX, H + MY]]);
  const clean = (o) => geoProject({ type: 'FeatureCollection', features: o }, around0).features.filter((f) => f.geometry && (f.geometry.coordinates?.length));
  const near = (f) => { const [[x0, y0], [x1, y1]] = planar.bounds(f); return x1 > -MX && y1 > -MY && x0 < W + MX && y0 < H + MY; };
  const around = clean(ne0.filter((f) => f.properties.ADM0_A3 !== c.id).map(rewind)).filter(near).map((f) => ({ ...f, properties: {} }));
  const big = (f, n) => Math.abs(planar.area(f)) > n;
  // nothing of the surroundings inside an inset
  const inInset = (f) => { const [[x0, y0], [x1, y1]] = planar.bounds(f); return insets.some(([x, y, w, h]) => x1 > x && y1 > y && x0 < x + w && y0 < y + h); };
  const water = clean(lakes.map(rewind)).filter((f) => near(f) && big(f, 14) && !inInset(f)).map((f) => ({ ...f, properties: {} }));
  const flow = clean(rivers.filter((f) => f.geometry && f.properties.featurecla !== 'Lake Centerline')).filter((f) => near(f) && planar.measure(f) > 25 && !inInset(f)).map((f) => ({ ...f, properties: { r: f.properties.scalerank } }));
  const layer = (features, min) => tc.quantize(ts.simplify(ts.presimplify(server.topology({ o: { type: 'FeatureCollection', features } })), min), 1e4);
  const dOf = (features, min) => (features.length ? geoPath().digits(1)(tc.feature(layer(features, min), 'o')) || '' : '');
  const shapeById = new Map(tc.feature(raw, raw.objects.regions).features.map((f) => [f.id, f]));
  const rowsOut = c.rows.map((r) => {
    const shape = shapeById.get(r.key);
    const p = r.key === c.inset?.key ? insetProj : proj;
    let at;
    if (r.cap) {
      const split = (s) => s.split(/ en | and /);
      const hits = findPlace(c.cc, [...split(r.cap.en), ...split(r.cap.nl), `${split(r.cap.en)[0]} de ${r.en}`]);
      const inBox = (xy) => { const [[x0, y0], [x1, y1]] = planar.bounds(shape); return xy && xy[0] >= x0 - 3 && xy[0] <= x1 + 3 && xy[1] >= y0 - 3 && xy[1] <= y1 + 3; };
      const xy = hits.map((h) => p([h[4], h[3]])).find(inBox);
      if (xy) at = xy.map((v) => Math.round(v * 10) / 10);
      else console.log(`  ${c.id}: no place found for ${r.cap.en} (${r.en})`);
    }
    const parts = polys(shape.geometry).map((coordinates) => ({ type: 'Polygon', coordinates })).sort((a, b) => Math.abs(planar.area(b)) - Math.abs(planar.area(a)));
    const r0 = (v) => Math.round(v);
    return { b: planar.bounds(shape).flat().map(r0), m: planar.bounds(parts[0]).flat().map(r0), p: planar.centroid(parts[0]).map(r0), id: r.key, nl: r.nl, en: r.en, ...(r.cap ? { cap: r.cap, ...(at ? { at } : {}) } : {}), ...(r.alt.length ? { alt: r.alt } : {}), d: geoPath().digits(1)(shape) };
  });
  const data = { id: c.id, w: W, h: H, regions: rowsOut, land: dOf(around, 3), lakes: dOf(water, 1.5), rivers: dOf(flow, 2), insets: insets.map((i) => i.map(Math.round)) };
  const file = path.join(OUT, `${c.id}.json`);
  fs.writeFileSync(file, JSON.stringify(data));
  const asked = rowsOut.filter((r) => r.cap && r.cap.nl !== r.nl && r.cap.en !== r.en).length;
  index.push({ id: c.id, kind: c.kind, n: rowsOut.length, caps: asked });
  console.log(c.id, rowsOut.length, 'regions', asked, 'capitals', `${W}x${H}`, (fs.statSync(file).size / 1024).toFixed(0), 'KB');
}
fs.writeFileSync(path.join(ROOT, 'src/data/regionIndex.json'), JSON.stringify(index, null, 1) + '\n');
