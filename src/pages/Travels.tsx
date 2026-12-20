import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Building2, FileUp, Globe2, Map as MapIcon, MapPinned, Maximize2, Minimize2, Plane, Play, Route, Share2, X } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { CountryInput, PageHeader, ProgressBar, Seg, StatCard } from '@/components/ui';
import { Flag } from '@/components/map/Silhouette';
import { WorldMap, type MapArea, type MapHandle, type MapMarker } from '@/components/map/WorldMap';
import { TimelineImport } from '@/components/travel/TimelineImport';
import { TravelTimelineStats } from '@/components/travel/TravelTimelineStats';
import { CitySearch } from '@/components/travel/CitySearch';
import { TravelDetails, type TravelDetail } from '@/components/travel/TravelDetails';
import { FriendsTravels } from '@/components/travel/FriendsTravels';
import { TravelFactsCard } from '@/components/travel/TravelFactsCard';
import { AntipodeTravelCard } from '@/pages/Antipode';
import { Globe, type GlobeHandle } from '@/components/map/Globe';
import { countsAs } from '@/lib/overseas';
import { travelFacts } from '@/lib/travelFacts';
import { useKeyboardInset } from '@/lib/useKeyboardInset';
import { quizUrl } from '@/lib/quiz/url';
import { shareText } from '@/lib/share';
import { travelAreas, travelPlaceById, travelPlaces } from '@/lib/overseas';
import { travelIds, travelQuizIds, travelShareText, travelState, travelStats, visitedCities, type TravelState } from '@/lib/travel';
import { BEEN_FILL, CITY_DOT, WISH_FILL } from '@/lib/travelColors';

