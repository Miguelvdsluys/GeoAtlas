/**
 * CSV import for "Mijn reizen" (exports of travel apps such as Been, spreadsheets you keep yourself). Read on the
 * device only. Columns are recognised by their header in English or Dutch: a country (name or ISO code), a town, a
 * latitude/longitude pair, a date or year, and a status ("want to go" rows go to the wish list). Without a known header
 * every cell is tried as a country name.
 */
import type { Country } from '@/data/types';
import type { ImportSummary } from '@/lib/timeline/aggregate';
import { placeKey, type PlaceRow } from '@/lib/placeSearch';
import { countsAs } from '@/lib/overseas';

/** Splits CSV text into rows (comma, semicolon or tab; quoted cells with "" escapes and line breaks). */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '');
  const first = src.split(/\r?\n/, 1)[0] ?? '';
  const count = (ch: string) => first.split(ch).length - 1;
  const sep = [',', ';', '\t'].sort((a, b) => count(b) - count(a))[0];
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === sep) { row.push(cell.trim()); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell.trim()); cell = '';
      if (row.some(Boolean)) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

/** Plain text that is not JSON or a zip: probably a CSV or a list. */
export function looksLikeCsv(head: string): boolean {
  const t = head.replace(/^\uFEFF/, '').trimStart();
  if (!t || t.startsWith('PK') || t[0] === '{' || t[0] === '[' || head.includes('\u0000')) return false;
  return /[,;\t\n]/.test(t);
}

type Col = 'country' | 'code' | 'city' | 'lat' | 'lng' | 'date' | 'status' | 'region';
const HEADERS: Record<Col, string[]> = {
  country: ['country', 'country name', 'countryname', 'land', 'nation', 'pays', 'land naam', 'landnaam'],
  code: ['country code', 'countrycode', 'country_code', 'iso', 'iso2', 'iso3', 'iso code', 'iso_code', 'iso_a2', 'iso_a3', 'code', 'cc', 'alpha2', 'alpha-2', 'alpha3', 'alpha-3', 'landcode'],
  city: ['city', 'cities', 'stad', 'steden', 'place', 'place name', 'plaats', 'plaatsnaam', 'town', 'locality', 'location', 'locatie'],
  region: ['region', 'state', 'province', 'provincie', 'regio', 'name', 'naam', 'title', 'titel'],
  lat: ['lat', 'latitude', 'breedtegraad', 'y'],
  lng: ['lng', 'lon', 'long', 'longitude', 'lengtegraad', 'x'],
  date: ['date', 'datum', 'visited', 'visit date', 'visited on', 'date visited', 'year', 'jaar', 'first visit', 'first visited', 'start', 'start date', 'arrival', 'from', 'van'],
  status: ['status', 'type', 'list', 'lijst', 'category', 'categorie', 'state of visit', 'visited?', 'been?', 'been', 'geweest', 'is visited', 'isvisited'],
};
const WISH = /want|wish|plan|bucket|verlang|wil|todo|to.?do|to visit|future|dream|droom/i;

export interface CsvPlace { country?: string; code?: string; city?: string; name?: string; lat?: number; lng?: number; year?: number; wish: boolean }

/** Rows of a CSV as places, using the header to find the columns. */
export function csvPlaces(rows: string[][]): CsvPlace[] {
  if (!rows.length) return [];
  const head = rows[0].map((h) => placeKey(h).replace(/[_\s]+/g, ' ').trim());
  const cols: Partial<Record<Col, number>> = {};
  for (const col of Object.keys(HEADERS) as Col[]) {
    const i = head.findIndex((h, j) => HEADERS[col].includes(h) && !Object.values(cols).includes(j));
    if (i >= 0) cols[col] = i;
  }
  const known = Object.keys(cols).length > 0;
  const body = known ? rows.slice(1) : rows;
  const out: CsvPlace[] = [];
  for (const r of body) {
    const get = (c: Col) => (cols[c] != null ? r[cols[c]!]?.trim() || undefined : undefined);
    if (!known) { for (const cell of r) if (cell) out.push({ country: cell, wish: false }); continue; }
    const num = (s?: string) => { const n = s != null ? Number(s.replace(',', '.')) : NaN; return Number.isFinite(n) ? n : undefined; };
    const lat = num(get('lat')), lng = num(get('lng'));
    const year = get('date')?.match(/\b(1[89]\d\d|20\d\d)\b/)?.[1];
    const status = get('status');
    // a "visited" / "been" column with yes/no values: skip the rows that are marked as not visited
    if ([get('status'), get('date')].some((v) => v != null && /^(false|no|nee|n|0|onwaar)$/i.test(v))) continue;
    out.push({
      country: get('country'), code: get('code'), city: get('city'), name: get('region'),
      ...(lat != null && lng != null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat !== 0 || lng !== 0) ? { lat, lng } : {}),
      ...(year ? { year: Number(year) } : {}),
      wish: !!status && WISH.test(status) && !/^(been|visited|geweest|yes|ja)$/i.test(status),
    });
  }
  return out;
}

