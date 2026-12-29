import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Search, Layers, Globe2, Map as MapIcon, Maximize2, Minimize2, Plus, Minus, LocateFixed, Ruler, Clock, Sun, Type, Landmark, X, MapPin, Shuffle,
} from 'lucide-react';
import { useBackHandler } from '@/hooks/useBackHandler';
import { useGoBack } from '@/hooks/useGoBack';
import { canGoBack } from '@/lib/navRoutes';
import { useAtlas } from '@/data/atlas';
import type { PhysFeature } from '@/data/types';
import { useT } from '@/i18n';
import { useSettings, type ProjectionId } from '@/state/settings';
import { FOG, WorldMap, type MapHandle, type MapLayer, type MapMarker } from '@/components/map/WorldMap';
import { useProgress } from '@/state/progress';
import { discoveryStats } from '@/lib/explore';
import { ProgressBar } from '@/components/ui';
import { Globe, type GlobeHandle } from '@/components/map/Globe';
import { CountryPanel } from '@/components/CountryPanel';
import { Flag } from '@/components/map/Silhouette';
import { suggest } from '@/lib/fuzzy';
import { distanceKm, koppenColor, KOPPEN_GROUP_COLORS, zoneOffsetMinutes, formatOffset } from '@/lib/geo';
import { PROJECTIONS, ramp, DENSITY_STOPS, ELEV_STOPS, MASTERY_COLORS } from '@/lib/mapUtil';
import type { Continent } from '@/data/types';

const LAYERS: MapLayer[] = ['political', 'physical', 'density', 'terrain', 'climate', 'timezones', 'water', 'mountains', 'knowledge', 'explore'];
const CONTINENTS: (Continent | 'world')[] = ['world', 'europe', 'asia', 'africa', 'north-america', 'south-america', 'oceania'];

type SearchHit = { type: 'country'; id: string; label: string; sub: string; flag: string } | { type: 'capital'; id: string; label: string; sub: string; lng: number; lat: number } | { type: 'city'; id: string; label: string; sub: string; lng: number; lat: number } | { type: 'feature'; f: PhysFeature; label: string; sub: string };

