// Builds public/data/places/*.json: (almost) every town in the world for the town search in "Mijn reizen". GeoNames
// via all-the-cities (CC BY 4.0): every populated place with at least 1,000 inhabitants plus every seat of a
// (regional) government, without city districts and abandoned or historical places: about 130,000 towns.
// Split into shards by the first letter of each word of the name (and of the Dutch name, where we know one), so the
// app only loads the shard for the first letter typed (~100 kB each) instead of all towns at once.
// Rows: [geonamesId, name, ISO2 country, lat, lng, population, Dutch name or null?, English name?], most inhabitants first.
import { createRequire } from 'node:module';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { CITY_NL } from './curated/city-population.mjs';
import { CAPITAL_NL } from './curated/names-nl.mjs';
import { EXTRA_PLACES } from './curated/extra-places.mjs';
const require = createRequire(import.meta.url);
const all = require('all-the-cities');
const SKIP = new Set(['PPLX', 'PPLQ', 'PPLW', 'PPLH']);
const r3 = (n) => Math.round(n * 1000) / 1000;
/** Same folding as placeKey() in src/lib/placeSearch.ts. */
const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ß/g, 'ss').replace(/[øœæłđı]/g, (c) => ({ ø: 'o', œ: 'o', æ: 'a', ł: 'l', đ: 'd', ı: 'i' })[c]);
const shardOf = (ch) => (ch >= 'a' && ch <= 'z' ? ch : '_');
const keys = (s) => new Set(fold(s).split(/[^a-z0-9\u00c0-\uffff]+/).filter(Boolean).map((w) => shardOf(w[0])));

const NL = { ...CAPITAL_NL, ...CITY_NL };
const extra = EXTRA_PLACES.map(([cityId, name, country, lat, lng, population]) => ({ cityId, name, country, population, featureCode: 'PPL', loc: { coordinates: [lng, lat] } }));
const keep = [...all.filter((c) => !SKIP.has(c.featureCode)), ...extra].sort((a, b) => b.population - a.population);
// local names that are towns of their own (Brugge, Antwerpen): their Dutch alias must not go to a namesake elsewhere
const ownNames = new Set(keep.map((c) => c.name));
const nlUsed = new Set();
// English names (the keys of the Dutch lists) of towns that GeoNames lists under their local name
const LOCAL = {
  'BE:Antwerpen': 'Antwerp', 'BE:Gent': 'Ghent', 'BE:Brugge': 'Bruges', 'DE:Köln': 'Cologne', 'ES:Sevilla': 'Seville', 'CH:Genève': 'Geneva',
  'CH:Zürich': 'Zurich', 'SE:Göteborg': 'Gothenburg', 'YE:Sanaa': "Sana'a", 'PA:Panamá': 'Panama City', 'MD:Chisinau': 'Chișinău',
  "AG:Saint John’s": "Saint John's", 'TO:Nuku‘alofa': "Nuku'alofa", 'EG:Sharm el-Sheikh': 'Sharm el Sheikh', 'DK:København': 'Copenhagen',
};
const shards = new Map();
for (const c of keep) {
  // a Dutch name belongs to the largest place with that English name (Paris FR, not Paris in Texas)
  // only for large places, and not when the Dutch name is itself the local name of another town (Bruges FR vs Brugge)
  let nl = NL[c.name] && NL[c.name] !== c.name && !nlUsed.has(c.name) && c.population >= 100000 && !ownNames.has(NL[c.name]) ? NL[c.name] : undefined;
  const en = LOCAL[`${c.country}:${c.name}`];
  if (en && NL[en] && NL[en] !== c.name) nl = NL[en];
  if (nl) nlUsed.add(c.name);
  const row = [c.cityId, c.name, c.country, r3(c.loc.coordinates[1]), r3(c.loc.coordinates[0]), c.population, ...(nl || en ? [nl ?? null] : []), ...(en ? [en] : [])];
  for (const k of new Set([...keys(c.name), ...(nl ? keys(nl) : []), ...(en ? keys(en) : [])])) {
    if (!shards.has(k)) shards.set(k, []);
    shards.get(k).push(row);
  }
}
const dir = new URL('../public/data/places/', import.meta.url);
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
for (const [k, rows] of shards) writeFileSync(new URL(`${k}.json`, dir), JSON.stringify(rows));
console.log(`places: ${keep.length} towns in ${shards.size} shards (${readdirSync(dir).length} files)`);