/** Finds a country or territory by its name (Dutch, English or another spelling) or ISO code. */
export function countryMatcher(places: Country[]): (s: string) => string | null {
  const m = new Map<string, string>();
  for (const c of places) {
    for (const n of [c.id, c.cca2, c.name.en, c.name.nl, c.official?.en, c.official?.nl, ...(c.alt ?? [])]) {
      const k = n && placeKey(n).trim();
      if (k && !m.has(k)) m.set(k, c.id);
    }
  }
  const extra: Record<string, string> = { usa: 'USA', 'united states of america': 'USA', uk: 'GBR', 'great britain': 'GBR', holland: 'NLD', 'czech republic': 'CZE', 'ivory coast': 'CIV', 'south korea': 'KOR', 'north korea': 'PRK', russia: 'RUS', 'vatican city': 'VAT', 'the netherlands': 'NLD', 'turkiye': 'TUR' };
  return (s) => {
    const k = placeKey(s).trim();
    return m.get(k) ?? (extra[k] && m.has(placeKey(extra[k])) ? extra[k] : null);
  };
}

export interface CsvResolvers {
  /** Country of a town from GeoNames (by its centre). */
  townCountry: (row: PlaceRow) => string | null;
  /** Towns with this name (largest first), from the town search shards. */
  findTowns: (name: string) => Promise<PlaceRow[]>;
  /** Country and nearest town at a point (when the CSV has coordinates). */
  at?: (lat: number, lng: number) => { country: string | null; town: PlaceRow | null };
}

/** Resolves CSV places to countries and towns, in the same shape as a Timeline import so it can be reviewed alike. */
export async function csvSummary(places: Country[], items: CsvPlace[], r: CsvResolvers): Promise<ImportSummary & { wish: string[]; unknown: number }> {
  const match = countryMatcher(places);
  const cca2 = new Map(places.map((c) => [c.id, c.cca2?.toUpperCase()]));
  const countries = new Map<string, { y0: number | null; y1: number | null }>();
  const towns = new Map<string, ImportSummary['cities'][number]>();
  const wish = new Set<string>();
  let unknown = 0;
  const year = (cur: { y0: number | null; y1: number | null } | undefined, y?: number) => ({
    y0: y == null ? cur?.y0 ?? null : Math.min(cur?.y0 ?? y, y), y1: y == null ? cur?.y1 ?? null : Math.max(cur?.y1 ?? y, y),
  });
  for (const it of items) {
    let country = (it.code && match(it.code)) || (it.country && match(it.country)) || null;
    // a "name" column may hold a country (lists of countries) as well as a town or region
    if (!country && !it.city && it.name) country = match(it.name);
    let town: PlaceRow | null = null;
    const townName = it.city ?? (country && it.name && match(it.name) !== country ? it.name : undefined);
    if (it.lat != null && it.lng != null && r.at) {
      const hit = r.at(it.lat, it.lng);
      country ??= hit.country;
      town = hit.town;
    }
    if (townName) {
      const cands = await r.findTowns(townName);
      const want = country ? cca2.get(country) : undefined;
      const key = placeKey(townName).trim();
      const exact = cands.filter((c) => [c[1], c[6], c[7]].some((n) => n && placeKey(n) === key));
      const pool = exact.length ? exact : cands;
      town = (want ? pool.find((c) => c[2] === want) : pool[0]) ?? town;
      if (town && !country) country = r.townCountry(town);
    }
    if (!country && town) country = r.townCountry(town);
    if (!country) { unknown++; continue; }
    if (it.wish) { wish.add(country); continue; }
    countries.set(country, year(countries.get(country), it.year));
    if (town) {
      const id = String(town[0]);
      const cur = towns.get(id);
      const y = year(cur, it.year);
      // the shapes decide (a town in England belongs to England), unless that is another country than the CSV says
      // and the town's own code agrees with the CSV (Vatican City lies inside Italy's simplified shape)
      const cand = r.townCountry(town);
      const own = cand && cca2.get(cand) !== town[2] && cca2.get(country) === town[2] && !countsAs([cand]).has(country) ? country : cand ?? country;
      towns.set(id, { id, name: town[1], country: own, lat: town[3], lng: town[4], pop: town[5], days: 0, ...y });
    }
  }
  const ys = [...countries.values()].flatMap((c) => [c.y0, c.y1]).filter((y): y is number => y != null);
  return {
    points: items.length,
    countries: [...countries].map(([id, y]) => ({ id, days: 0, ...y, stayed: true })),
    cities: [...towns.values()].sort((a, b) => b.pop - a.pop),
    y0: ys.length ? Math.min(...ys) : null,
    y1: ys.length ? Math.max(...ys) : null,
    wish: [...wish].filter((id) => !countries.has(id)),
    unknown,
  };
}
