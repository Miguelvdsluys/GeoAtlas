// Builds public/data/cities.json: towns and cities (GeoNames via all-the-cities, CC BY 4.0) for the offline
// reverse geocoding of a Google Maps Timeline import (src/lib/timeline). Places with at least 10,000 inhabitants
// plus every capital and regional capital, without city districts. Compact rows: [geonamesId, name, ISO2 country, lat, lng, population].
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const all = require('all-the-cities');
// leave out city districts (PPLX: Eixample in Barcelona), abandoned, destroyed and historical places
const SKIP = new Set(['PPLX', 'PPLQ', 'PPLW', 'PPLH']);
const keep = all.filter((c) => !SKIP.has(c.featureCode) && (c.population >= 10000 || ['PPLC', 'PPLA'].includes(c.featureCode)));
const r3 = (n) => Math.round(n * 1000) / 1000;
const rows = keep
  .sort((a, b) => b.population - a.population)
  .map((c) => [c.cityId, c.name, c.country, r3(c.loc.coordinates[1]), r3(c.loc.coordinates[0]), c.population]);
writeFileSync(new URL('../public/data/cities.json', import.meta.url), JSON.stringify({ source: 'GeoNames (CC BY 4.0) via all-the-cities 3.1', rows }));
console.log(`cities.json: ${rows.length} places`);
