/** Fun facts about the countries you visited (population, languages, time zones, hemispheres, distances, …). */
import { useMemo, type ReactNode } from 'react';
import { Clock, Coins, Compass, Globe2, Languages, Mountain, Plane, Ruler, Users } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import type { Country } from '@/data/types';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { Flag } from '@/components/map/Silhouette';
import { travelIds } from '@/lib/travel';
import { travelFacts, type TravelFacts } from '@/lib/travelFacts';

export function hemiCount(h: TravelFacts['hemispheres']) {
  return [h.n, h.s, h.e, h.w].filter(Boolean).length;
}

export function TravelFactsCard() {
  const atlas = useAtlas();
  const tx = useT();
  const { t, name, num } = tx;
  const travel = useProgress((s) => s.travel);
  const f = useMemo(() => travelFacts(atlas, travelIds(travel, 'been')), [atlas, travel]);
  if (f.countries < 2) return null;
  const flagName = (c?: Country) => c && <span className="inline-flex items-center gap-1"><Flag code={c.cca2} className="h-3 w-4 rounded-sm" />{name(c)}</span>;
  const tile = (icon: ReactNode, label: string, value: ReactNode, sub?: ReactNode, wide = false) => (
    <div className={`rounded-2xl border border-line p-3 ${wide ? 'col-span-2' : ''}`}>
      <div className="flex items-center gap-1.5 text-xs text-muted">{icon}{label}</div>
      <div className="mt-1 font-display text-lg font-semibold leading-tight">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
    </div>
  );
  const hemi = (on: boolean, l: string) => <span className={`grid h-7 w-7 place-items-center rounded-full text-xs font-bold ${on ? 'bg-good text-white' : 'bg-line text-muted'}`}>{l}</span>;
  return (
    <section className="card card-pad space-y-4" data-testid="travel-facts">
      <h2 className="h-display text-xl">{t('facts.title')}</h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {tile(<Users className="h-3.5 w-3.5" />, t('facts.population'), tx.compact(f.population), t('facts.popShare', { pct: Math.round(f.popShare * 100) }))}
        {tile(<Ruler className="h-3.5 w-3.5" />, t('travel.area'), `${tx.compact(f.area)} km²`, t('facts.areaShare', { pct: Math.round((f.area / 134_000_000) * 100) }))}
        {tile(<Languages className="h-3.5 w-3.5" />, t('facts.languages'), num(f.languages))}
        {tile(<Coins className="h-3.5 w-3.5" />, t('facts.currencies'), num(f.currencies))}
        {tile(<Clock className="h-3.5 w-3.5" />, t('facts.timezones'), num(f.timezones))}
        {tile(<Globe2 className="h-3.5 w-3.5" />, t('facts.hemispheres'),
          <span className="flex gap-1">{hemi(f.hemispheres.n, t('facts.n'))}{hemi(f.hemispheres.s, t('facts.s'))}{hemi(f.hemispheres.w, t('facts.w'))}{hemi(f.hemispheres.e, t('facts.e'))}</span>,
          hemiCount(f.hemispheres) === 4 ? t('facts.allHemis') : undefined)}
        {tile(<Mountain className="h-3.5 w-3.5" />, t('facts.landlocked'), num(f.landlocked))}
        {f.farthest && tile(<Plane className="h-3.5 w-3.5" />, t('facts.farthest'), `${num(Math.round(f.farthest.km))} km`,
          <span className="flex flex-wrap items-center gap-1">{flagName(f.farthest.a)} ↔ {flagName(f.farthest.b)}</span>, true)}
        {f.nsKm > 0 && tile(<Compass className="h-3.5 w-3.5" />, t('facts.ns'), `${num(Math.round(f.nsKm))} km`,
          <span className="flex flex-wrap items-center gap-1">{flagName(f.north)} ↔ {flagName(f.south)}</span>)}
        {f.ewKm > 0 && tile(<Compass className="h-3.5 w-3.5" />, t('facts.ew'), `${num(Math.round(f.ewKm))} km`,
          <span className="flex flex-wrap items-center gap-1">{flagName(f.west)} ↔ {flagName(f.east)}</span>)}
        {f.biggest && f.smallest && tile(<Ruler className="h-3.5 w-3.5" />, t('facts.bigSmall'),
          <span className="flex flex-wrap items-center gap-1 text-base">{flagName(f.biggest)} / {flagName(f.smallest)}</span>,
          t('facts.bigSmallSub', { a: tx.compact(f.biggest.area ?? 0), b: tx.compact(f.smallest.area ?? 0) }), true)}
      </div>
      <p className="text-xs text-faint">{t('facts.note')}</p>
    </section>
  );
}
