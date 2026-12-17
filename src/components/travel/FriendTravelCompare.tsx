/**
 * You and a friend side by side in "Mijn reizen": one map with where you both went and where only one of you went,
 * the numbers next to each other, and tips from each other's wish lists. Uses only shared countries.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { Crown } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { Seg } from '@/components/ui';
import { Flag } from '@/components/map/Silhouette';
import { WorldMap, type MapArea } from '@/components/map/WorldMap';
import { countsAs, travelAreas, travelPlaceById } from '@/lib/overseas';
import { travelIds, visitedCities, type SharedTown, type SocialTravel } from '@/lib/travel';
import { townFacts, travelCompare, travelFacts } from '@/lib/travelFacts';
import { cityLabel } from '@/lib/timeline/places';
import { BEEN_FILL } from '@/lib/travelColors';
import { hemiCount } from './TravelFactsCard';

export const BOTH_FILL = '#8b7cf6';
export const THEM_FILL = '#4aa3df';

export function FriendTravelCompare({ name: friend, travel, towns }: { name: string; travel: SocialTravel; towns?: SharedTown[] }) {
  const atlas = useAtlas();
  const tx = useT();
  const { t, name, num } = tx;
  const mine = useProgress((s) => s.travel);
  const places = travelPlaceById(atlas);
  const myBeen = useMemo(() => travelIds(mine, 'been'), [mine]);
  const me = useMemo(() => travelFacts(atlas, myBeen), [atlas, myBeen]);
  const them = useMemo(() => travelFacts(atlas, travel.been), [atlas, travel.been]);
  const cmp = useMemo(() => travelCompare(myBeen, travel.been, atlas), [myBeen, travel.been, atlas]);
  const [tab, setTab] = useState<'both' | 'me' | 'them'>('both');
  const [townTab, setTownTab] = useState<'both' | 'me' | 'them'>('both');
  const cities = useProgress((s) => s.cities);
  const myTowns = useMemo<SharedTown[]>(() => visitedCities(cities).map(([i, e]) => ({ i, n: e.n, c: e.c, la: e.lat, lo: e.lng, p: e.pop })), [cities]);
  const tf = useMemo(() => (towns ? { me: townFacts(myTowns), them: townFacts(towns) } : null), [myTowns, towns]);
  const townSets = useMemo(() => {
    if (!towns) return null;
    const mine = new Map(myTowns.map((x) => [x.i, x])), theirs = new Map(towns.map((x) => [x.i, x]));
    return {
      both: myTowns.filter((x) => theirs.has(x.i)),
      me: myTowns.filter((x) => !theirs.has(x.i)),
      them: towns.filter((x) => !mine.has(x.i)),
    };
  }, [myTowns, towns]);
  const tn = (x: SharedTown) => cityLabel(atlas, tx.lang, { n: x.n, lat: x.la, lng: x.lo });
  const areas = useMemo<MapArea[]>(() => travelAreas(atlas).map((a) => ({ id: a.id, geometry: a.geometry, label: name(a.country), flag: a.country.cca2, tiny: a.tiny, covers: a.covers })), [atlas, name]);
  const fills = useMemo(() => {
    const f: Record<string, string> = {};
    const a = countsAs(myBeen), b = countsAs(travel.been);
    for (const id of new Set([...a, ...b])) f[id] = a.has(id) && b.has(id) ? BOTH_FILL : a.has(id) ? BEEN_FILL : THEM_FILL;
    return f;
  }, [myBeen, travel.been]);
  const myWish = new Set(travelIds(mine, 'wish'));
  const tipsForMe = travel.been.filter((id) => myWish.has(id));
  const tipsForThem = travel.wish.filter((id) => countsAs(myBeen).has(id));

  const row = (label: string, a: number, b: number, fmt: (n: number) => ReactNode = (n) => num(n)) => (
    <tr key={label} className="border-t border-line">
      <td className={`py-1.5 pr-2 text-right tabular-nums ${a > b ? 'font-bold text-good' : ''}`}>{a > b && <Crown className="mr-1 inline h-3.5 w-3.5 text-warn" />}{fmt(a)}</td>
      <td className="px-2 py-1.5 text-center text-xs text-muted">{label}</td>
      <td className={`py-1.5 pl-2 tabular-nums ${b > a ? 'font-bold text-good' : ''}`}>{fmt(b)}{b > a && <Crown className="ml-1 inline h-3.5 w-3.5 text-warn" />}</td>
    </tr>
  );
  const flags = (ids: string[]) => ids.length
    ? <ul className="flex flex-wrap gap-1.5">{ids.map((id) => { const c = places.get(id); return c ? <li key={id} className="flex items-center gap-1 rounded-full border border-line py-0.5 pl-1 pr-2 text-xs"><Flag code={c.cca2} className="h-3 w-4 rounded-sm" />{name(c)}</li> : null; })}</ul>
    : <p className="text-xs text-muted">{t('cmp.none')}</p>;
  const list = tab === 'both' ? cmp.both : tab === 'me' ? cmp.onlyMe : cmp.onlyThem;

  return (
    <div className="space-y-4" data-testid="friend-travel-compare">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm">{t('cmp.match', { pct: Math.round(cmp.match * 100), n: cmp.both.length })}</div>
        <div className="flex flex-wrap gap-3 text-xs text-muted">
          <span className="flex items-center gap-1"><span className="h-2.5 w-4 rounded-sm" style={{ background: BOTH_FILL }} />{t('cmp.both')}</span>
          <span className="flex items-center gap-1"><span className="h-2.5 w-4 rounded-sm" style={{ background: BEEN_FILL }} />{t('cmp.onlyMe')}</span>
          <span className="flex items-center gap-1"><span className="h-2.5 w-4 rounded-sm" style={{ background: THEM_FILL }} />{t('cmp.onlyThem', { name: friend })}</span>
        </div>
      </div>
      <div className="h-56 overflow-hidden rounded-xl border border-line sm:h-72"><WorldMap layer="plain" className="travel-map" fills={fills} areas={areas} showLabels={false} /></div>

      <table className="w-full text-sm">
        <thead>
          <tr><th className="pb-1 pr-2 text-right font-semibold">{t('friends.you')}</th><th /><th className="pb-1 pl-2 text-left font-semibold">{friend}</th></tr>
        </thead>
        <tbody>
          {row(t('travel.countries'), me.countries, them.countries)}
          {row(t('travel.continents'), me.continents, them.continents, (n) => `${n}/6`)}
          {row(t('travel.area'), me.area, them.area, (n) => `${tx.compact(n)} km²`)}
          {row(t('facts.popShort'), me.popShare, them.popShare, (n) => `${Math.round(n * 100)}%`)}
          {row(t('facts.languages'), me.languages, them.languages)}
          {row(t('facts.currencies'), me.currencies, them.currencies)}
          {row(t('facts.timezones'), me.timezones, them.timezones)}
          {row(t('facts.hemispheres'), hemiCount(me.hemispheres), hemiCount(them.hemispheres), (n) => `${n}/4`)}
          {row(t('facts.farthest'), me.farthest?.km ?? 0, them.farthest?.km ?? 0, (n) => `${num(Math.round(n))} km`)}
          {row(t('facts.ns'), me.nsKm, them.nsKm, (n) => `${num(Math.round(n))} km`)}
          {row(t('travel.wishlist'), travelIds(mine, 'wish').length, travel.wish.length)}
        </tbody>
      </table>

      <div className="space-y-2">
        <Seg value={tab} onChange={setTab} options={[
          { value: 'both', label: `${t('cmp.both')} (${cmp.both.length})` },
          { value: 'me', label: `${t('cmp.onlyMe')} (${cmp.onlyMe.length})` },
          { value: 'them', label: `${t('cmp.onlyThemShort')} (${cmp.onlyThem.length})` },
        ]} />
        {flags(list)}
      </div>
      <div className="space-y-2 border-t border-line pt-3" data-testid="friend-town-compare">
        <h4 className="font-semibold">{t('cmp.towns')}</h4>
        {!tf || !townSets ? <p className="text-xs text-muted">{t('cmp.noTowns', { name: friend })}</p> : (
          <>
            <table className="w-full text-sm">
              <tbody>
                {row(t('tl.cityCount'), tf.me.towns, tf.them.towns)}
                {row(t('cmp.townCountries'), tf.me.countries, tf.them.countries)}
                {row(t('tl.farthest'), tf.me.farthest?.km ?? 0, tf.them.farthest?.km ?? 0, (n) => `${num(Math.round(n))} km`)}
                {row(t('tl.nsGap'), tf.me.nsKm, tf.them.nsKm, (n) => `${num(Math.round(n))} km`)}
                {row(t('cmp.townPeople'), tf.me.people, tf.them.people, (n) => tx.compact(n))}
              </tbody>
            </table>
            {(tf.me.biggest || tf.them.biggest) && (
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl border border-line p-2"><div className="text-muted">{t('tl.biggest')} · {t('friends.you')}</div><div className="font-semibold">{tf.me.biggest ? tn(tf.me.biggest) : '–'}</div></div>
                <div className="rounded-xl border border-line p-2"><div className="text-muted">{t('tl.biggest')} · {friend}</div><div className="font-semibold">{tf.them.biggest ? tn(tf.them.biggest) : '–'}</div></div>
              </div>
            )}
            <Seg value={townTab} onChange={setTownTab} options={[
              { value: 'both', label: `${t('cmp.both')} (${townSets.both.length})` },
              { value: 'me', label: `${t('cmp.onlyMe')} (${townSets.me.length})` },
              { value: 'them', label: `${t('cmp.onlyThemShort')} (${townSets.them.length})` },
            ]} />
            {townSets[townTab].length
              ? <p className="text-sm">{townSets[townTab].slice(0, 200).map((x) => tn(x)).sort((a, b) => a.localeCompare(b, tx.lang)).join(' · ')}{townSets[townTab].length > 200 ? ' …' : ''}</p>
              : <p className="text-xs text-muted">{t('cmp.noneTowns')}</p>}
          </>
        )}
      </div>
      {tipsForMe.length > 0 && <div className="space-y-1.5 text-sm"><div className="font-semibold">{t('travel.tips', { name: friend })}</div>{flags(tipsForMe)}</div>}
      {tipsForThem.length > 0 && <div className="space-y-1.5 text-sm"><div className="font-semibold">{t('cmp.tipsForThem', { name: friend })}</div>{flags(tipsForThem)}</div>}
    </div>
  );
}
