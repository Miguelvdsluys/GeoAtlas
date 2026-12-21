import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownUp, ArrowRight, Globe2, Map as MapIcon, MapPin, Waves } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import type { AtlasData } from '@/data/types';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { PageHeader, Seg } from '@/components/ui';
import { Flag } from '@/components/map/Silhouette';
import { WorldMap, type MapMarker } from '@/components/map/WorldMap';
import { Globe, type GlobeHandle } from '@/components/map/Globe';
import { antipodeInfo, type AntipodeInfo, type LngLat } from '@/lib/antipode';
import { visitedCities } from '@/lib/travel';

const START: LngLat = [4.9, 52.37]; // Amsterdam
const HERE = '#2f6fd6';
const THERE = '#d9843a';
const VIEW_KEY = 'geoatlas-antipode-view';
type View = 'map' | 'globe';
/** Places with a famous antipode (Madrid ↔ Wellington, Shanghai ↔ Buenos Aires, ...). */
const PRESETS: { key: string; p: LngLat }[] = [
  { key: 'amsterdam', p: [4.9, 52.37] }, { key: 'madrid', p: [-3.7, 40.42] }, { key: 'shanghai', p: [121.47, 31.23] },
  { key: 'hongkong', p: [114.17, 22.32] }, { key: 'bogota', p: [-74.07, 4.71] }, { key: 'honolulu', p: [-157.86, 21.31] },
];

