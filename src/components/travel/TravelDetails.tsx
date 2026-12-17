/** What a number on a tile in "Mijn reizen" is made of: the countries, continents, wishes, area, towns or days. */
import { useMemo, type ReactNode } from 'react';
import { useAtlas } from '@/data/atlas';
import type { Country } from '@/data/types';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { Modal, ProgressBar } from '@/components/ui';
import { Flag } from '@/components/map/Silhouette';
import { countsAs, travelPlaceById } from '@/lib/overseas';
import { cityLabel } from '@/lib/timeline/places';
import { TRAVEL_CONTINENTS, travelIds, visitedCities } from '@/lib/travel';

export type TravelDetail = 'been' | 'continents' | 'wish' | 'area' | 'cities' | 'days';

export function TravelDetails({ kind, onClose, onShow }: { kind: TravelDetail | null; onClose: () => void; /** Show a country on the map. */ onShow?: (id: string) => void }) {
  const atlas = useAtlas();
  const tx = useT();
  const { t, name, num, lang } = tx;
  const travel = useProgress((s) => s.travel);
  const cities = useProgress((s) => s.cities);
  const places = travelPlaceById(atlas);
  const byName = (a: Country, b: Country) => name(a).localeCompare(name(b), lang);
  const been = useMemo(() => countsAs(travelIds(travel, 'been')), [travel]);
  const visited = useMemo(() => atlas.playable.filter((c) => been.has(c.id)), [atlas, been]);
  const playable = useMemo(() => new Set(atlas.playable.map((c) => c.id)), [atlas]);
  const extra = travelIds(travel, 'been').map((id) => places.get(id)).filter((c): c is Country => !!c && !playable.has(c.id)).sort(byName);

  const chip = (c: Country, after?: ReactNode) => (
    <li key={c.id}>
      <button type="button" className="flex items-center gap-1.5 rounded-full border border-line bg-surface py-1 pl-1.5 pr-2.5 text-sm hover:border-accent/60"
        onClick={() => { onShow?.(c.id); onClose(); }}>
        <Flag code={c.cca2} className="h-4 w-6 rounded-sm" />
        <span className="font-semibold">{name(c)}</span>
        {after}
      </button>
    </li>
  );
  const chips = (list: Country[]) => <ul className="flex flex-wrap gap-2">{list.map((c) => chip(c))}</ul>;
  const empty = (text: string) => <p className="text-sm text-muted">{text}</p>;

  let title = '';
  let body: ReactNode = null;
  if (kind === 'been') {
    title = t('travel.detailBeen', { n: num(visited.length) });
    body = visited.length || extra.length ? (
      <div className="space-y-4">
        {TRAVEL_CONTINENTS.map((k) => {
          const list = visited.filter((c) => c.continent === k).sort(byName);
          return list.length ? <div key={k} className="space-y-2"><h3 className="font-semibold">{tx.continent(k)} <span className="text-muted">({list.length})</span></h3>{chips(list)}</div> : null;
        })}
        {extra.length > 0 && <div className="space-y-2"><h3 className="font-semibold">{t('travel.detailPlaces')} <span className="text-muted">({extra.length})</span></h3>{chips(extra)}</div>}
      </div>
    ) : empty(t('travel.emptyBeen'));
  } else if (kind === 'continents') {
    title = t('travel.continents');
    body = (
      <div className="space-y-5">
        {TRAVEL_CONTINENTS.map((k) => {
          const all = atlas.playable.filter((c) => c.continent === k);
          const list = all.filter((c) => been.has(c.id)).sort(byName);
          return (
            <div key={k} className="space-y-2">
              <div className="flex justify-between text-sm"><span className="font-semibold">{tx.continent(k)}</span><span className="tabular-nums text-muted">{list.length}/{all.length}</span></div>
              <ProgressBar value={all.length ? list.length / all.length : 0} color="bg-good" />
              {list.length ? chips(list) : <p className="text-xs text-faint">{t('travel.detailNone')}</p>}
            </div>
          );
        })}
      </div>
    );
  } else if (kind === 'wish') {
    const list = travelIds(travel, 'wish').map((id) => places.get(id)).filter((c): c is Country => !!c).sort(byName);
    title = t('travel.wishList', { n: num(list.length) });
    body = list.length ? chips(list) : empty(t('travel.emptyWish'));
  } else if (kind === 'area') {
    const list = [...visited].sort((a, b) => (b.area ?? 0) - (a.area ?? 0));
    const max = list[0]?.area ?? 1;
    title = t('travel.area');
    body = list.length ? (
      <ul className="space-y-2">
        {list.map((c) => (
          <li key={c.id}>
            <button type="button" className="flex w-full items-center gap-2 text-left text-sm" onClick={() => { onShow?.(c.id); onClose(); }}>
              <Flag code={c.cca2} className="h-3.5 w-5 shrink-0 rounded-sm" />
              <span className="w-28 shrink-0 truncate font-semibold sm:w-36">{name(c)}</span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full bg-good" style={{ width: `${Math.max(3, ((c.area ?? 0) / max) * 100)}%` }} /></span>
              <span className="w-20 shrink-0 text-right tabular-nums text-muted">{tx.compact(c.area ?? 0)} km²</span>
            </button>
          </li>
        ))}
      </ul>
    ) : empty(t('travel.emptyBeen'));
  } else if (kind === 'cities') {
    const list = visitedCities(cities);
    const groups = new Map<string, typeof list>();
    for (const e of list) groups.set(e[1].c, [...(groups.get(e[1].c) ?? []), e]);
    const order = [...groups].sort((a, b) => b[1].length - a[1].length);
    title = t('tl.cityList', { n: num(list.length) });
    body = list.length ? (
      <div className="space-y-4">
        {order.map(([cid, towns]) => {
          const c = places.get(cid);
          return (
            <div key={cid} className="space-y-2">
              <h3 className="flex items-center gap-2 font-semibold"><Flag code={c?.cca2} className="h-3.5 w-5 rounded-sm" />{c ? name(c) : cid} <span className="text-muted">({towns.length})</span></h3>
              <p className="text-sm">{towns.map(([, e]) => cityLabel(atlas, lang, e)).sort((a, b) => a.localeCompare(b, lang)).join(' · ')}</p>
            </div>
          );
        })}
      </div>
    ) : empty(t('city.empty'));
  } else if (kind === 'days') {
    const list = Object.entries(travel ?? {}).filter(([id, e]) => e.s === 'been' && e.d && places.has(id)).sort((a, b) => (b[1].d ?? 0) - (a[1].d ?? 0));
    title = t('tl.travelDays');
    body = (
      <ul className="flex flex-wrap gap-2">
        {list.map(([id, e]) => chip(places.get(id)!, <span className="text-xs tabular-nums text-muted">{t('tl.days', { n: e.d! })}</span>))}
      </ul>
    );
  }
  return <Modal open={!!kind} onClose={onClose} title={title} wide>{body}</Modal>;
}