export default function Atlas() {
  const atlas = useAtlas();
  const tx = useT();
  const { t, name } = tx;
  const [params, setParams] = useSearchParams();
  const { projection, showLabels, showCapitals, set } = useSettings();
  const [view, setView] = useState<'2d' | '3d'>((params.get('view') as '3d') === '3d' ? '3d' : '2d');
  const [layer, setLayer] = useState<MapLayer>((params.get('layer') as MapLayer) || 'political');
  const [selected, setSelected] = useState<string | null>(params.get('c'));
  const [feature, setFeature] = useState<string | null>(params.get('f'));
  const [point, setPoint] = useState<MapMarker | null>(null);
  const [panel, setPanel] = useState<null | 'layers' | 'clock'>(null);
  const [measure, setMeasure] = useState<[number, number][] | null>(null);
  const [dayNight, setDayNight] = useState(false);
  const [fs, setFs] = useState(false);
  const [q, setQ] = useState('');
  const isMobile = useIsMobile();
  const mapRef = useRef<MapHandle>(null);
  const globeRef = useRef<GlobeHandle>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  // The country a link brought you here for (its back button returns to that page), and the countries you went through
  // inside the panel, such as a neighbour: back returns to the one before.
  const [linked, setLinked] = useState(() => (canGoBack() ? params.get('c') : null));
  const [trail, setTrail] = useState<string[]>([]);
  const close = () => { setSelected(null); setTrail([]); setLinked(null); };
  const goBack = useGoBack();

  // URL sync
  useEffect(() => {
    const p = new URLSearchParams();
    if (selected) p.set('c', selected);
    if (feature) p.set('f', feature);
    if (layer !== 'political') p.set('layer', layer);
    if (view === '3d') p.set('view', '3d');
    setParams(p, { replace: true });
  }, [selected, feature, layer, view, setParams]);

  const previous = trail[trail.length - 1];
  // the phone's back button (and "Terug" in the panel) undoes one step at a time before it leaves the page
  useBackHandler(
    panel ? () => setPanel(null)
      : q ? () => setQ('')
        : previous ? () => { selectCountry(previous); setTrail(trail.slice(0, -1)); }
          : selected && selected !== linked ? close
            : measure ? () => setMeasure(null)
              : fs && (() => toggleFs()),
  );
  const panelBack = previous || (selected && selected === linked) ? goBack : undefined;

  const pad = { padRight: 470, padBottom: isMobile ? window.innerHeight * 0.45 : 0 };
  const flyToFeature = useCallback((f: PhysFeature) => {
    if (view === '2d') mapRef.current?.flyToPoint(f.lng, f.lat, f.kind === 'ocean' ? 1.5 : f.kind === 'sea' ? 2.5 : 4);
    else void globeRef.current?.flyToPoint(f.lng, f.lat, f.kind === 'ocean' ? 1 : f.kind === 'sea' ? 1.6 : 3);
  }, [view]);

  // focus what is chosen when the page opens (from the URL) and again after switching between map and globe
  const opened = useRef(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      let at = point;
      if (!opened.current) {
        opened.current = true;
        const lng = Number(params.get('lng')), lat = Number(params.get('lat'));
        if (!selected && !feature && params.has('lat') && Number.isFinite(lng) && Number.isFinite(lat)) { at = { lng, lat, kind: 'pin', label: params.get('label') ?? undefined }; setPoint(at); }
      }
      const f = feature ? atlas.featureById.get(feature) : null;
      if (at) { if (view === '2d') mapRef.current?.flyToPoint(at.lng, at.lat, 5); else void globeRef.current?.flyToPoint(at.lng, at.lat, 4); }
      else if (f) flyToFeature(f);
      else if (selected) { if (view === '2d') mapRef.current?.flyTo([selected], pad); else void globeRef.current?.flyTo(selected); }
    }, 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  const selectCountry = useCallback((id: string | null, fly = true) => {
    setSelected(id);
    setTrail([]);
    setFeature(null);
    setPoint(null);
    if (id && fly) {
      if (view === '2d') mapRef.current?.flyTo([id], pad);
      else void globeRef.current?.flyTo(id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, isMobile]);

  const openFromPanel = (id: string) => { if (id === selected) return; selectCountry(id); if (selected) setTrail([...trail, selected]); };

  const onFeature = useCallback((f: PhysFeature) => {
    setFeature(f.id);
    setPoint(null);
    flyToFeature(f);
  }, [flyToFeature]);
  const onPoint = useCallback((lng: number, lat: number, label: string) => {
    setPoint({ lng, lat, kind: 'pin', label });
    if (view === '2d') mapRef.current?.flyToPoint(lng, lat, 7);
    else void globeRef.current?.flyToPoint(lng, lat, 4);
  }, [view]);

  const onMapClick = useMemo(() => (measure ? (ll: [number, number]) => setMeasure((m) => (m && m.length < 2 ? [...m, ll] : [ll])) : undefined), [measure]);

  // search
  const hits = useMemo<SearchHit[]>(() => {
    if (q.trim().length < 2) return [];
    const out: SearchHit[] = [];
    for (const c of suggest(q, atlas.countries.filter((x) => x.status !== 'special'), (c) => [c.name.nl, c.name.en, ...c.alt], 6)) out.push({ type: 'country', id: c.id, label: name(c), sub: tx.continent(c.continent), flag: c.cca2 });
    const caps = suggest(q, atlas.playable.flatMap((c) => c.capitals.map((cap) => ({ c, cap }))), ({ cap }) => [cap.nl, cap.en, ...cap.alt], 4);
    for (const { c, cap } of caps) out.push({ type: 'capital', id: c.id, label: tx.capital(cap), sub: t('atlas.capitalOf', { country: name(c) }), lng: cap.lng, lat: cap.lat });
    const cities = suggest(q, atlas.countries.flatMap((c) => c.cities.filter((ci) => !ci.cap).map((ci) => ({ c, ci }))), ({ ci }) => [ci.name, ci.nl ?? ''], 4);
    for (const { c, ci } of cities) out.push({ type: 'city', id: c.id, label: tx.city(ci), sub: name(c), lng: ci.lng, lat: ci.lat });
    for (const f of suggest(q, atlas.features, (f) => [f.name.nl, f.name.en], 6)) out.push({ type: 'feature', f, label: tx.fname(f), sub: tx.kind(f.kind) });
    return out.slice(0, 14);
  }, [q, atlas, name, tx, t]);
  const pickHit = (h: SearchHit) => {
    setQ('');
    if (h.type === 'country') selectCountry(h.id);
    else if (h.type === 'feature') onFeature(h.f);
    else { setSelected(h.id); setTrail([]); onPoint(h.lng, h.lat, h.label); }
  };

  const toggleFs = () => {
    if (!document.fullscreenElement) wrapRef.current?.requestFullscreen?.().then(() => setFs(true)).catch(() => {});
    else document.exitFullscreen?.().then(() => setFs(false)).catch(() => {});
  };
  useEffect(() => {
    const h = () => setFs(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', h);
    return () => document.removeEventListener('fullscreenchange', h);
  }, []);

  const flyToContinent = (c: Continent | 'world') => {
    const ids = atlas.playable.filter((x) => x.continent === c && x.id !== 'RUS').map((x) => x.id);
    if (view === '2d') mapRef.current?.flyTo(c === 'world' ? null : ids);
    else if (c === 'world') globeRef.current?.reset();
    else void globeRef.current?.flyToAll(ids);
  };

  const randomCountry = async () => {
    const c = atlas.playable[Math.floor(Math.random() * atlas.playable.length)];
    if (view === '3d') { await globeRef.current?.spinTo(c.id); setSelected(c.id); setTrail([]); }
    else selectCountry(c.id);
  };

  const markers: MapMarker[] = [];
  if (point) markers.push(point);
  if (measure) measure.forEach((p, i) => markers.push({ lng: p[0], lat: p[1], kind: 'pin', label: i === 0 ? 'A' : 'B' }));
  const measureLine = measure && measure.length === 2 ? [{ from: measure[0], to: measure[1] }] : undefined;
  const measureKm = measure && measure.length === 2 ? distanceKm(measure[0], measure[1]) : null;

  return (
    <div ref={wrapRef} className="relative h-full w-full overflow-hidden bg-bg">
      {view === '2d' ? (
        <WorldMap ref={mapRef} layer={layer} projection={projection} selected={selected} onCountryClick={(id) => selectCountry(id === selected ? null : id)}
          onMapClick={onMapClick} markers={markers} lines={measureLine}
          showLabels={showLabels} showCapitals={showCapitals} highlightFeature={feature} dayNight={dayNight} />
      ) : (
        <Globe ref={globeRef} layer={layer} selected={selected} onCountryClick={measure ? undefined : (id) => selectCountry(id === selected ? null : id)}
          onMapClick={onMapClick} markers={markers} lines={measureLine}
          showLabels={showLabels} showCapitals={showCapitals} highlightFeature={feature} dayNight={dayNight}
          inset={selected ? { right: isMobile ? 0 : pad.padRight, bottom: pad.padBottom } : undefined} />
      )}

      {/* search */}
      <div className="absolute left-3 right-3 top-3 z-20 sm:right-auto sm:w-[360px]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
          <input className="input h-12 rounded-2xl pl-10 shadow-lift" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('atlas.search')} aria-label={t('atlas.search')}
            onKeyDown={(e) => { if (e.key === 'Enter' && hits[0]) pickHit(hits[0]); if (e.key === 'Escape') setQ(''); }} />
          {hits.length > 0 && (
            <ul className="thin-scroll absolute mt-2 max-h-[60vh] w-full overflow-y-auto rounded-2xl border border-line bg-surface p-1.5 shadow-lift">
              {hits.map((h, i) => (
                <li key={i}>
                  <button className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-raised" onClick={() => pickHit(h)}>
                    {h.type === 'country' ? <Flag code={h.flag} className="h-4 w-6" /> : h.type === 'feature' ? <span className="grid h-6 w-6 place-items-center rounded-md bg-ocean/10 text-ocean"><MapPin className="h-3.5 w-3.5" /></span> : <span className="grid h-6 w-6 place-items-center rounded-md bg-raised text-muted">{h.type === 'capital' ? <Landmark className="h-3.5 w-3.5" /> : <MapPin className="h-3.5 w-3.5" />}</span>}
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{h.label}</span><span className="block truncate text-xs text-muted">{h.sub}</span></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* tool rail */}
      <div className="absolute right-3 top-[4.25rem] z-20 flex flex-col gap-2 sm:top-3">
        <div className="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-lift">
          <ToolBtn label={t('atlas.view2d')} active={view === '2d'} onClick={() => setView('2d')}><MapIcon className="h-[18px] w-[18px]" /></ToolBtn>
          <ToolBtn label={t('atlas.view3d')} active={view === '3d'} onClick={() => setView('3d')}><Globe2 className="h-[18px] w-[18px]" /></ToolBtn>
        </div>
        <div className="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-lift">
          <ToolBtn label={t('atlas.layers')} active={panel === 'layers'} onClick={() => setPanel(panel === 'layers' ? null : 'layers')}><Layers className="h-[18px] w-[18px]" /></ToolBtn>
          <ToolBtn label={t('atlas.labels')} active={showLabels} onClick={() => set({ showLabels: !showLabels })}><Type className="h-[18px] w-[18px]" /></ToolBtn>
          <ToolBtn label={t('atlas.capitals')} active={showCapitals} onClick={() => set({ showCapitals: !showCapitals })}><Landmark className="h-[18px] w-[18px]" /></ToolBtn>
          <ToolBtn label={t('atlas.dayNight')} active={dayNight} onClick={() => setDayNight(!dayNight)}><Sun className="h-[18px] w-[18px]" /></ToolBtn>
          <ToolBtn label={t('atlas.measure')} active={!!measure} onClick={() => setMeasure(measure ? null : [])}><Ruler className="h-[18px] w-[18px]" /></ToolBtn>
          <ToolBtn label={t('atlas.clock')} active={panel === 'clock'} onClick={() => setPanel(panel === 'clock' ? null : 'clock')}><Clock className="h-[18px] w-[18px]" /></ToolBtn>
          <ToolBtn label={t('atlas.random')} onClick={randomCountry}><Shuffle className="h-[18px] w-[18px]" /></ToolBtn>
          <ToolBtn label={fs ? t('atlas.exitFullscreen') : t('atlas.fullscreen')} onClick={toggleFs}>{fs ? <Minimize2 className="h-[18px] w-[18px]" /> : <Maximize2 className="h-[18px] w-[18px]" />}</ToolBtn>
        </div>
        <div className="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-lift">
          <ToolBtn label={t('atlas.zoomIn')} onClick={() => (view === '2d' ? mapRef.current?.zoomBy(1.6) : globeRef.current?.zoomBy(1.3))}><Plus className="h-[18px] w-[18px]" /></ToolBtn>
          <ToolBtn label={t('atlas.zoomOut')} onClick={() => (view === '2d' ? mapRef.current?.zoomBy(1 / 1.6) : globeRef.current?.zoomBy(1 / 1.3))}><Minus className="h-[18px] w-[18px]" /></ToolBtn>
          <ToolBtn label={t('atlas.reset')} onClick={() => { close(); setFeature(null); setPoint(null); if (view === '2d') mapRef.current?.reset(); else globeRef.current?.reset(); }}><LocateFixed className="h-[18px] w-[18px]" /></ToolBtn>
        </div>
      </div>

      {/* layer panel */}
      <AnimatePresence>
        {panel === 'layers' && (
          <motion.div initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 10 }} className="absolute right-16 top-[4.25rem] z-30 w-[270px] rounded-2xl border border-line bg-surface p-4 shadow-lift sm:top-3">
            <div className="mb-2 flex items-center justify-between"><span className="label">{t('atlas.layers')}</span><button onClick={() => setPanel(null)} aria-label={t('common.close')}><X className="h-4 w-4 text-muted" /></button></div>
            <div className="grid gap-1">
              {LAYERS.map((l) => (
                <button key={l} onClick={() => setLayer(l)} className={`rounded-xl px-3 py-2 text-left text-sm font-semibold transition ${layer === l ? 'bg-accent/10 text-accent' : 'hover:bg-raised'}`}>
                  {t(`layer.${l}` as never)}
                  <span className="block text-[11px] font-normal text-muted">{t(`layer.${l}.desc` as never)}</span>
                </button>
              ))}
            </div>
            {view === '2d' && (
              <>
                <div className="label mb-2 mt-4">{t('atlas.projection')}</div>
                <select className="input py-2" value={projection} onChange={(e) => set({ projection: e.target.value as ProjectionId })} aria-label={t('atlas.projection')}>
                  {PROJECTIONS.map((p) => <option key={p.id} value={p.id}>{t(`proj.${p.id}` as never)}</option>)}
                </select>
                <p className="mt-2 text-[11px] leading-relaxed text-muted">{t(`proj.${projection}.desc` as never)}</p>
              </>
            )}
          </motion.div>
        )}
        {panel === 'clock' && <WorldClock onClose={() => setPanel(null)} onPick={(id) => selectCountry(id)} />}
      </AnimatePresence>

      {/* bottom-left: legend + continents */}
      <div className="pointer-events-none absolute bottom-3 left-3 right-16 z-10 flex flex-col items-start gap-2">
        {measure && (
          <div className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-2.5 text-sm shadow-lift">
            <Ruler className="h-4 w-4 text-accent" />
            {measureKm != null ? <span className="font-bold">{t('atlas.distance', { km: tx.num(Math.round(measureKm)), mi: tx.num(Math.round(measureKm * 0.621371)) })}</span> : <span className="text-muted">{t(measure.length ? 'atlas.measureSecond' : 'atlas.measureFirst')}</span>}
            <button className="text-muted hover:text-ink" onClick={() => setMeasure(null)} aria-label={t('common.close')}><X className="h-4 w-4" /></button>
          </div>
        )}
        <Legend layer={layer} />
        <div className="no-scrollbar pointer-events-auto flex max-w-full gap-1.5 overflow-x-auto pb-1">
          {CONTINENTS.map((c) => (
            <button key={c} className="chip shrink-0 bg-surface/95 shadow-card backdrop-blur hover:border-accent/50 hover:text-ink"
              onClick={() => { setSelected(null); flyToContinent(c); }}>
              {tx.continent(c)}
            </button>
          ))}
        </div>
      </div>

      {/* country panel */}
      <AnimatePresence>
        {selected && (
          isMobile ? (
            <MobileSheet key="sheet" onClose={close}>
              {(onScrollTop, full) => <CountryPanel key={selected} id={selected} onScrollTop={onScrollTop} compact={full} actions={{ onSelectCountry: openFromPanel, onFeature, onPoint, onClose: close, onBack: panelBack }} />}
            </MobileSheet>
          ) : (
          <motion.aside key="panel" initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }} transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            className="absolute bottom-3 right-16 top-3 z-30 w-[400px] overflow-hidden rounded-3xl border border-line bg-surface shadow-lift">
            <CountryPanel key={selected} id={selected} actions={{ onSelectCountry: openFromPanel, onFeature, onPoint, onClose: close, onBack: panelBack }} />
          </motion.aside>
          )
        )}
      </AnimatePresence>
    </div>
  );
}

function useIsMobile() {
  const query = '(max-width: 639px)';
  const [m, setM] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const h = () => setM(mq.matches);
    mq.addEventListener('change', h);
    return () => mq.removeEventListener('change', h);
  }, []);
  return m;
}

