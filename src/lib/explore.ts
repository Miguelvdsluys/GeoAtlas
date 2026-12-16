import type { AtlasData } from '@/data/types';
import type { ItemStat } from '@/lib/srs';
import { countryMastery } from '@/lib/srs';

/**
 * Discovery map ("fog of war"): every country starts under fog. Practise it and the fog thins; know it well
 * (mastery level 3 or more) and it is fully discovered.
 */
export type Discovery = 0 | 1 | 2; // fog, thinning, discovered
export const DISCOVERED_LEVEL = 3;

export function discovery(items: Record<string, ItemStat>, id: string): Discovery {
  const m = countryMastery(items, id);
  if (m.level >= DISCOVERED_LEVEL) return 2;
  return m.attempts > 0 ? 1 : 0;
}

export function discoveryStats(atlas: AtlasData, items: Record<string, ItemStat>): { discovered: number; seen: number; total: number } {
  let discovered = 0, seen = 0;
  for (const c of atlas.playable) {
    const d = discovery(items, c.id);
    if (d === 2) discovered++;
    if (d >= 1) seen++;
  }
  return { discovered, seen, total: atlas.playable.length };
}
