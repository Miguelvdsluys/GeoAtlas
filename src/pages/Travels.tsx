import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Heart, MapPinned, Plane, Play, Share2, X } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { CountryInput, PageHeader, ProgressBar, Seg, StatCard } from '@/components/ui';
import { Flag } from '@/components/map/Silhouette';
import { WorldMap } from '@/components/map/WorldMap';
import { quizUrl } from '@/lib/quiz/url';
import { shareText } from '@/lib/share';
import { travelIds, travelQuizIds, travelShareText, travelState, travelStats, type TravelState } from '@/lib/travel';

export const BEEN_FILL = '#34c492';
export const WISH_FILL = '#f0b84d';

export default function Travels() {
  const atlas = useAtlas();
  const tx = useT();
  const { t, name, num } = tx;
  const navigate = useNavigate();
  const travel = useProgress((s) => s.travel);
  const setTravel = useProgress((s) => s.setTravel);
  const [mode, setMode] = useState<'been' | 'wish'>('been');
  const [shared, setShared] = useState<string | null>(null);
  const stats = useMemo(() => travelStats(atlas, travel), [atlas, travel]);
  const been = travelIds(travel, 'been').filter((id) => atlas.byId.has(id));
  const wish = travelIds(travel, 'wish').filter((id) => atlas.byId.has(id));
  const fills = useMemo(() => {
    const f: Record<string, string> = {};
    for (const id of travelIds(travel, 'wish')) f[id] = WISH_FILL;
    for (const id of travelIds(travel, 'been')) f[id] = BEEN_FILL;
    return f;
  }, [travel]);

  const toggle = (id: string) => {
    if (!atlas.playable.some((c) => c.id === id)) return;
    const cur = travelState(travel, id);
    setTravel(id, cur === mode ? 'none' : mode);
  };
  const add = (id: string, s: TravelState) => setTravel(id, s);
  const quiz = (s: 'been' | 'wish') => navigate(quizUrl({ mode: 'master', variant: 'default', region: 'custom', customIds: travelQuizIds(travel, s, atlas), count: 10, difficulty: 'medium', gameMode: 'normal' }));
  const share = async () => setShared(await shareText(travelShareText(stats, { title: t('travel.title'), line: t('travel.shareLine', { n: stats.been, pct: Math.round(stats.share * 100), c: stats.continentCount }) })));

  const list = (ids: string[], s: 'been' | 'wish') => (
    <ul className="flex flex-wrap gap-2">
      {ids.map((id) => {
        const c = atlas.byId.get(id);
        if (!c) return null;
        return (
          <li key={id} className="flex items-center gap-1.5 rounded-full border border-line bg-surface py-1 pl-1.5 pr-1 text-sm">
            <Flag code={c.cca2} className="h-4 w-6 rounded-sm" />
            <span className="font-semibold">{name(c)}</span>
            {s === 'wish' && <button className="btn-ghost h-6 px-1.5 text-xs" onClick={() => add(id, 'been')} title={t('travel.markBeen')}><Plane className="h-3.5 w-3.5" /></button>}
            <button className="btn-ghost h-6 w-6 p-0" onClick={() => add(id, 'none')} aria-label={t('common.remove')}><X className="h-3.5 w-3.5" /></button>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={t('nav.progress')} title={t('travel.title')} subtitle={t('travel.subtitle')} icon={<Plane className="h-6 w-6" />} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard icon={<Plane className="h-5 w-5" />} label={t('travel.countries')} value={stats.been} sub={t('travel.ofWorld', { pct: Math.round(stats.share * 100) })} />
        <StatCard icon={<MapPinned className="h-5 w-5" />} label={t('travel.continents')} value={`${stats.continentCount}/6`} />
        <StatCard icon={<Heart className="h-5 w-5" />} label={t('travel.wishlist')} value={stats.wish} accent="text-warn" />
        <StatCard icon={<MapPinned className="h-5 w-5" />} label={t('travel.area')} value={tx.compact(stats.area)} sub="km²" />
      </div>

      <section className="card overflow-hidden" data-testid="travel-map">
        <div className="card-pad flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm text-muted">{t('travel.tapHint')}</div>
          <Seg value={mode} onChange={setMode} options={[{ value: 'been', label: t('travel.been') }, { value: 'wish', label: t('travel.wish') }]} />
        </div>
        <div className="h-72 sm:h-[26rem]"><WorldMap layer="plain" fills={fills} onCountryClick={(id) => toggle(id)} showLabels={false} /></div>
        <div className="flex flex-wrap items-center gap-4 border-t border-line px-5 py-3 text-xs text-muted">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm" style={{ background: BEEN_FILL }} />{t('travel.been')}</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm" style={{ background: WISH_FILL }} />{t('travel.wish')}</span>
          <div className="ml-auto w-full max-w-xs sm:w-72"><CountryInput onPick={(c) => add(c.id, mode)} placeholder={t(mode === 'been' ? 'travel.addBeen' : 'travel.addWish')} /></div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card card-pad space-y-3">
          <h2 className="h-display text-xl">{t('travel.perContinent')}</h2>
          {stats.continents.map((c) => (
            <div key={c.id}>
              <div className="mb-1 flex justify-between text-sm"><span className="font-semibold">{tx.continent(c.id)}</span><span className="tabular-nums text-muted">{c.been}/{c.total}</span></div>
              <ProgressBar value={c.total ? c.been / c.total : 0} color="bg-good" />
            </div>
          ))}
        </section>
        <section className="card card-pad space-y-3">
          <h2 className="h-display text-xl">{t('travel.play')}</h2>
          <p className="text-sm text-muted">{t('travel.playText')}</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary" disabled={been.length < 3} onClick={() => quiz('been')} data-testid="travel-quiz"><Play className="h-4 w-4" />{t('travel.quizBeen')}</button>
            <button className="btn-secondary" disabled={wish.length < 3} onClick={() => quiz('wish')}><Play className="h-4 w-4" />{t('travel.quizWish')}</button>
          </div>
          {(been.length < 3 || wish.length < 3) && <p className="text-xs text-faint">{t('travel.needThree')}</p>}
          <button className="btn-secondary" onClick={share} disabled={!been.length}><Share2 className="h-4 w-4" />{shared === 'copied' ? t('share.copied') : t('share.button')}</button>
          <p className="text-xs text-faint">{t('travel.friendsHint')}</p>
        </section>
      </div>

      <section className="card card-pad space-y-3">
        <h2 className="h-display text-xl">{t('travel.beenList', { n: num(been.length) })}</h2>
        {been.length ? list(been, 'been') : <p className="text-sm text-muted">{t('travel.emptyBeen')}</p>}
      </section>
      <section className="card card-pad space-y-3">
        <h2 className="h-display text-xl">{t('travel.wishList', { n: num(wish.length) })}</h2>
        {wish.length ? list(wish, 'wish') : <p className="text-sm text-muted">{t('travel.emptyWish')}</p>}
      </section>
    </div>
  );
}
