import type { AtlasData, Country } from '@/data/types';
import type { T } from '@/i18n';
import { bearing, compass, hemispheres } from './geo';
import { ENCLAVES } from '@/data/curated';

function rankBy(atlas: AtlasData, c: Country, get: (x: Country) => number | null | undefined): number | null {
  const v = get(c);
  if (v == null) return null;
  return atlas.playable.filter((x) => (get(x) ?? -Infinity) > v).length + 1;
}

/** Data-derived, verifiable facts about a country. */
export function countryFacts(atlas: AtlasData, c: Country, tx: T): string[] {
  const { t, name } = tx;
  const out: string[] = [];
  if (!c.sovereign) return out;
  const n = atlas.playable.length;
  const ar = rankBy(atlas, c, (x) => x.area);
  const pr = rankBy(atlas, c, (x) => x.population?.value);
  if (ar && ar <= 20) out.push(t('fact.areaRank', { country: name(c), n: ar }));
  else if (ar && ar > n - 20) out.push(t('fact.areaSmall', { country: name(c), n: n - ar + 1 }));
  if (pr && pr <= 20) out.push(t('fact.popRank', { country: name(c), n: pr }));
  const dr = rankBy(atlas, c, (x) => x.density);
  if (dr && dr <= 15) out.push(t('fact.denseRank', { country: name(c), n: dr }));
  if (c.landlocked) {
    const doubly = c.borders.length > 0 && c.borders.every((b) => atlas.byId.get(b)?.landlocked);
    out.push(doubly ? t('fact.doubleLandlocked', { country: name(c) }) : t('fact.landlocked', { country: name(c) }));
  }
  if (ENCLAVES[c.id]) out.push(t('fact.enclave', { country: name(c), host: name(atlas.byId.get(ENCLAVES[c.id])) }));
  if (c.borders.length >= 9) out.push(t('fact.manyNeighbors', { country: name(c), n: c.borders.length }));
  if (!c.borders.length && !c.landlocked) out.push(t('fact.island', { country: name(c) }));
  if (c.timezones.length >= 3) out.push(t('fact.timezones', { country: name(c), n: c.timezones.length }));
  const hr = rankBy(atlas, c, (x) => x.highest?.elevation);
  if (c.highest && hr && hr <= 10) out.push(t('fact.highRank', { country: name(c), n: hr, peak: c.highest.name }));
  if (c.highest && c.highest.elevation < 100) out.push(t('fact.flat', { country: name(c), m: c.highest.elevation }));
  const h = hemispheres(c);
  if (h.ns === 'both') out.push(t('fact.equator', { country: name(c) }));
  if (c.capitals.length > 1) out.push(t('fact.multiCapital', { country: name(c), n: c.capitals.length }));
  if (c.climate[0] && c.climate[0].p >= 0.95) out.push(t('fact.oneClimate', { country: name(c), climate: tx.koppen(c.climate[0].k) }));
  return out;
}

/** Direction of each neighbour as seen from the country. */
export function relativeLocation(atlas: AtlasData, c: Country): { id: string; dir: string }[] {
  return c.borders.map((b) => {
    const o = atlas.byId.get(b);
    if (!o) return null;
    return { id: b, dir: compass(bearing(c.centroid, o.centroid)) };
  }).filter(Boolean) as { id: string; dir: string }[];
}
