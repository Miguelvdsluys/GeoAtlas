import { useMemo } from 'react';
import { useAtlas } from '@/data/atlas';
import type { AtlasData } from '@/data/types';
import { useProgress } from '@/state/progress';
import { countryMastery } from '@/lib/srs';
import { DISCOVERED_LEVEL } from '@/lib/explore';
import { zoneOffsetMinutes, koppenColor } from '@/lib/geo';
import { politicalColoring, MASTERY_COLORS, ramp, DENSITY_STOPS, ELEV_STOPS, TZ_COLORS, densityT, elevT, tzBand, FOG } from '@/lib/mapUtil';
import type { MapLayer } from './WorldMap';

const COLORING = new WeakMap<object, Map<string, number>>();
function cachedColoring(atlas: AtlasData) {
  let c = COLORING.get(atlas);
  if (!c) { c = politicalColoring(atlas.countries); COLORING.set(atlas, c); }
  return c;
}

/**
 * The CSS colour of every country for a map layer. Shared by the flat map and the globe, so a layer always looks
 * the same on both. The globe draws on a canvas and resolves the CSS variables itself (see resolveColor).
 */
export function useCountryFill(layer: MapLayer, fills?: Record<string, string>): (id: string) => string {
  const atlas = useAtlas();
  const items = useProgress((s) => (layer === 'knowledge' || layer === 'explore' ? s.items : null));
  const coloring = useMemo(() => cachedColoring(atlas), [atlas]);
  return useMemo(() => {
    const masteryCache = new Map<string, number>();
    const exploreSeen = new Set<string>();
    if (items) for (const c of atlas.playable) {
      const m = countryMastery(items, c.id);
      masteryCache.set(c.id, m.level);
      if (m.attempts > 0) exploreSeen.add(c.id);
    }
    const now = new Date();
    return (id: string): string => {
      if (fills?.[id]) return fills[id];
      const c = atlas.byId.get(id);
      if (!c || c.status === 'special') return 'var(--land-special)';
      switch (layer) {
        case 'plain': return 'var(--land)';
        case 'political': return c.sovereign ? `var(--pol-${coloring.get(id) ?? 0})` : 'var(--land-territory)';
        case 'knowledge': return c.sovereign ? MASTERY_COLORS[masteryCache.get(id) ?? 0] : 'var(--land-territory)';
        case 'explore': {
          if (!c.sovereign) return FOG;
          const l = masteryCache.get(id) ?? 0;
          const pol = `var(--pol-${coloring.get(id) ?? 0})`;
          return l >= DISCOVERED_LEVEL ? pol : exploreSeen.has(id) ? `color-mix(in srgb, ${pol} 40%, ${FOG})` : FOG;
        }
        case 'density': return c.density != null ? ramp(DENSITY_STOPS, densityT(c.density)) : 'var(--land-territory)';
        case 'terrain': return c.highest ? ramp(ELEV_STOPS, elevT(c.highest.elevation)) : 'var(--land-territory)';
        case 'timezones': {
          const off = c.capitalTz ? zoneOffsetMinutes(c.capitalTz, now) : c.timezones[0] ?? null;
          return off == null ? 'var(--land-territory)' : TZ_COLORS[tzBand(off)];
        }
        case 'physical': return c.climate[0] ? `color-mix(in srgb, ${koppenColor(c.climate[0].k)} 55%, var(--land-physical))` : 'var(--land-physical)';
        case 'climate': return 'transparent';
        case 'water': case 'mountains': return 'var(--land-muted)';
        default: return 'var(--land)';
      }
    };
  }, [atlas, layer, fills, coloring, items]);
}
