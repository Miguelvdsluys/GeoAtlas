import { useMemo } from 'react';
import { Plane } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { Flag } from '@/components/map/Silhouette';
import { WorldMap, type MapArea } from '@/components/map/WorldMap';
import { travelAreas, travelPlaceById } from '@/lib/overseas';
import { travelOverlap, type SocialTravel } from '@/lib/travel';

const BEEN = '#34c492';
const WISH = '#f0b84d';

/** A friend's travel map: where they have been, what you both visited and tips for your wish list. */
export function FriendTravel({ name: friend, travel }: { name: string; travel?: SocialTravel }) {
  const atlas = useAtlas();
  const { t, name } = useT();
  const mine = useProgress((s) => s.travel);
  const places = travelPlaceById(atlas);
  const areas = useMemo<MapArea[]>(() => travelAreas(atlas).map((a) => ({ id: a.id, geometry: a.geometry, label: name(a.country), flag: a.country.cca2, tiny: a.tiny, covers: a.covers })), [atlas, name]);
  const fills = useMemo(() => {
    const f: Record<string, string> = {};
    for (const id of travel?.wish ?? []) f[id] = WISH;
    for (const id of travel?.been ?? []) f[id] = BEEN;
    return f;
  }, [travel]);
  if (!travel || (!travel.been.length && !travel.wish.length)) return null;
  const { both, tips } = travelOverlap(mine, travel);
  const flags = (ids: string[]) => (
    <span className="flex flex-wrap gap-1">{ids.slice(0, 24).map((id) => { const c = places.get(id); return c ? <Flag key={id} code={c.cca2} className="h-4 w-6 rounded-sm" alt={name(c)} /> : null; })}</span>
  );
  return (
    <section className="mt-6 space-y-3 border-t border-line pt-5" data-testid="friend-travel">
      <h3 className="h-display flex items-center gap-2 text-lg"><Plane className="h-5 w-5 text-accent" />{t('travel.friendTitle', { name: friend, n: travel.been.length })}</h3>
      <div className="h-52 overflow-hidden rounded-xl border border-line"><WorldMap layer="plain" className="travel-map" fills={fills} areas={areas} showLabels={false} /></div>
      {both.length > 0 && <div className="text-sm"><div className="mb-1 font-semibold">{t('travel.both', { n: both.length })}</div>{flags(both)}</div>}
      {tips.length > 0 && <div className="text-sm"><div className="mb-1 font-semibold">{t('travel.tips', { name: friend })}</div>{flags(tips)}</div>}
    </section>
  );
}
