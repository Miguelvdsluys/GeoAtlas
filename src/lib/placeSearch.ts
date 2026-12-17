/**
 * Town search for "Mijn reizen": (almost) every town in the world (GeoNames, ~130,000 places with 1,000+ inhabitants
 * or a seat of government; built by scripts/build-places.mjs). The towns are split in shards by the first letter of
 * each word of their name, and a shard is only fetched once someone types that letter.
 */

/** [geonamesId, name, ISO2 country, lat, lng, population, Dutch name (or null)?, English name?] */
export type PlaceRow = [number, string, string, number, number, number, (string | null)?, string?];

const FOLD: Record<string, string> = { ø: 'o', œ: 'o', æ: 'a', ł: 'l', đ: 'd', ı: 'i' };
/** Lower case without accents, as used to build the shards (keep in sync with scripts/build-places.mjs). */
export function placeKey(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ß/g, 'ss').replace(/[øœæłđı]/g, (c) => FOLD[c]);
}
const WORDS = /[^a-z0-9\u00c0-\uffff]+/;
/** Shard file for a (folded) query: the first letter of its first word. */
export function shardOf(q: string): string | null {
  const w = placeKey(q).split(WORDS).find(Boolean);
  if (!w) return null;
  return w[0] >= 'a' && w[0] <= 'z' ? w[0] : '_';
}

interface Indexed { row: PlaceRow; keys: string[] }
const shards = new Map<string, Promise<Indexed[]>>();
/** Rows of one shard, with their folded names; fetched once. */
export function loadShard(key: string, fetcher: typeof fetch = fetch): Promise<Indexed[]> {
  let p = shards.get(key);
  if (!p) {
    p = fetcher(`${import.meta.env.BASE_URL || '/'}data/places/${key}.json`)
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json() as Promise<PlaceRow[]>; })
      .then((rows) => indexRows(rows));
    p.catch(() => shards.delete(key));
    shards.set(key, p);
  }
  return p;
}

export const indexRows = (rows: PlaceRow[]): Indexed[] => rows.map((row) => ({ row, keys: [placeKey(row[1]), ...(row[6] ? [placeKey(row[6])] : []), ...(row[7] ? [placeKey(row[7])] : [])] }));
/** Name to show: the Dutch name in Dutch, the English name in English, else the local name. */
export const placeLabel = (r: PlaceRow, lang: string) => (lang === 'nl' && r[6] ? r[6] : lang !== 'nl' && r[7] ? r[7] : r[1]);

/**
 * Best matches for a query: the whole name first (exact, then starts with), then a later word of the name
 * ("haag" finds Den Haag, "petersburg" Sint-Petersburg); larger towns first within each group.
 * Extra words narrow it down: "paris texas" or "paris us" match on the country name or code.
 */
export function searchPlaces(index: Indexed[], query: string, countryNames: (cc: string) => string[] = () => [], limit = 8): PlaceRow[] {
  const q = placeKey(query).trim().replace(/\s+/g, ' ');
  if (!q) return [];
  const scored: { row: PlaceRow; s: number }[] = [];
  for (const { row, keys } of index) {
    let s = score(keys, q);
    if (s < 0) {
      // "paris fr" / "paris frankrijk": the last word(s) may name the country
      const sp = q.lastIndexOf(' ');
      if (sp > 0) {
        const head = q.slice(0, sp), tail = q.slice(sp + 1);
        const hs = score(keys, head);
        if (hs >= 0 && (row[2].toLowerCase() === tail || countryNames(row[2]).some((n) => placeKey(n).startsWith(tail)))) s = hs;
      }
    }
    if (s >= 0) scored.push({ row, s });
  }
  // rows are stored largest first, and sort() is stable
  return scored.sort((a, b) => a.s - b.s).slice(0, limit).map((x) => x.row);
}

function score(keys: string[], q: string): number {
  let best = -1;
  for (const k of keys) {
    const s = k === q ? 0 : k.startsWith(q) ? 1 : wordStart(k, q) ? 2 : -1;
    if (s >= 0 && (best < 0 || s < best)) best = s;
  }
  return best;
}

function wordStart(k: string, q: string): boolean {
  for (let i = k.indexOf(q, 1); i > 0; i = k.indexOf(q, i + 1)) if (WORDS.test(k[i - 1])) return true;
  return false;
}
