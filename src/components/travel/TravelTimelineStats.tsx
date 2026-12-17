/**
 * Towns and travel statistics in "Mijn reizen" (from Google Maps Timeline imports). Everything shown here is private:
 * towns, day counts and years are not part of the travel document friends can read.
 */
import { useMemo, useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend } from 'recharts';
import { Building2, CalendarDays, ChevronDown, Lock, MapPin, Trash2, X } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { StatCard, toast } from '@/components/ui';
import { Flag } from '@/components/map/Silhouette';
import { travelPlaceById } from '@/lib/overseas';
import { cityLabel } from '@/lib/timeline/places';
import { timelineStats, visitedCities, type CityEntry } from '@/lib/travel';
import { BEEN_FILL, WISH_FILL } from '@/lib/travelColors';
import type { TravelDetail } from './TravelDetails';
import { kmBetween } from '@/lib/travelFacts';

const tip = { background: 'rgb(var(--surface))', border: '1px solid rgb(var(--line))', borderRadius: 12, fontSize: 12 };
const tick = { fontSize: 11, fill: 'rgb(var(--muted))' };

export function TravelTimelineStats({ onTile }: { onTile?: (kind: TravelDetail) => void } = {}) {
  const atlas = useAtlas();
  const tx = useT();
  const { t, name, num, lang } = tx;
  const cn = (c: { n: string; lat: number; lng: number }) => cityLabel(atlas, lang, c);
  const travel = useProgress((s) => s.travel);
  const cities = useProgress((s) => s.cities);
  const removeCity = useProgress((s) => s.removeCity);
  const clearTravelDetails = useProgress((s) => s.clearTravelDetails);
  const places = travelPlaceById(atlas);
  const st = useMemo(() => timelineStats(travel, cities), [travel, cities]);
  const list = useMemo(() => visitedCities(cities), [cities]);
  const [open, setOpen] = useState<Set<string>>(new Set());
  // the two towns furthest apart (the largest 800 towns, to keep it quick)
  const far = useMemo(() => {
    const towns = [...list].sort((a, b) => (b[1].pop ?? 0) - (a[1].pop ?? 0)).slice(0, 800).map(([, e]) => e);
    let best: { a: CityEntry; b: CityEntry; km: number } | null = null;
    for (let i = 0; i < towns.length; i++) for (let j = i + 1; j < towns.length; j++) {
      const km = kmBetween(towns[i], towns[j]);
      if (!best || km > best.km) best = { a: towns[i], b: towns[j], km };
    }
    return best;
  }, [list]);
  const groups = useMemo(() => {
    const m = new Map<string, [string, CityEntry][]>();
    for (const e of list) m.set(e[1].c, [...(m.get(e[1].c) ?? []), e]);
    return [...m].sort((a, b) => b[1].length - a[1].length);
  }, [list]);
  if (!st.cities && !st.days && !st.perYear.length) return null;

  const country = (id: string) => places.get(id);
  const bar = (label: string, value: number, max: number, flag?: string | null) => (
    <div className="flex items-center gap-2 text-sm" key={label}>
      {flag !== undefined && <Flag code={flag} className="h-3.5 w-5 shrink-0 rounded-sm" />}
      <span className="w-28 shrink-0 truncate font-semibold sm:w-36">{label}</span>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full" style={{ width: `${Math.max(4, (value / max) * 100)}%`, background: BEEN_FILL }} /></div>
      <span className="w-14 shrink-0 text-right tabular-nums text-muted">{num(value)}</span>
    </div>
  );
  const extreme = (label: string, c: CityEntry | undefined, wide = false) => c && (
    <div className={`rounded-2xl border border-line p-3 ${wide ? 'col-span-2' : ''}`} key={label}>
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-0.5 flex items-center gap-1.5 font-semibold"><Flag code={country(c.c)?.cca2} className="h-3.5 w-5 rounded-sm" /><span className="truncate">{cn(c)}</span></div>
    </div>
  );
  const gap = (label: string, a?: CityEntry, b?: CityEntry) => a && b && a !== b && (
    <div className="col-span-2 -mt-1 flex items-center justify-center gap-2 text-xs text-muted" key={label}>
      <span className="h-px flex-1 bg-line" /><span>{label}: <span className="font-semibold tabular-nums text-ink">{num(Math.round(kmBetween(a, b)))} km</span></span><span className="h-px flex-1 bg-line" />
    </div>
  );
  const hasDetails = st.days > 0 || st.perYear.length > 0;

  return (
    <section className="card card-pad space-y-5" data-testid="travel-timeline-stats">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="h-display text-xl">{t('tl.statsTitle')}</h2>
        <span className="flex items-center gap-1.5 text-xs text-muted"><Lock className="h-3.5 w-3.5" />{t('tl.privateNote')}</span>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <StatCard onClick={onTile && (() => onTile('cities'))} testId="travel-tile-cities" icon={<Building2 className="h-5 w-5" />} label={t('tl.cityCount')} value={num(st.cities)} />
        {st.days > 0 && <StatCard onClick={onTile && (() => onTile('days'))} icon={<CalendarDays className="h-5 w-5" />} label={t('tl.travelDays')} value={num(st.days)} sub={st.years ? t('tl.yearsSpan', { n: st.years }) : undefined} />}
      </div>

      {st.perYear.length > 1 && (
        <div>
          <h3 className="mb-2 font-semibold">{t('tl.perYear')}</h3>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={st.perYear} margin={{ left: -20, right: 4 }}>
                <XAxis dataKey="year" tickLine={false} axisLine={false} tick={tick} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={tick} />
                <Tooltip contentStyle={tip} cursor={{ fill: 'rgb(var(--line) / 0.4)' }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="countries" name={t('tl.perYearCountries')} fill={BEEN_FILL} radius={[4, 4, 0, 0]} />
                <Bar dataKey="cities" name={t('tl.perYearCities')} fill={WISH_FILL} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {st.topCountries.length > 0 && (
          <div className="space-y-2">
            <h3 className="font-semibold">{t('tl.topCountries')}</h3>
            {st.topCountries.map((c) => { const p = country(c.id); return p ? bar(name(p), c.d, st.topCountries[0].d, p.cca2) : null; })}
          </div>
        )}
        {st.topCities.length > 0 && (
          <div className="space-y-2">
            <h3 className="font-semibold">{t('tl.topCities')}</h3>
            {st.topCities.map((c) => { const e = cities?.[c.id]; return bar(e ? cn(e) : c.n, c.d, st.topCities[0].d, country(c.c)?.cca2 ?? null); })}
          </div>
        )}
        {st.citiesPerCountry.length > 1 && (
          <div className="space-y-2">
            <h3 className="font-semibold">{t('tl.citiesPerCountry')}</h3>
            {st.citiesPerCountry.map((c) => { const p = country(c.id); return p ? bar(name(p), c.n, st.citiesPerCountry[0].n, p.cca2) : null; })}
          </div>
        )}
        {st.cities > 1 && (
          <div className="space-y-2">
            <h3 className="font-semibold">{t('tl.extremes')}</h3>
            <div className="grid grid-cols-2 gap-2">
              {extreme(t('tl.north'), st.extremes.north)}
              {extreme(t('tl.south'), st.extremes.south)}
              {gap(t('tl.nsGap'), st.extremes.north, st.extremes.south)}
              {extreme(t('tl.west'), st.extremes.west)}
              {extreme(t('tl.east'), st.extremes.east)}
              {gap(t('tl.ewGap'), st.extremes.west, st.extremes.east)}
              {far && (
                <div className="col-span-2 rounded-2xl border border-line p-3" data-testid="city-farthest">
                  <div className="text-xs text-muted">{t('tl.farthest')}</div>
                  <div className="mt-0.5 font-semibold">{cn(far.a)} ↔ {cn(far.b)} <span className="font-normal text-muted">· {num(Math.round(far.km))} km</span></div>
                </div>
              )}
              {extreme(t('tl.biggest'), st.extremes.biggest, true)}
            </div>
          </div>
        )}
      </div>

      {list.length > 0 && (
        <div className="space-y-2" data-testid="city-groups">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold">{t('tl.cityList', { n: num(list.length) })}</h3>
            {groups.length > 1 && (
              <button className="btn-ghost h-7 px-2 text-xs" onClick={() => setOpen(open.size ? new Set() : new Set(groups.map(([id]) => id)))}>
                {open.size ? t('tl.collapseAll') : t('tl.expandAll')}
              </button>
            )}
          </div>
          <ul className="space-y-1.5">
            {groups.map(([cid, towns]) => {
              const p = country(cid);
              const isOpen = open.has(cid) || groups.length === 1;
              return (
                <li key={cid} className="rounded-2xl border border-line">
                  <button type="button" className="flex w-full items-center gap-2 px-3 py-2 text-left" aria-expanded={isOpen}
                    onClick={() => { const n = new Set(open); if (n.has(cid)) n.delete(cid); else n.add(cid); setOpen(n); }}>
                    <Flag code={p?.cca2} className="h-4 w-6 shrink-0 rounded-sm" />
                    <span className="min-w-0 flex-1 truncate font-semibold">{p ? name(p) : cid || '?'}</span>
                    <span className="text-sm tabular-nums text-muted">{num(towns.length)}</span>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-muted transition ${isOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {isOpen && (
                    <ul className="flex flex-wrap gap-2 px-3 pb-3">
                      {towns.map(([id, c]) => (
                        <li key={id} className="flex items-center gap-1.5 rounded-full border border-line bg-surface py-1 pl-2 pr-1 text-sm">
                          <MapPin className="h-3.5 w-3.5 text-muted" />
                          <span className="font-semibold">{cn(c)}</span>
                          {c.d ? <span className="text-xs tabular-nums text-muted">{c.d}d</span> : null}
                          <button className="btn-ghost h-6 w-6 p-0" onClick={() => removeCity(id)} aria-label={t('common.remove')}><X className="h-3.5 w-3.5" /></button>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {hasDetails && (
        <button className="btn-ghost h-8 px-2 text-xs text-muted" onClick={() => { clearTravelDetails(); toast({ title: t('tl.clearDetailsDone') }); }}>
          <Trash2 className="h-3.5 w-3.5" />{t('tl.clearDetails')}
        </button>
      )}
    </section>
  );
}