/**
 * Bottom sheet for phones: opens at ~55% height, expands to full height as soon as the user scrolls the
 * content (or drags/taps the handle up) and collapses again by dragging the handle down. Dragging down
 * from the half state closes it.
 */
function MobileSheet({ children, onClose }: { children: (onScrollTop: (top: number) => void, full: boolean) => React.ReactNode; onClose: () => void }) {
  const { t } = useT();
  const [full, setFull] = useState(false);
  const [dragY, setDragY] = useState(0);
  const start = useRef<number | null>(null);
  const onScrollTop = (top: number) => { if (top > 12 && !full) setFull(true); };
  const down = (e: React.PointerEvent) => { start.current = e.clientY; (e.target as Element).setPointerCapture(e.pointerId); };
  const move = (e: React.PointerEvent) => { if (start.current !== null) setDragY(e.clientY - start.current); };
  const up = () => {
    if (start.current === null) return;
    const dy = dragY;
    start.current = null;
    setDragY(0);
    if (Math.abs(dy) < 6) { setFull((f) => !f); return; } // tap toggles
    if (dy < -40) setFull(true);
    else if (dy > 60) { if (full) setFull(false); else onClose(); }
  };
  return (
    <motion.aside
      initial={{ y: '100%' }} animate={{ y: Math.max(0, dragY), height: full ? 'calc(100% - 6px)' : '56%' }} exit={{ y: '100%' }}
      transition={{ type: 'spring', damping: 32, stiffness: 320 }}
      className="absolute inset-x-0 bottom-0 z-30 flex flex-col overflow-hidden rounded-t-3xl border border-line bg-surface shadow-lift"
      data-testid="country-sheet"
    >
      <button type="button" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        className="absolute inset-x-28 top-0 z-20 flex h-7 touch-none items-start justify-center pt-2" aria-label={full ? t('atlas.sheetCollapse') : t('atlas.sheetExpand')} aria-expanded={full}>
        <span className="h-1.5 w-11 rounded-full bg-white/70 shadow" />
      </button>
      <div className="min-h-0 flex-1">{children(onScrollTop, full)}</div>
    </motion.aside>
  );
}