export { BEEN_FILL, WISH_FILL };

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
  const places = travelPlaceById(atlas);
  const pool = useMemo(() => travelPlaces(atlas), [atlas]);
  const pickable = useMemo(() => new Set(pool.map((c) => c.id)), [pool]);
  const areas = useMemo<MapArea[]>(() => travelAreas(atlas).map((a) => ({ id: a.id, geometry: a.geometry, label: name(a.country), flag: a.country.cca2, tiny: a.tiny, covers: a.covers })), [atlas, name]);
  const [full, setFull] = useState(false);
  const [importing, setImporting] = useState(false);
  const cities = useProgress((s) => s.cities);
  const [showCities, setShowCities] = useState(true);
  const [searchKind, setSearchKind] = useState<'country' | 'city'>('country');
  const [detail, setDetail] = useState<TravelDetail | null>(null);
  const mapRef = useRef<MapHandle>(null);
  const globeRef = useRef<GlobeHandle>(null);
  const [view, setViewState] = useState<'map' | 'globe'>(() => (localStorage.getItem('geoatlas-travel-view') === 'globe' ? 'globe' : 'map'));
  const setView = (v: 'map' | 'globe') => { setViewState(v); try { localStorage.setItem('geoatlas-travel-view', v); } catch { /* private mode */ } };
  const facts = useMemo(() => travelFacts(atlas, travelIds(travel, 'been')), [atlas, travel]);
  const mapBox = useRef<HTMLDivElement>(null);
  const keyboard = useKeyboardInset();
  const cityList = useMemo(() => visitedCities(cities), [cities]);
  const markers = useMemo<MapMarker[]>(() => (showCities ? cityList.map(([id, c]) => ({ id: `city-${id}`, lng: c.lng, lat: c.lat, kind: 'visit' })) : []), [cityList, showCities]);
  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setFull(false); };
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; };
  }, [full]);
  const been = travelIds(travel, 'been').filter((id) => places.has(id));
  const wish = travelIds(travel, 'wish').filter((id) => places.has(id));
  const fills = useMemo(() => {
    const f: Record<string, string> = {};
    for (const id of travelIds(travel, 'wish')) f[id] = WISH_FILL;
    for (const id of travelIds(travel, 'been')) f[id] = BEEN_FILL;
    return f;
  }, [travel]);
  // the globe draws whole countries: a visited part (England, Réunion) colours its country
  const globeFills = useMemo(() => {
    const f: Record<string, string> = {};
    for (const id of countsAs(travelIds(travel, 'wish'))) f[id] = WISH_FILL;
    for (const id of countsAs(travelIds(travel, 'been'))) f[id] = BEEN_FILL;
    return f;
  }, [travel]);

  const toggle = (id: string) => {
    if (!pickable.has(id)) return;
    const cur = travelState(travel, id);
    setTravel(id, cur === mode ? 'none' : mode);
  };
  const add = (id: string, s: TravelState) => setTravel(id, s);
  /** Brings the map into view (the keyboard may have pushed it away) and zooms to a country or town. */
  const show = (target: { id: string } | { lat: number; lng: number }) => {
    (document.activeElement as HTMLElement | null)?.blur?.(); // closes the keyboard
    if (!full) mapBox.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    // wait for the keyboard to close and the map to get its full size again
    setTimeout(() => {
      if (view === 'globe') {
        if ('id' in target) {
          const shape = atlas.shapeById.has(target.id) ? target.id : [...countsAs([target.id])].find((x) => atlas.shapeById.has(x));
          if (shape) void globeRef.current?.flyTo(shape);
        } else void globeRef.current?.flyToPoint(target.lng, target.lat, 6);
      } else if ('id' in target) mapRef.current?.flyTo([target.id], { maxZoom: 5 });
      else mapRef.current?.flyToPoint(target.lng, target.lat, 14);
    }, 350);
  };
  const quiz = (s: 'been' | 'wish') => navigate(quizUrl({ mode: 'master', variant: 'default', region: 'custom', customIds: travelQuizIds(travel, s, atlas), count: 10, difficulty: 'medium', gameMode: 'normal' }));
  const share = async () => setShared(await shareText(travelShareText(stats, { title: t('travel.title'), line: t('travel.shareLine', { n: stats.been, pct: Math.round(stats.share * 100), c: stats.continentCount }) })));

  const list = (ids: string[], s: 'been' | 'wish') => (
    <ul className="flex flex-wrap gap-2">
      {ids.map((id) => {
        const c = places.get(id);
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

  const map = view === 'globe'
    ? <Globe ref={globeRef} layer="plain" fast showLabels strongBorders fills={globeFills} markers={markers} onCountryClick={(id) => toggle(id)} ariaLabel={t('travel.title')} />
    : <WorldMap ref={mapRef} layer="plain" className="travel-map" fills={fills} areas={areas} onCountryClick={(id) => toggle(id)} showLabels markers={markers} />;
  const legend = (
    <>
      <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm" style={{ background: BEEN_FILL }} />{t('travel.been')}</span>
      <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm" style={{ background: WISH_FILL }} />{t('travel.wish')}</span>
      {cityList.length > 0 && (
        <label className="flex cursor-pointer items-center gap-1.5">
          <input type="checkbox" checked={showCities} onChange={(e) => setShowCities(e.target.checked)} />
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: CITY_DOT }} />{t('tl.showCities')}
        </label>
      )}
    </>
  );
  const search = (
    <div className="flex items-center gap-2">
      <Seg value={searchKind} onChange={setSearchKind} options={[{ value: 'country', label: t('travel.searchCountry') }, { value: 'city', label: t('travel.searchCity') }]} />
      <div className="min-w-0 flex-1">
        {searchKind === 'country'
          ? <CountryInput dropUp pool={pool} onPick={(c) => { add(c.id, mode); show({ id: c.id }); }} placeholder={t(mode === 'been' ? 'travel.addBeen' : 'travel.addWish')} />
          : <CitySearch dropUp onPicked={(p) => show(p)} />}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={t('nav.progress')} title={t('travel.title')} subtitle={t('travel.subtitle')} icon={<Plane className="h-6 w-6" />}
        actions={<button className="btn-secondary" onClick={() => setImporting(true)} data-testid="timeline-import"><FileUp className="h-4 w-4" />{t('tl.button')}</button>} />
      <TimelineImport open={importing} onClose={() => setImporting(false)} />
      <TravelDetails kind={detail} onClose={() => setDetail(null)} onShow={(id) => show({ id })} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard onClick={() => setDetail('been')} testId="travel-tile-been" icon={<Plane className="h-5 w-5" />} label={t('travel.countries')} value={stats.been} sub={stats.places ? t('travel.ofWorldPlaces', { pct: Math.round(stats.share * 100), n: stats.places }) : t('travel.ofWorld', { pct: Math.round(stats.share * 100) })} />
        <StatCard onClick={() => setDetail('cities')} testId="travel-tile-cities" icon={<Building2 className="h-5 w-5" />} label={t('tl.cityCount')} value={num(cityList.length)} sub={cityList.length ? t('travel.citiesIn', { n: new Set(cityList.map(([, c]) => c.c)).size }) : t('travel.citiesAdd')} />
        <StatCard onClick={() => setDetail('continents')} icon={<MapPinned className="h-5 w-5" />} label={t('travel.continents')} value={`${stats.continentCount}/6`} sub={t('facts.popShare', { pct: Math.round(facts.popShare * 100) })} />
        <StatCard onClick={() => setDetail('area')} icon={<Route className="h-5 w-5" />} label={t('facts.farthest')} value={facts.farthest ? `${num(Math.round(facts.farthest.km))} km` : '–'}
          sub={facts.farthest ? `${name(facts.farthest.a)} ↔ ${name(facts.farthest.b)}` : t('travel.farthestHint')} />
      </div>

      <section className="card overflow-hidden" data-testid="travel-map">
        <div className="card-pad flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm text-muted">{t('travel.tapHint')}</div>
          <div className="flex flex-wrap items-center gap-2">
            <Seg value={mode} onChange={setMode} options={[{ value: 'been', label: t('travel.been') }, { value: 'wish', label: t('travel.wish') }]} />
            <Seg value={view} onChange={setView} options={[{ value: 'map', label: <span className="flex items-center gap-1"><MapIcon className="h-3.5 w-3.5" />{t('travel.viewMap')}</span> }, { value: 'globe', label: <span className="flex items-center gap-1" data-testid="travel-globe"><Globe2 className="h-3.5 w-3.5" />{t('travel.viewGlobe')}</span> }]} />
            <button className="btn-secondary h-9 w-9 p-0" onClick={() => setFull(true)} aria-label={t('travel.fullscreen')} title={t('travel.fullscreen')} data-testid="travel-fullscreen"><Maximize2 className="h-4 w-4" /></button>
          </div>
        </div>
        <div ref={mapBox} className="h-72 sm:h-[26rem]">{!full && map}</div>
        <div className="flex flex-wrap items-center gap-4 border-t border-line px-5 py-3 text-xs text-muted">
          {legend}
          <div className="ml-auto w-full sm:w-96">{search}</div>
        </div>
      </section>
      {full && createPortal(
        <div className="fixed inset-0 z-[1000] flex flex-col bg-bg" role="dialog" aria-modal="true" aria-label={t('travel.title')} data-testid="travel-fullscreen-view"
          style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: keyboard ? 0 : 'env(safe-area-inset-bottom)', bottom: keyboard }}>
          <div className="flex items-center gap-2 border-b border-line px-3 py-2">
            <Seg value={mode} onChange={setMode} options={[{ value: 'been', label: t('travel.been') }, { value: 'wish', label: t('travel.wish') }]} />
            <Seg value={view} onChange={setView} options={[{ value: 'map', label: <span className="flex items-center gap-1"><MapIcon className="h-3.5 w-3.5" />{t('travel.viewMap')}</span> }, { value: 'globe', label: <span className="flex items-center gap-1" data-testid="travel-globe"><Globe2 className="h-3.5 w-3.5" />{t('travel.viewGlobe')}</span> }]} />
            <span className="hidden min-w-0 truncate text-xs font-semibold tabular-nums sm:inline sm:text-sm">{t('travel.countShort', { n: stats.been, w: stats.wish })}</span>
            <button className="btn-secondary ml-auto h-9 w-9 shrink-0 p-0" onClick={() => setFull(false)} aria-label={t('travel.exitFullscreen')} title={t('travel.exitFullscreen')}><Minimize2 className="h-4 w-4" /></button>
          </div>
          <div className="relative min-h-0 flex-1">{map}</div>
          <div className="flex flex-wrap items-center gap-3 border-t border-line px-3 py-2 text-xs text-muted">
            {legend}
            <div className="w-full sm:ml-auto sm:w-96">{search}</div>
          </div>
        </div>,
        document.body,
      )}

      <TravelFactsCard />
      <AntipodeTravelCard />

      <TravelTimelineStats />

      <FriendsTravels />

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