export default function AntipodePage() {
  const atlas = useAtlas();
  const tx = useT();
  const { t } = tx;
  const cities = useProgress((s) => s.cities);
  const [from, setFrom] = useState<LngLat>(START);
  const info = useMemo(() => antipodeInfo(atlas, from), [atlas, from]);

  const mine = useMemo(() => visitedCities(cities).slice(0, 8), [cities]);
  const markers: MapMarker[] = [
    { lng: info.from[0], lat: info.from[1], kind: 'pin', label: t('antipode.here'), color: HERE },
    { lng: info.to[0], lat: info.to[1], kind: 'target', label: t('antipode.there'), color: THERE },
  ];
  const [view, setViewState] = useState<View>(() => (localStorage.getItem(VIEW_KEY) === 'globe' ? 'globe' : 'map'));
  const setView = (v: View) => { setViewState(v); try { localStorage.setItem(VIEW_KEY, v); } catch { /* private mode */ } };
  // on the globe you can only see one side of the earth: turn it to the start point or straight through to the other side
  const globeRef = useRef<GlobeHandle>(null);
  const [side, setSide] = useState<'here' | 'there'>('here');
  const look = (s: 'here' | 'there', p = s === 'here' ? info.from : info.to) => { setSide(s); void globeRef.current?.flyToPoint(p[0], p[1], 1.2); };
  const pick = (p: LngLat) => { setFrom(p); if (view === 'globe') setSide('here'); };
  const shown = useRef<LngLat | null>(null);
  useEffect(() => {
    if (view !== 'globe') { shown.current = null; return; }
    // opening the globe shows the start point; a new start point then spins the earth round to its antipode
    const s = shown.current && shown.current !== from ? 'there' : 'here';
    shown.current = from;
    const id = setTimeout(() => look(s), s === 'there' ? 450 : 0);
    return () => clearTimeout(id);
  }, [view, from]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div>
      <PageHeader eyebrow={t('nav.quizzes')} title={t('antipode.title')} subtitle={t('antipode.subtitle')} icon={<ArrowDownUp className="h-6 w-6" />} />
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-line p-2.5">
            <Seg value={view} onChange={setView} ariaLabel={t('antipode.view')} options={[
              { value: 'map', label: <span className="flex items-center gap-1"><MapIcon className="h-3.5 w-3.5" />{t('travel.viewMap')}</span> },
              { value: 'globe', label: <span className="flex items-center gap-1" data-testid="antipode-globe"><Globe2 className="h-3.5 w-3.5" />{t('travel.viewGlobe')}</span> },
            ]} />
            {view === 'globe' && (
              <button type="button" className="btn-secondary ml-auto py-1.5 text-sm" onClick={() => look(side === 'here' ? 'there' : 'here')} data-testid="antipode-flip">
                <ArrowDownUp className="h-4 w-4" />{side === 'here' ? t('antipode.toThere') : t('antipode.toHere')}
              </button>
            )}
          </div>
          {view === 'globe' ? (
            <div className="aspect-square max-h-[560px] w-full">
              <Globe ref={globeRef} layer="plain" fast markers={markers} onMapClick={pick} onCountryClick={(_, p) => pick(p)} ariaLabel={t('antipode.title')} />
            </div>
          ) : (
            /* the whole world in view, so both sides of the earth are visible */
            <div className="aspect-[2/1] w-full lg:aspect-auto lg:h-[55vh]">
              <WorldMap layer="plain" markers={markers} showLabels={false} onMapClick={pick} onCountryClick={(_, p) => pick(p)} ariaLabel={t('antipode.title')} />
            </div>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line p-3 text-sm text-muted">
            <span>{t(view === 'globe' ? 'antipode.tapGlobe' : 'antipode.tap')}</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: HERE }} />{t('antipode.here')}</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: THERE }} />{t('antipode.there')}</span>
          </div>
        </div>
        <div className="space-y-4">
          <AntipodeCardBody atlas={atlas} info={info} />
          <div className="card p-4">
            <div className="label mb-2">{t('antipode.try')}</div>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((x) => <button key={x.key} type="button" className="chip hover:border-accent/50" onClick={() => pick(x.p)}>{t(`antipode.p.${x.key}` as never)}</button>)}
            </div>
            {mine.length > 0 && (
              <>
                <div className="label mb-2 mt-4">{t('antipode.yourTowns')}</div>
                <div className="flex flex-wrap gap-2">
                  {mine.map(([id, e]) => <button key={id} type="button" className="chip hover:border-accent/50" onClick={() => pick([e.lng, e.lat])}>{e.n}</button>)}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function AntipodeCardBody({ atlas, info }: { atlas: AtlasData; info: AntipodeInfo }) {
  const tx = useT();
  const { t, name, num } = tx;
  const at = (p: LngLat) => `${num(Math.abs(Math.round(p[1] * 10) / 10))}° ${p[1] >= 0 ? t('antipode.n') : t('antipode.s')}, ${num(Math.abs(Math.round(p[0] * 10) / 10))}° ${p[0] >= 0 ? t('antipode.e') : t('antipode.w')}`;
  const here = useMemo(() => antipodeInfo(atlas, info.to).country, [atlas, info.to]);
  return (
    <div className="card p-5" data-testid="antipode-info" aria-live="polite">
      <div className="label">{t('antipode.from')}</div>
      <div className="mt-1 flex items-center gap-2 font-semibold">{here ? <><Flag code={here.cca2} className="h-4 w-6 rounded-sm" />{name(here)}</> : <><Waves className="h-4 w-4 text-ocean" />{t('antipode.sea')}</>}<span className="text-xs font-normal text-muted">· {at(info.from)}</span></div>
      <div className="label mt-4">{t('antipode.to')}</div>
      <div className="mt-1 flex items-center gap-2 font-display text-2xl font-semibold">
        {info.country ? <><Flag code={info.country.cca2} className="h-6 w-9 rounded" />{name(info.country)}</> : <><Waves className="h-6 w-6 text-ocean" />{t(`antipode.ocean.${info.ocean}` as never)}</>}
      </div>
      <div className="text-xs text-muted">{at(info.to)}</div>
      {info.near && (
        <p className="mt-3 flex items-start gap-2 text-sm">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <span>{t('antipode.nearest', { city: tx.lang === 'nl' && info.near.nl ? info.near.nl : info.near.name, country: name(info.near.country), km: num(Math.round(info.near.km)) })}</span>
        </p>
      )}
    </div>
  );
}

/** "Mijn reizen": where you end up when you dig straight down from the towns you visited. */
export function AntipodeTravelCard() {
  const atlas = useAtlas();
  const tx = useT();
  const { t, name, num } = tx;
  const cities = useProgress((s) => s.cities);
  const rows = useMemo(() => visitedCities(cities).slice(0, 300).map(([id, e]) => ({ id, e, info: antipodeInfo(atlas, [e.lng, e.lat]) })), [atlas, cities]);
  if (!rows.length) return null;
  const land = rows.filter((r) => r.info.country);
  const closest = rows.slice().sort((a, b) => (a.info.near?.km ?? 1e9) - (b.info.near?.km ?? 1e9))[0];
  return (
    <section className="card card-pad space-y-3" data-testid="antipode-travel">
      <h2 className="h-display flex items-center gap-2 text-xl"><ArrowDownUp className="h-5 w-5 text-accent" />{t('antipode.travelTitle')}</h2>
      <p className="text-sm text-muted">{land.length ? t('antipode.travelLand', { n: land.length, total: rows.length }) : t('antipode.travelSea', { total: rows.length })}</p>
      <ul className="space-y-1.5 text-sm">
        {(land.length ? land : [closest]).slice(0, 5).map((r) => (
          <li key={r.id} className="flex items-center gap-2 rounded-xl bg-raised px-3 py-2">
            <span className="min-w-0 flex-1 truncate font-semibold">{r.e.n}</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted" />
            <span className="min-w-0 truncate">{r.info.country ? <span className="inline-flex items-center gap-1"><Flag code={r.info.country.cca2} className="h-3 w-4 rounded-sm" />{name(r.info.country)}</span> : t(`antipode.ocean.${r.info.ocean}` as never)}</span>
            {r.info.near && <span className="shrink-0 text-xs text-muted">{num(Math.round(r.info.near.km))} km</span>}
          </li>
        ))}
      </ul>
      <Link to="/antipode" className="btn-secondary">{t('antipode.open')}<ArrowRight className="h-4 w-4" /></Link>
    </section>
  );
}