function ToolBtn({ children, label, active, onClick }: { children: React.ReactNode; label: string; active?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} title={label} aria-label={label} aria-pressed={active} className={`grid h-11 w-11 place-items-center border-b border-line/70 transition last:border-0 ${active ? 'bg-accent/10 text-accent' : 'text-muted hover:bg-raised hover:text-ink'}`}>
      {children}
    </button>
  );
}

function Legend({ layer }: { layer: MapLayer }) {
  const { t } = useT();
  const box = 'pointer-events-auto rounded-2xl border border-line bg-surface/95 p-3 text-[11px] shadow-card backdrop-blur';
  if (layer === 'explore') return <ExploreLegend box={box} />;
  if (layer === 'knowledge') return (
    <div className={box}><div className="label mb-1.5">{t('layer.knowledge')}</div>
      <div className="grid grid-cols-1 gap-1">{[0, 1, 2, 3, 4].map((l) => <span key={l} className="flex items-center gap-2"><span className="h-3 w-5 rounded" style={{ background: MASTERY_COLORS[l] }} />{t(`mastery.${l}` as never)}</span>)}</div></div>
  );
  if (layer === 'density' || layer === 'terrain') {
    const stops = layer === 'density' ? DENSITY_STOPS : ELEV_STOPS;
    const labels = layer === 'density' ? ['1', '10', '100', '1.000', '25.000 /km²'] : ['0', '1.000', '3.000', '6.000', '8.849 m'];
    return (
      <div className={box}><div className="label mb-1.5">{t(`layer.${layer}.legend` as never)}</div>
        <div className="h-2.5 w-52 rounded-full" style={{ background: `linear-gradient(90deg, ${Array.from({ length: 11 }, (_, i) => ramp(stops, i / 10)).join(',')})` }} />
        <div className="mt-1 flex w-52 justify-between text-[10px] text-muted">{labels.map((l) => <span key={l}>{l}</span>)}</div></div>
    );
  }
  if (layer === 'climate' || layer === 'physical') {
    const groups: [string, string][] = [['A', 'Af'], ['B', 'BWh'], ['C', 'Cfb'], ['D', 'Dfb'], ['E', 'ET']];
    return (
      <div className={box}><div className="label mb-1.5">{t('layer.climate.legend')}</div>
        <div className="grid grid-cols-1 gap-1">{groups.map(([g, k]) => <span key={g} className="flex items-center gap-2"><span className="h-3 w-5 rounded" style={{ background: koppenColor(k) }} />{t(`koppenGroup.${g}` as never)}</span>)}</div>
        {layer === 'climate' && <div className="mt-1.5 text-[10px] text-faint">Köppen–Geiger · {Object.keys(KOPPEN_GROUP_COLORS).length} {t('atlas.classes')}</div>}</div>
    );
  }
  if (layer === 'timezones') return <div className={box}><div className="label mb-1">{t('layer.timezones')}</div><div className="text-muted">{t('layer.timezones.legend')}</div></div>;
  if (layer === 'water' || layer === 'mountains') return (
    <div className={box}><div className="flex items-center gap-3">
      {layer === 'water' ? <><span className="flex items-center gap-1.5"><span className="h-0.5 w-5 rounded" style={{ background: 'var(--river)' }} />{t('kind.river')}</span><span className="flex items-center gap-1.5"><span className="h-3 w-4 rounded" style={{ background: 'var(--lake)' }} />{t('kind.lake')}</span></> :
        <><span className="flex items-center gap-1.5"><span className="h-3 w-4 rounded" style={{ background: 'var(--range)' }} />{t('kind.range')}</span><span className="flex items-center gap-1.5">▲ {t('atlas.peaks3000')}</span></>}
    </div></div>
  );
  return null;
}

