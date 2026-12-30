import type { AtlasData } from '@/data/types';
import type { T } from '@/i18n';
import { CITY_FACTS } from '@/data/cityFacts';
import { bestMatch, normalize } from './fuzzy';

export interface CityName { id: string; label: string; spell: string[] }

const BIG = 1_000_000;
const cache = new WeakMap<AtlasData, Map<string, CityName[]>>();

/** Cities to suggest while typing: those of the quiz, every capital and other cities of a million people, by name. */
export function cityNames(atlas: AtlasData, tx: Pick<T, 'lang' | 'city' | 'capital'>): CityName[] {
  let byLang = cache.get(atlas);
  if (!byLang) { byLang = new Map(); cache.set(atlas, byLang); }
  const known = byLang.get(tx.lang);
  if (known) return known;
  const out = new Map<string, CityName>();
  const taken = new Set<string>();
  const add = (label: string, spell: string[]) => {
    const keys = [label, ...spell].map(normalize).filter(Boolean);
    if (!keys.length || keys.some((k) => taken.has(k))) return;
    keys.forEach((k) => taken.add(k));
    out.set(keys[0], { id: keys[0], label, spell: [...new Set([label, ...spell])] });
  };
  for (const c of CITY_FACTS) add(tx.lang === 'nl' ? c.nl : c.en, [c.nl, c.en, ...c.alt]);
  for (const c of atlas.playable) for (const cap of c.capitals) add(tx.capital(cap), [cap.nl, cap.en, ...cap.alt]);
  for (const c of atlas.playable) for (const ci of c.cities) if (ci.pop >= BIG) add(tx.city(ci), [ci.name, ...(ci.nl ? [ci.nl] : [])]);
  const list = [...out.values()];
  byLang.set(tx.lang, list);
  return list;
}

/** Is the typed city the one asked for? The nearest name counts, so a typo that spells another city is wrong. */
export function isCity(text: string, accepted: string[], names: CityName[]): boolean {
  const right = new Set(accepted.map(normalize));
  if (right.has(normalize(text))) return true;
  const m = bestMatch(text, names, (n) => n.spell);
  return !!m && m.item.spell.some((s) => right.has(normalize(s)));
}
