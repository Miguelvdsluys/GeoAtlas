#!/usr/bin/env node
/**
 * GeoAtlas data pipeline.
 *
 * Builds the central geographic database used by every part of the app from real,
 * openly licensed sources:
 *   - Natural Earth 1:10m admin-0 boundaries (via `world-atlas`)             – public domain
 *   - Natural Earth 1:50m rivers, lakes, regions, marine areas, peaks, cities – public domain
 *   - mledoze/countries (`world-countries`) – names, capitals, borders, area  – ODbL
 *   - World Bank WDI population (SP.POP.TOTL) via datasets/population        – CC BY 4.0
 *   - Köppen–Geiger 0.5° grid (`koppen-climate-lookup`)                       – MIT
 *   - IANA time zones (`countries-and-timezones`)                             – MIT
 *   - Flag SVGs (`flag-icons`)                                                 – MIT
 *
 * Usage: node scripts/build-data.mjs <raw-dir>
 *   <raw-dir> must contain the Natural Earth GeoJSON files and population.csv
 *   (see scripts/fetch-raw.sh).
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import * as topoClient from 'topojson-client';
import * as topoServer from 'topojson-server';
import * as topoSimplify from 'topojson-simplify';
import { geoArea, geoCentroid, geoBounds, geoDistance } from 'd3-geo';
import sharp from 'sharp';
import { HIGHEST_POINTS } from './curated/highest-points.mjs';
import { CAPITAL_NL, CAPITAL_ALT, RIVER_NL, RIVER_CANON, RIVER_LENGTHS } from './curated/names-nl.mjs';
import { LANDMARKS } from './curated/landmarks.mjs';
import { applyCountryFixes } from './curated/country-fixes.mjs';
import { CITY_POPULATION, CITY_RENAMES, CITY_NL } from './curated/city-population.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const RAW = path.resolve(process.argv[2] || path.join(ROOT, 'scripts/raw'));
const OUT = path.join(ROOT, 'public/data');
const FLAG_OUT = path.join(ROOT, 'public/flags');
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(FLAG_OUT, { recursive: true });

const readJSON = (f) => JSON.parse(fs.readFileSync(path.join(RAW, f), 'utf8'));
const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const clean = (s) => (s || '').replace(/\s+whoop whoop/gi, '').replace(/\s+/g, ' ').trim();
const log = (...a) => console.log('[data]', ...a);

// ---------------------------------------------------------------------------
// 1. Country metadata
// ---------------------------------------------------------------------------
const WC = require('world-countries').map((c) => ({ ...c }));
for (const c of WC) {
  if (c.cca3 === 'UNK') c.cca3 = 'XKX';
  c.borders = (c.borders || []).map((b) => (b === 'UNK' ? 'XKX' : b));
}
const wcById = new Map(WC.map((c) => [c.cca3, c]));
const wcByNum = new Map(WC.filter((c) => c.ccn3).map((c) => [c.ccn3, c]));
const wcByA2 = new Map(WC.map((c) => [c.cca2, c]));

const OBSERVERS = new Set(['VAT', 'PSE']);
const PARTIAL = new Set(['XKX', 'TWN']);
function statusOf(c) {
  if (OBSERVERS.has(c.cca3)) return 'observer';
  if (PARTIAL.has(c.cca3)) return 'partial';
  if (c.unMember) return 'un';
  return 'territory';
}

function continentOf(c) {
  switch (c.region) {
    case 'Europe': return 'europe';
    case 'Asia': return 'asia';
    case 'Africa': return 'africa';
    case 'Oceania': return 'oceania';
    case 'Antarctic': return 'antarctica';
    case 'Americas': return c.subregion === 'South America' ? 'south-america' : 'north-america';
    default: return 'other';
  }
}

// ---------------------------------------------------------------------------
// 2. Country geometry (Natural Earth 10m → simplified TopoJSON)
// ---------------------------------------------------------------------------
const atlas = require('world-atlas/countries-10m.json');
const MERGE_INTO = { Somaliland: 'SOM', 'N. Cyprus': 'CYP', 'Cyprus U.N. Buffer Zone': 'CYP', Baikonur: 'KAZ', 'USNB Guantanamo Bay': 'CUB', Kosovo: 'XKX' };
const DROP = new Set(['Spratly Is.', 'Bajo Nuevo Bank', 'Serranilla Bank', 'Scarborough Reef', 'Coral Sea Is.', 'Clipperton I.']);
const SPECIAL = { 'Siachen Glacier': 'Z-SIACHEN', Akrotiri: 'Z-AKROTIRI', Dhekelia: 'Z-DHEKELIA', 'Indian Ocean Ter.': 'Z-IOT' };

const groups = new Map(); // id -> geometries[]
for (const g of atlas.objects.countries.geometries) {
  const name = g.properties.name;
  let id;
  if (g.id && wcByNum.has(g.id)) id = wcByNum.get(g.id).cca3;
  else if (MERGE_INTO[name]) id = MERGE_INTO[name];
  else if (SPECIAL[name]) id = SPECIAL[name];
  else if (DROP.has(name)) continue;
  else { log('unmatched geometry', g.id, name); continue; }
  if (!groups.has(id)) groups.set(id, []);
  groups.get(id).push(g);
}
const SPECIAL_NAMES = {
  'Z-SIACHEN': { nl: 'Siachengletsjer (betwist)', en: 'Siachen Glacier (disputed)' },
  'Z-AKROTIRI': { nl: 'Akrotiri (Brits basisgebied)', en: 'Akrotiri (UK base area)' },
  'Z-DHEKELIA': { nl: 'Dhekelia (Brits basisgebied)', en: 'Dhekelia (UK base area)' },
  'Z-IOT': { nl: 'Australische Indische Oceaan-gebieden', en: 'Indian Ocean Territories (AU)' },
};

const countryFeatures = [];
for (const [id, geoms] of groups) {
  const geometry = geoms.length === 1 ? topoClient.feature(atlas, geoms[0]).geometry : topoClient.merge(atlas, geoms);
  countryFeatures.push({ type: 'Feature', id, properties: {}, geometry });
}
let topo = topoServer.topology({ countries: { type: 'FeatureCollection', features: countryFeatures } });
topo = topoSimplify.presimplify(topo, topoSimplify.sphericalTriangleArea);
const minWeight = topoSimplify.quantile(topo, 0.2);
topo = topoSimplify.simplify(topo, minWeight);
topo = topoClient.quantize(topo, 1e5);
for (const g of topo.objects.countries.geometries) delete g.properties;
fs.writeFileSync(path.join(OUT, 'countries.topo.json'), JSON.stringify(topo));
log('countries topology', (fs.statSync(path.join(OUT, 'countries.topo.json')).size / 1024).toFixed(0), 'KB');

const simpleFeatures = topoClient.feature(topo, topo.objects.countries).features;
const featById = new Map(simpleFeatures.map((f) => [f.id, f]));

// Planar point-in-polygon index (lon/lat), fast enough for build-time joins.
function polygonsOf(geom) {
  if (!geom) return [];
  if (geom.type === 'Polygon') return [geom.coordinates];
  if (geom.type === 'MultiPolygon') return geom.coordinates;
  return [];
}
function ringBBox(r) { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, y] of r) { if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; } return [a, b, c, d]; }
function pipRing(pt, ring) {
  const [x, y] = pt; let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const polyIndex = [];
for (const f of simpleFeatures) {
  for (const poly of polygonsOf(f.geometry)) polyIndex.push({ id: f.id, poly, bb: ringBBox(poly[0]) });
}
function countryAt(lon, lat) {
  for (const p of polyIndex) {
    const [a, b, c, d] = p.bb;
    if (lon < a || lon > c || lat < b || lat > d) continue;
    if (pipRing([lon, lat], p.poly[0]) && !p.poly.slice(1).some((h) => pipRing([lon, lat], h))) return p.id;
  }
  return null;
}
// Vertex grid for "near" queries (coastal points slightly outside simplified polygons).
const vgrid = new Map();
for (const f of simpleFeatures) {
  for (const poly of polygonsOf(f.geometry)) for (const ring of poly) for (const [x, y] of ring) {
    const k = `${Math.floor(x)},${Math.floor(y)}`;
    if (!vgrid.has(k)) vgrid.set(k, []);
    vgrid.get(k).push([x, y, f.id]);
  }
}
function countriesNear(lon, lat, km) {
  const res = new Map();
  const r = Math.ceil(km / 100) + 1;
  for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
    const arr = vgrid.get(`${Math.floor(lon) + dx},${Math.floor(lat) + dy}`);
    if (!arr) continue;
    for (const [x, y, id] of arr) {
      const d = geoDistance([lon, lat], [x, y]) * 6371;
      if (d <= km && (!res.has(id) || res.get(id) > d)) res.set(id, d);
    }
  }
  return res;
}
function locate(lon, lat, km = 25) {
  const inside = countryAt(lon, lat);
  if (inside) return inside;
  const near = [...countriesNear(lon, lat, km)].sort((a, b) => a[1] - b[1]);
  return near.length ? near[0][0] : null;
}

// ---------------------------------------------------------------------------
// 3. Population (World Bank, latest year) with Natural Earth fallback
// ---------------------------------------------------------------------------
const popCsv = fs.readFileSync(path.join(RAW, 'population.csv'), 'utf8').trim().split(/\r?\n/).slice(1).map((l) => l.trim());
const pop = new Map();
for (const line of popCsv) {
  const m = line.match(/^(?:"[^"]*"|[^,]*),([A-Z]{3}),(\d{4}),(\d+(?:\.\d+)?)$/);
  if (!m) continue;
  const [, code, year, value] = m;
  const key = code === 'XKX' ? 'XKX' : code;
  const cur = pop.get(key);
  if (!cur || +year > cur.year) pop.set(key, { year: +year, value: Math.round(+value) });
}
const neAdmin = readJSON('ne_50m_admin_0_countries.geojson');
const neById = new Map();
for (const f of neAdmin.features) {
  const p = f.properties;
  for (const k of [p.ISO_A3, p.ADM0_A3, p.ISO_A3_EH, p.SOV_A3]) if (k && k !== '-99' && !neById.has(k)) neById.set(k, p);
}
neById.set('XKX', neById.get('KOS'));

// ---------------------------------------------------------------------------
// 4. Köppen climate (per-country distribution + 1° grid layer)
// ---------------------------------------------------------------------------
const { KoppenLookup } = require('koppen-climate-lookup');
const kgrid = KoppenLookup.getInstance().grid;
const KCLASSES = [];
const kIndex = (k) => { let i = KCLASSES.indexOf(k); if (i < 0) { KCLASSES.push(k); i = KCLASSES.length - 1; } return i; };
const climateCount = new Map();
const climateGrid = [];
for (const { latitude: lat, longitude: lon, koppenClass: k } of kgrid.values()) {
  const id = countryAt(lon, lat);
  if (id) {
    if (!climateCount.has(id)) climateCount.set(id, new Map());
    const m = climateCount.get(id);
    // weight by cos(lat) so cells represent comparable area
    m.set(k, (m.get(k) || 0) + Math.cos((lat * Math.PI) / 180));
  }
  if (Math.abs((lat - 0.25) % 1) < 1e-6 && Math.abs((lon - 0.25) % 1) < 1e-6) {
    climateGrid.push(Math.round(lon - 0.25), Math.round(lat - 0.25), kIndex(k));
  }
}
fs.writeFileSync(path.join(OUT, 'climate-grid.json'), JSON.stringify({ res: 1, classes: KCLASSES, cells: climateGrid }));
log('climate grid cells', climateGrid.length / 3);

// ---------------------------------------------------------------------------
// 5. Physical geography
// ---------------------------------------------------------------------------
function coordsOf(geom) {
  const out = [];
  const walk = (c) => { if (typeof c[0] === 'number') out.push(c); else c.forEach(walk); };
  walk(geom.coordinates);
  return out;
}
function countriesTouchedBy(geom, { sample = 1, nearKm = 0, minHits = 1 } = {}) {
  const hits = new Map();
  const pts = coordsOf(geom);
  for (let i = 0; i < pts.length; i += sample) {
    const [x, y] = pts[i];
    let id = countryAt(x, y);
    if (!id && nearKm) { const n = [...countriesNear(x, y, nearKm)].sort((a, b) => a[1] - b[1])[0]; id = n && n[0]; }
    if (id) hits.set(id, (hits.get(id) || 0) + 1);
  }
  return [...hits].filter(([, n]) => n >= minHits).sort((a, b) => b[1] - a[1]).map(([id]) => id);
}
const features = []; // physical feature records
const physGeoms = { rivers: [], lakes: [], regions: [], marine: [] };

// Rivers (grouped by canonical name)
const riversRaw = readJSON('ne_50m_rivers_lake_centerlines.geojson').features.filter((f) => f.properties.featurecla === 'River');
const riverGroups = new Map();
for (const f of riversRaw) {
  const raw = clean(f.properties.name_en || f.properties.name);
  if (!raw || /canal/i.test(raw)) continue;
  const canon = RIVER_CANON[raw] || raw;
  if (!riverGroups.has(canon)) riverGroups.set(canon, { segs: [], rank: 99 });
  const g = riverGroups.get(canon);
  g.rank = Math.min(g.rank, f.properties.scalerank);
  if (f.geometry.type === 'LineString') g.segs.push(f.geometry.coordinates);
  else g.segs.push(...f.geometry.coordinates);
}
for (const [name, g] of riverGroups) {
  const id = `river:${slug(name)}`;
  const geometry = { type: 'MultiLineString', coordinates: g.segs };
  const countries = countriesTouchedBy(geometry, { minHits: 2 });
  if (!countries.length) continue;
  const all = coordsOf(geometry);
  const mid = all[Math.floor(all.length / 2)];
  features.push({ id, kind: 'river', name: { nl: RIVER_NL[name] || name, en: name }, countries, rank: g.rank, lng: round(mid[0]), lat: round(mid[1]), length: RIVER_LENGTHS[name] || null });
  physGeoms.rivers.push({ type: 'Feature', id, properties: {}, geometry });
}

// Lakes
for (const f of readJSON('ne_50m_lakes.geojson').features) {
  const p = f.properties;
  const en = clean(p.name_en || p.name);
  if (!en) continue;
  const id = `lake:${slug(en)}`;
  if (features.some((x) => x.id === id)) continue;
  const countries = countriesTouchedBy(f.geometry, { nearKm: 15 });
  const c = geoCentroid(f);
  features.push({ id, kind: 'lake', name: { nl: clean(p.name_nl) || en, en }, countries, rank: p.scalerank, lng: round(c[0]), lat: round(c[1]), areaKm2: Math.round(geoArea(f) * 6371 ** 2) });
  physGeoms.lakes.push({ type: 'Feature', id, properties: {}, geometry: f.geometry });
}

// Regions: ranges, deserts, plateaus, islands, peninsulas …
const REGION_KIND = { 'Range/mtn': 'range', Desert: 'desert', Plateau: 'plateau', Island: 'island', 'Island group': 'islands', 'Pen/cape': 'peninsula', Peninsula: 'peninsula', Plain: 'plain', Basin: 'basin', Delta: 'delta', Tundra: 'tundra', Valley: 'valley', Lowland: 'lowland', Wetlands: 'wetland', Isthmus: 'isthmus', Foothills: 'foothills', Gorge: 'gorge' };
for (const f of readJSON('ne_50m_geography_regions_polys.geojson').features) {
  const p = f.properties;
  const kind = REGION_KIND[p.FEATURECLA];
  if (!kind) continue;
  const en = clean(p.NAME_EN || p.NAME);
  if (!en) continue;
  let id = `${kind}:${slug(en)}`;
  if (features.some((x) => x.id === id)) id += `-${slug(p.SUBREGION || p.REGION || 'x')}`;
  if (features.some((x) => x.id === id)) continue;
  const countries = countriesTouchedBy(f.geometry, { sample: 1, nearKm: 20, minHits: 2 });
  const c = geoCentroid(f);
  features.push({ id, kind, name: { nl: clean(p.NAME_NL) || en, en }, countries, rank: p.SCALERANK, lng: round(c[0]), lat: round(c[1]), region: p.REGION || null });
  physGeoms.regions.push({ type: 'Feature', id, properties: {}, geometry: f.geometry });
}

// Marine areas (oceans merged into one feature each)
const OCEAN_CANON = { 'North Atlantic Ocean': 'Atlantic Ocean', 'South Atlantic Ocean': 'Atlantic Ocean', 'North Pacific Ocean': 'Pacific Ocean', 'South Pacific Ocean': 'Pacific Ocean', 'INDIAN OCEAN': 'Indian Ocean', 'SOUTHERN OCEAN': 'Southern Ocean' };
const MARINE_KIND = { ocean: 'ocean', sea: 'sea', gulf: 'gulf', bay: 'bay', strait: 'strait', channel: 'strait', sound: 'sea' };
const marineGroups = new Map();
for (const f of readJSON('ne_50m_geography_marine_polys.geojson').features) {
  const p = f.properties;
  const kind = MARINE_KIND[p.featurecla];
  if (!kind) continue;
  const en = OCEAN_CANON[p.name] || clean(p.name_en || p.name);
  if (!en) continue;
  const id = `${kind}:${slug(en)}`;
  if (!marineGroups.has(id)) marineGroups.set(id, { id, kind, en, nl: clean(p.name_nl) || en, polys: [], rank: p.scalerank });
  const g = marineGroups.get(id);
  g.polys.push(...polygonsOf(f.geometry));
}
// coastline proximity grid of marine vertices
const mgrid = new Map();
for (const g of marineGroups.values()) for (const poly of g.polys) for (const ring of poly) for (const [x, y] of ring) {
  const k = `${Math.floor(x)},${Math.floor(y)}`;
  if (!mgrid.has(k)) mgrid.set(k, new Set());
  mgrid.get(k).add(g.id);
}
const seasByCountry = new Map();
for (const f of simpleFeatures) {
  const set = new Set();
  for (const poly of polygonsOf(f.geometry)) for (const [x, y] of poly[0]) {
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const s = mgrid.get(`${Math.floor(x) + dx},${Math.floor(y) + dy}`);
      if (s) for (const id of s) set.add(id);
    }
  }
  seasByCountry.set(f.id, set);
}
// refine: require an actual marine vertex within 80 km of a coastline vertex
const marineVerts = new Map();
for (const g of marineGroups.values()) { const arr = []; for (const poly of g.polys) for (const ring of poly) for (const v of ring) arr.push(v); marineVerts.set(g.id, arr); }
for (const f of simpleFeatures) {
  const cand = seasByCountry.get(f.id);
  const ring = polygonsOf(f.geometry).flatMap((p) => p[0]);
  const step = Math.max(1, Math.floor(ring.length / 600));
  const confirmed = new Set();
  for (const id of cand) {
    const mv = marineVerts.get(id);
    const step2 = Math.max(1, Math.floor(mv.length / 3000));
    outer: for (let i = 0; i < ring.length; i += step) {
      for (let j = 0; j < mv.length; j += step2) {
        if (Math.abs(ring[i][0] - mv[j][0]) > 1.5 || Math.abs(ring[i][1] - mv[j][1]) > 1.5) continue;
        if (geoDistance(ring[i], mv[j]) * 6371 < 80) { confirmed.add(id); break outer; }
      }
    }
  }
  seasByCountry.set(f.id, confirmed);
}
for (const g of marineGroups.values()) {
  const geometry = { type: 'MultiPolygon', coordinates: g.polys };
  const feat = { type: 'Feature', properties: {}, geometry };
  const c = geoCentroid(feat);
  const countries = [...seasByCountry].filter(([, s]) => s.has(g.id)).map(([id]) => id);
  features.push({ id: g.id, kind: g.kind, name: { nl: g.nl, en: g.en }, countries, rank: g.rank, lng: round(c[0]), lat: round(c[1]) });
  physGeoms.marine.push({ type: 'Feature', id: g.id, properties: {}, geometry });
}

// Peaks
const peaks = [];
for (const f of readJSON('ne_10m_geography_regions_elevation_points.geojson').features) {
  const p = f.properties;
  if (p.featurecla !== 'mountain' || !p.elevation) continue;
  const en = clean(p.name_en || p.name);
  if (!en) continue;
  const [lng, lat] = f.geometry.coordinates;
  let id = `peak:${slug(en)}`;
  if (features.some((x) => x.id === id)) continue;
  const country = locate(lng, lat, 30);
  features.push({ id, kind: 'peak', name: { nl: clean(p.name_nl) || en, en }, countries: country ? [country] : [], elevation: p.elevation, lng: round(lng, 3), lat: round(lat, 3), rank: p.scalerank });
  peaks.push(id);
}
// Island / cape / waterfall points
for (const f of readJSON('ne_10m_geography_regions_points.geojson').features) {
  const p = f.properties;
  const kind = { island: 'island', 'island group': 'islands', waterfall: 'waterfall', cape: 'cape' }[p.featurecla];
  if (!kind) continue;
  const en = clean(p.name_en || p.name);
  if (!en) continue;
  const id = `${kind}:${slug(en)}`;
  if (features.some((x) => x.id === id)) continue;
  const [lng, lat] = f.geometry.coordinates;
  const country = locate(lng, lat, 40);
  features.push({ id, kind, name: { nl: clean(p.name_nl) || en, en }, countries: country ? [country] : [], lng: round(lng, 3), lat: round(lat, 3), rank: p.scalerank, point: true });
}

// --- De-duplicate physical features ------------------------------------------------------------
// Natural Earth splits some features into parts, mistranslates a few Dutch names, and has different places
// with the same name. Same name + close together -> merge; different English names -> use the English name;
// far apart -> add the country to the name so they can be told apart.
{
  const geomList = (id) => [physGeoms.rivers, physGeoms.lakes, physGeoms.regions, physGeoms.marine].find((l) => l.some((f) => f.id === id));
  const byKey = new Map();
  for (const f of features) {
    if (f.kind === 'river') continue;
    const k = `${f.kind}:${f.name.nl.toLowerCase()}`;
    byKey.set(k, [...(byKey.get(k) || []), f]);
  }
  const remove = new Set();
  for (const group of byKey.values()) {
    if (group.length < 2) continue;
    group.sort((a, b) => (a.rank ?? 9) - (b.rank ?? 9));
    const [first, ...rest] = group;
    for (const f of rest) {
      const km = geoDistance([first.lng, first.lat], [f.lng, f.lat]) * 6371;
      if (slug(f.name.en) !== slug(first.name.en) && !f.name.en.toLowerCase().includes(first.name.en.toLowerCase()) && !first.name.en.toLowerCase().includes(f.name.en.toLowerCase())) {
        // different features sharing one (mis)translated Dutch name: fall back to their English names
        f.name.nl = f.name.en;
        first.name.nl = first.name.en;
        continue;
      }
      if (km < 1500) {
        // same feature split into parts: merge into the first
        first.countries = [...new Set([...first.countries, ...f.countries])];
        const la = geomList(first.id), lb = geomList(f.id);
        const ga = la?.find((x) => x.id === first.id), gb = lb?.find((x) => x.id === f.id);
        if (ga && gb && la === lb) {
          ga.geometry = { type: 'MultiPolygon', coordinates: [...polygonsOf(ga.geometry), ...polygonsOf(gb.geometry)] };
          lb.splice(lb.indexOf(gb), 1);
        }
        remove.add(f.id);
      } else {
        // different places with the same name
        for (const g of [first, f]) {
          const c = g.countries[0] && wcById.get(g.countries[0]);
          if (c && !g.name.nl.includes('(')) {
            g.name = { nl: `${g.name.nl} (${c.translations?.nld?.common || c.name.common})`, en: `${g.name.en} (${c.name.common})` };
          }
        }
      }
    }
  }
  for (let i = features.length - 1; i >= 0; i--) if (remove.has(features[i].id)) features.splice(i, 1);
  // hand-checked Dutch names where the source had none or a wrong one
  const FEATURE_NL = { 'islands:queen-elizabeth-islands': 'Koningin Elizabetheilanden', 'islands:parry-islands': 'Parry-eilanden' };
  for (const f of features) if (FEATURE_NL[f.id]) f.name.nl = FEATURE_NL[f.id];
  log('merged duplicate features', remove.size);
}

let phys = topoServer.topology({
  rivers: { type: 'FeatureCollection', features: physGeoms.rivers },
  lakes: { type: 'FeatureCollection', features: physGeoms.lakes },
  regions: { type: 'FeatureCollection', features: physGeoms.regions },
  marine: { type: 'FeatureCollection', features: physGeoms.marine },
});
phys = topoSimplify.presimplify(phys, topoSimplify.sphericalTriangleArea);
phys = topoSimplify.simplify(phys, topoSimplify.quantile(phys, 0.35));
phys = topoClient.quantize(phys, 1e5);
for (const o of Object.values(phys.objects)) for (const g of o.geometries) delete g.properties;
fs.writeFileSync(path.join(OUT, 'physical.topo.json'), JSON.stringify(phys));
log('physical topology', (fs.statSync(path.join(OUT, 'physical.topo.json')).size / 1024).toFixed(0), 'KB', features.length, 'features');

// ---------------------------------------------------------------------------
// 6. Cities
// ---------------------------------------------------------------------------
const placesByCountry = new Map();
const neAdmA3 = { SDS: 'SSD', KOS: 'XKX', PSX: 'PSE', SAH: 'ESH' };
for (const f of readJSON('ne_10m_populated_places_simple.geojson').features) {
  const p = f.properties;
  if (!['Populated place', 'Admin-1 capital', 'Admin-0 capital', 'Admin-1 region capital', 'Admin-0 region capital', 'Admin-0 capital alt', 'Populated Place'].includes(p.featurecla)) continue;
  let id = null;
  const a2 = p.iso_a2 && wcByA2.get(p.iso_a2);
  if (a2 && featById.has(a2.cca3 === 'UNK' ? 'XKX' : a2.cca3)) id = a2.cca3;
  else if (neAdmA3[p.adm0_a3]) id = neAdmA3[p.adm0_a3];
  else if (wcById.has(p.adm0_a3)) id = p.adm0_a3;
  else id = locate(p.longitude, p.latitude, 20);
  if (!id) continue;
  if (!placesByCountry.has(id)) placesByCountry.set(id, []);
  placesByCountry.get(id).push({ name: CITY_RENAMES[clean(p.name)] || clean(p.name), lat: round(p.latitude, 3), lng: round(p.longitude, 3), pop: p.pop_max || 0, cap: p.featurecla === 'Admin-0 capital', mega: !!p.megacity });
}

// City lists come from GeoNames (population of the city itself, not the metropolitan area),
// via the all-the-cities package (GeoNames, CC BY 4.0), with recent figures for outdated entries.
// Strip only unusual transliteration marks (e.g. "LeẔiyyon" -> "LeZiyyon"), keep normal accents like São Paulo.
function tidyCityName(n) {
  return n.replace(/[\u1E00-\u1EFF\u0180-\u024F]/g, (ch) => ch.normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
}
const GEO_CODES = new Set(['PPL', 'PPLA', 'PPLA2', 'PPLA3', 'PPLA4', 'PPLC', 'PPLG']);
const geoByCountry = new Map();
for (const c of require('all-the-cities')) {
  if (!GEO_CODES.has(c.featureCode) || !c.population) continue;
  const w = wcByA2.get(c.country);
  if (!w) continue;
  const id = w.cca3 === 'UNK' ? 'XKX' : w.cca3;
  const name = tidyCityName(CITY_RENAMES[c.name] || c.name);
  const o = CITY_POPULATION[`${c.country}:${name}`];
  const rec = { name, lat: round(c.loc.coordinates[1], 3), lng: round(c.loc.coordinates[0], 3), pop: o ? o[0] : c.population, popYear: o ? o[1] : null, popSource: o ? o[2] : 'GeoNames', pplc: c.featureCode === 'PPLC' };
  if (!geoByCountry.has(id)) geoByCountry.set(id, []);
  geoByCountry.get(id).push(rec);
}

// ---------------------------------------------------------------------------
// 7. Time zones
// ---------------------------------------------------------------------------
const ct = require('countries-and-timezones');
const CAPITAL_TZ = { USA: 'America/New_York', CAN: 'America/Toronto', RUS: 'Europe/Moscow', AUS: 'Australia/Sydney', BRA: 'America/Sao_Paulo', MEX: 'America/Mexico_City', IDN: 'Asia/Jakarta', KAZ: 'Asia/Almaty', MNG: 'Asia/Ulaanbaatar', COD: 'Africa/Kinshasa', CHL: 'America/Santiago', ARG: 'America/Argentina/Buenos_Aires', ECU: 'America/Guayaquil', ESP: 'Europe/Madrid', PRT: 'Europe/Lisbon', FRA: 'Europe/Paris', GBR: 'Europe/London', NZL: 'Pacific/Auckland', KIR: 'Pacific/Tarawa', FSM: 'Pacific/Pohnpei', PNG: 'Pacific/Port_Moresby', MYS: 'Asia/Kuala_Lumpur', CHN: 'Asia/Shanghai', UKR: 'Europe/Kyiv', UZB: 'Asia/Tashkent', NLD: 'Europe/Amsterdam', DNK: 'Europe/Copenhagen', CYP: 'Asia/Nicosia', DEU: 'Europe/Berlin', PSE: 'Asia/Hebron', XKX: 'Europe/Belgrade', ESH: 'Africa/El_Aaiun', GRL: 'America/Nuuk', USA_: '' };
function tzInfo(cca2, id) {
  const c = ct.getCountry(cca2 === 'XK' ? 'XK' : cca2);
  if (!c) {
    const z = CAPITAL_TZ[id];
    const t = z && ct.getTimezone(z);
    return { zones: z ? [z] : [], offsets: t ? [t.utcOffset] : [], capitalTz: z || null };
  }
  const zones = c.timezones;
  const offsets = [...new Set(zones.map((z) => ct.getTimezone(z)?.utcOffset).filter((x) => x !== undefined))].sort((a, b) => a - b);
  return { zones, offsets, capitalTz: CAPITAL_TZ[id] || zones[0] || null };
}

// ---------------------------------------------------------------------------
// 8. Flags (copy + dominant colours via rasterisation)
// ---------------------------------------------------------------------------
const FLAG_SRC = path.join(ROOT, 'node_modules/flag-icons/flags/4x3');
const PALETTE = [
  ['red', [206, 17, 38]], ['red', [237, 41, 57]], ['red', [170, 21, 27]], ['white', [255, 255, 255]], ['blue', [0, 56, 168]],
  ['blue', [0, 35, 149]], ['lightblue', [117, 170, 219]], ['lightblue', [0, 158, 224]], ['green', [0, 122, 61]], ['green', [0, 150, 57]],
  ['yellow', [252, 209, 22]], ['yellow', [255, 206, 0]], ['black', [0, 0, 0]], ['orange', [255, 130, 0]], ['maroon', [128, 0, 32]],
];
function nearestColor([r, g, b]) {
  let best = null, bd = Infinity;
  for (const [name, [pr, pg, pb]] of PALETTE) {
    const d = (r - pr) ** 2 * 0.3 + (g - pg) ** 2 * 0.59 + (b - pb) ** 2 * 0.11;
    if (d < bd) { bd = d; best = name; }
  }
  return best === 'maroon' ? 'red' : best;
}
async function flagColors(file) {
  const { data, info } = await sharp(file, { density: 48 }).resize(80, 60, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const counts = new Map();
  const n = info.width * info.height;
  for (let i = 0; i < data.length; i += 3) {
    const c = nearestColor([data[i], data[i + 1], data[i + 2]]);
    counts.set(c, (counts.get(c) || 0) + 1);
  }
  return [...counts].filter(([, k]) => k / n >= 0.04).sort((a, b) => b[1] - a[1]).map(([c]) => c);
}

// ---------------------------------------------------------------------------
// 9. Assemble country records
// ---------------------------------------------------------------------------
const featuresByCountry = new Map();
for (const f of features) for (const c of f.countries) {
  if (!featuresByCountry.has(c)) featuresByCountry.set(c, []);
  featuresByCountry.get(c).push(f);
}
const landmarksByCountry = new Map();
for (const [wiki, cc, kind, nl, en, lat, lng] of LANDMARKS) {
  if (!landmarksByCountry.has(cc)) landmarksByCountry.set(cc, []);
  landmarksByCountry.get(cc).push({ wiki, kind, nl, en, lat, lng });
}

function mainPolygonFeature(f) {
  const polys = polygonsOf(f.geometry);
  let best = null, ba = -1;
  for (const p of polys) { const a = geoArea({ type: 'Polygon', coordinates: p }); if (a > ba) { ba = a; best = p; } }
  return { type: 'Feature', geometry: { type: 'Polygon', coordinates: best } };
}

const countries = [];
for (const [id, feat] of featById) {
  if (id.startsWith('Z-')) {
    const c = geoCentroid(mainPolygonFeature(feat));
    countries.push({ id, status: 'special', name: SPECIAL_NAMES[id], continent: 'other', centroid: [round(c[0]), round(c[1])] });
    continue;
  }
  const w = wcById.get(id);
  if (!w) { log('no metadata for', id); continue; }
  const status = statusOf(w);
  const ne = neById.get(id);
  const nl = w.translations?.nld || {};
  const name = { nl: id === 'XKX' ? 'Kosovo' : nl.common || w.name.common, en: w.name.common };
  const official = { nl: nl.official || name.nl, en: w.name.official };
  const places = (placesByCountry.get(id) || []).sort((a, b) => b.pop - a.pop);
  const capitals = (w.capital || []).map((capEn) => {
    const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');
    const names = [capEn, ...(CAPITAL_ALT[capEn] || [])].map(norm);
    const hit = places.find((p) => norm(p.name) === norm(capEn)) || places.find((p) => names.includes(norm(p.name)))
      || places.find((p) => p.cap && (norm(p.name).includes(norm(capEn)) || norm(capEn).includes(norm(p.name))));
    return {
      en: capEn, nl: CAPITAL_NL[capEn] || capEn, alt: CAPITAL_ALT[capEn] || [],
      lat: hit ? hit.lat : round(w.latlng[0]), lng: hit ? hit.lng : round(w.latlng[1]), approx: !hit,
    };
  });
  // A city only counts as capital when it is one of the official capitals (not a former or de facto seat).
  const normName = (x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
  const capNames = new Set(capitals.flatMap((c) => [c.en, c.nl]).map(normName));
  const geo = (geoByCountry.get(id) || []).sort((a, b) => b.pop - a.pop);
  const cities = [];
  const seen = new Set();
  const isCap = (n) => capNames.has(normName(n)) || capitals.some((c) => c.alt.map(normName).includes(normName(n)));
  for (const p of geo) {
    const k = normName(p.name);
    if (seen.has(k)) continue;
    // boroughs/districts of a larger city already listed (Brooklyn, Queens, Soweto, …) are not separate cities
    if (cities.some((c) => geoDistance([c.lng, c.lat], [p.lng, p.lat]) * 6371 < 22)) continue;
    seen.add(k);
    cities.push({ name: p.name, ...(CITY_NL[p.name] || CAPITAL_NL[p.name] ? { nl: CITY_NL[p.name] || CAPITAL_NL[p.name] } : {}), lat: p.lat, lng: p.lng, pop: p.pop, ...(p.popYear ? { popYear: p.popYear, popSource: p.popSource } : {}), cap: isCap(p.name) });
    if (cities.length >= 8) break;
  }
  // make sure the (first) capital is listed even when it is not among the largest cities
  if (!cities.some((c) => c.cap)) {
    const capCity = geo.find((p) => isCap(p.name)) || geo.find((p) => p.pplc);
    if (capCity) {
      if (cities.length >= 8) cities.pop();
      cities.push({ name: capCity.name, ...(CAPITAL_NL[capCity.name] ? { nl: CAPITAL_NL[capCity.name] } : {}), lat: capCity.lat, lng: capCity.lng, pop: capCity.pop, cap: true });
    }
  }
  let population = null;
  const wb = pop.get(id);
  if (wb) population = { value: wb.value, year: wb.year, source: 'wb' };
  else if (ne && ne.POP_EST > 0) population = { value: Math.round(ne.POP_EST), year: ne.POP_YEAR || 2019, source: 'ne' };
  const area = w.area > 0 ? w.area : null;
  const kc = climateCount.get(id);
  let climate = [];
  if (!kc) {
    const near = KoppenLookup.getInstance().findNearest(w.latlng[0], w.latlng[1], 1500);
    if (near) climate = [{ k: near.koppenClass, p: 1 }];
  }
  if (kc) {
    const tot = [...kc.values()].reduce((a, b) => a + b, 0);
    climate = [...kc].map(([k, v]) => ({ k, p: round(v / tot, 3) })).sort((a, b) => b.p - a.p).filter((x, i) => i < 5 && x.p >= 0.03);
  }
  const mp = mainPolygonFeature(feat);
  const centroid = geoCentroid(mp);
  const bounds = geoBounds(feat);
  const fx = featuresByCountry.get(id) || [];
  const pick = (kinds, n = 12) => fx.filter((f) => kinds.includes(f.kind)).sort((a, b) => (a.rank ?? 9) - (b.rank ?? 9)).slice(0, n).map((f) => f.id);
  const hp = HIGHEST_POINTS[id];
  if (status !== 'territory' && !hp) log('missing highest point for', id);
  const tz = tzInfo(w.cca2, id);
  countries.push({
    id, cca2: w.cca2, ccn3: w.ccn3 || null, status, sovereign: status !== 'territory',
    name, official,
    alt: [...new Set([...(w.altSpellings || []).filter((s) => s.length > 3), w.name.common, nl.common, nl.official, w.name.official,
      ...Object.values(w.name.native || {}).map((n) => n.common), w.translations?.deu?.common, w.translations?.fra?.common, ne?.NAME_NL, ne?.NAME].filter(Boolean))],
    capitals, continent: continentOf(w), subregion: w.subregion || null,
    area, population, density: area && population ? round(population.value / area, 1) : null,
    borders: w.borders.filter((b) => b !== id), landlocked: !!w.landlocked,
    latlng: w.latlng, centroid: [round(centroid[0]), round(centroid[1])], bounds: bounds.map((p) => p.map((v) => round(v, 2))),
    languages: Object.entries(w.languages || {}).map(([code, n]) => ({ code, en: n })),
    currencies: Object.entries(w.currencies || {}).map(([code, c]) => ({ code, name: c.name, symbol: c.symbol })),
    tld: w.tld || [], timezones: tz.offsets, zones: tz.zones, capitalTz: tz.capitalTz,
    seas: w.landlocked ? [] : [...(seasByCountry.get(id) || [])].filter((s) => features.find((f) => f.id === s)),
    rivers: pick(['river'], 10), lakes: pick(['lake'], 8), ranges: pick(['range'], 8),
    landscapes: pick(['desert', 'plateau', 'plain', 'basin', 'delta', 'tundra', 'valley', 'lowland', 'wetland', 'peninsula', 'isthmus', 'foothills', 'gorge'], 10),
    islands: pick(['island', 'islands'], 12).filter((i) => !/melanesia|polynesia|micronesia/.test(i)).slice(0, 10), peaks: fx.filter((f) => f.kind === 'peak').sort((a, b) => b.elevation - a.elevation).slice(0, 6).map((f) => f.id),
    highest: hp ? { name: hp[0], elevation: hp[1] } : null,
    climate, cities, landmarks: landmarksByCountry.get(id) || [],
    flag: w.flag, flagColors: [], demonym: w.demonyms?.eng?.m || null,
  });
}

// Flags
const flagFiles = new Set(fs.readdirSync(FLAG_SRC));
for (const c of countries) {
  if (!c.cca2) continue;
  const file = `${c.cca2.toLowerCase()}.svg`;
  if (!flagFiles.has(file)) { log('no flag for', c.id); continue; }
  fs.copyFileSync(path.join(FLAG_SRC, file), path.join(FLAG_OUT, file));
  try { c.flagColors = await flagColors(path.join(FLAG_SRC, file)); } catch (e) { log('flag colour error', c.id, e.message); }
}

// Mutual-border consistency: keep only land borders listed by both sides.
const cById = new Map(countries.map((c) => [c.id, c]));
for (const c of countries) {
  if (!c.borders) continue;
  c.borders = c.borders.filter((b) => {
    const o = cById.get(b);
    const ok = o && (o.borders || []).includes(c.id);
    if (!ok) log('dropping non-mutual border', c.id, b);
    return ok;
  });
}
// Sovereign states list only sovereign neighbours (territories such as Hong Kong, Gibraltar or
// Western Sahara are shown on the map but are not "countries" in quizzes).
const sovereignIds = new Set(countries.filter((c) => c.sovereign).map((c) => c.id));
for (const c of countries) if (c.sovereign) c.borders = c.borders.filter((b) => sovereignIds.has(b));
// Island states without a detected sea: assign the nearest marine area.
for (const c of countries) {
  if (c.status === 'special' || c.landlocked || c.seas.length) continue;
  let best = null, bd = Infinity;
  for (const [mid, verts] of marineVerts) for (const v of verts) {
    const d = geoDistance([c.latlng[1], c.latlng[0]], v);
    if (d < bd) { bd = d; best = mid; }
  }
  if (best) c.seas = [best];
}

countries.sort((a, b) => (a.name.en < b.name.en ? -1 : 1));
// after sorting: the order of the list decides which questions a level draws, also for a country with a new name
applyCountryFixes(countries);
const meta = {
  generated: new Date().toISOString().slice(0, 10),
  sources: {
    boundaries: 'Natural Earth 1:10m Admin 0 (v5.x), via world-atlas 2.0',
    physical: 'Natural Earth 1:50m/1:10m physical & cultural vectors (v5.x)',
    countries: 'mledoze/countries (world-countries 5.x), ODbL',
    population: `World Bank WDI SP.POP.TOTL (latest year ${Math.max(...[...pop.values()].map((p) => p.year))}), via datasets/population`,
    climate: 'Köppen–Geiger 0.5° grid (koppen-climate-lookup 2.0)',
    timezones: 'IANA tz database via countries-and-timezones 3.x',
    flags: 'flag-icons 7.x (MIT)',
    highest: 'Wikipedia – List of elevation extremes by country; CIA World Factbook',
    cities: 'GeoNames (city population, via all-the-cities 3.1, CC BY 4.0); CBS 2024 for Dutch cities',
  },
  koppen: KCLASSES,
};
fs.writeFileSync(path.join(OUT, 'countries.json'), JSON.stringify({ meta, countries }));
fs.writeFileSync(path.join(OUT, 'features.json'), JSON.stringify(features));
log('countries', countries.length, 'sovereign', countries.filter((c) => c.sovereign).length);
log('features.json', (fs.statSync(path.join(OUT, 'features.json')).size / 1024).toFixed(0), 'KB');
log('countries.json', (fs.statSync(path.join(OUT, 'countries.json')).size / 1024).toFixed(0), 'KB');