const CLOCK_DEFAULT = ['NLD', 'GBR', 'USA', 'BRA', 'ZAF', 'IND', 'CHN', 'JPN', 'AUS', 'NZL'];
function WorldClock({ onClose, onPick }: { onClose: () => void; onPick: (id: string) => void }) {
  const atlas = useAtlas();
  const tx = useT();
  const [now, setNow] = useState(new Date());
  useEffect(() => { const id = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(id); }, []);
  const rows = CLOCK_DEFAULT.map((id) => atlas.byId.get(id)!).filter((c) => c?.capitalTz);
  return (
    <motion.div initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 10 }} className="absolute right-16 top-[4.25rem] z-30 w-[290px] rounded-2xl border border-line bg-surface p-4 shadow-lift sm:top-3">
      <div className="mb-2 flex items-center justify-between"><span className="label">{tx.t('atlas.clock')}</span><button onClick={onClose} aria-label={tx.t('common.close')}><X className="h-4 w-4 text-muted" /></button></div>
      <ul className="divide-y divide-line">
        {rows.map((c) => {
          const time = new Intl.DateTimeFormat(tx.locale, { timeZone: c.capitalTz!, hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(now);
          const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: c.capitalTz!, hour: '2-digit', hourCycle: 'h23' }).format(now));
          const off = zoneOffsetMinutes(c.capitalTz!, now);
          return (
            <li key={c.id}>
              <button className="flex w-full items-center gap-2.5 py-2 text-left" onClick={() => onPick(c.id)}>
                <Flag code={c.cca2} className="h-3.5 w-5" />
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{tx.capital(c.capitals[0])}</span><span className="text-[10px] text-muted">{off != null ? formatOffset(off) : ''}</span></span>
                <span>{hour >= 6 && hour < 18 ? '☀' : '☾'}</span>
                <span className="font-mono text-sm font-semibold tabular-nums">{time}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[10px] text-faint">{tx.t('atlas.clockNote')}</p>
      <div className="mt-3 grid gap-1.5">
        <Link to="/clock" className="btn-secondary w-full justify-center text-sm" data-testid="atlas-to-clock">{tx.t('clock.open')}</Link>
        <Link to="/antipode" className="btn-ghost w-full justify-center text-sm" data-testid="atlas-to-antipode">{tx.t('antipode.title')}</Link>
      </div>
    </motion.div>
  );
}

function ExploreLegend({ box }: { box: string }) {
  const { t } = useT();
  const atlas = useAtlas();
  const items = useProgress((s) => s.items);
  const st = useMemo(() => discoveryStats(atlas, items), [atlas, items]);
  return (
    <div className={box}><div className="label mb-1.5">{t('layer.explore')}</div>
      <div className="mb-2 font-display text-lg font-semibold">{t('explore.count', { n: st.discovered, total: st.total })}</div>
      <ProgressBar value={st.discovered / st.total} className="mb-2 w-52" label={t('layer.explore')} />
      <div className="grid gap-1">
        <span className="flex items-center gap-2"><span className="h-3 w-5 rounded" style={{ background: 'var(--pol-1)' }} />{t('explore.discovered')}</span>
        <span className="flex items-center gap-2"><span className="h-3 w-5 rounded" style={{ background: `color-mix(in srgb, var(--pol-1) 40%, ${FOG})` }} />{t('explore.seen')}</span>
        <span className="flex items-center gap-2"><span className="h-3 w-5 rounded" style={{ background: FOG }} />{t('explore.fog')}</span>
      </div>
    </div>
  );
}
