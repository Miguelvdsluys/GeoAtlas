import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode } from 'react';
import { geoCircle, geoGraticule10, geoPath, type GeoPath, type GeoProjection } from 'd3-geo';
import * as d3gp from 'd3-geo-projection';
import { zoom as d3zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from 'd3-zoom';
import { select } from 'd3-selection';
import 'd3-transition';
import type { Feature, Geometry, MultiPolygon, Polygon } from 'geojson';
import { useAtlas, useClimate, usePhysical } from '@/data/atlas';
import type { AtlasData, CountryShape, PhysFeature } from '@/data/types';
import { useProgress } from '@/state/progress';
import { useReducedMotion, type ProjectionId } from '@/state/settings';
import { countryMastery } from '@/lib/srs';
import { DISCOVERED_LEVEL } from '@/lib/explore';
import { subsolarPoint, zoneOffsetMinutes, koppenColor } from '@/lib/geo';
import {
  makeProjection, focusGeometry, politicalColoring, MASTERY_COLORS, ramp, DENSITY_STOPS, ELEV_STOPS, TZ_COLORS,
  densityT, elevT, tzBand,
} from '@/lib/mapUtil';
import { useT } from '@/i18n';

/** Colour of countries still under the fog on the discovery map. */
export const FOG = '#5d6b7a';
export interface PhysLayers { lakes?: boolean; rivers?: boolean; ranges?: boolean; deserts?: boolean }
export type MapLayer = 'political' | 'physical' | 'density' | 'terrain' | 'climate' | 'timezones' | 'water' | 'mountains' | 'knowledge' | 'explore' | 'plain';
export type CountryMark = 'correct' | 'wrong' | 'target' | 'hint' | 'dim' | 'chosen' | 'route' | 'start' | 'end';

export interface MapMarker {
  id?: string; lng: number; lat: number;
  kind: 'pin' | 'target' | 'dot' | 'capital' | 'city' | 'peak' | 'guess' | 'visit';
  label?: string; color?: string; onClick?: () => void;
}
export interface MapLine { from: [number, number]; to: [number, number]; color?: string; dashed?: boolean }
export interface MapHandle {
  flyTo: (ids: string[] | null, opts?: { maxZoom?: number; duration?: number; padRight?: number; padBottom?: number }) => void;
  flyToPoints: (pts: [number, number][], opts?: { maxZoom?: number; duration?: number }) => void;
  flyToPoint: (lng: number, lat: number, k?: number) => void;
  reset: () => void;
  zoomBy: (f: number) => void;
}

/** A clickable place drawn on top of the countries (e.g. an overseas part of a country, see lib/overseas). */
export interface MapArea { id: string; geometry: Geometry; label: string; flag?: string | null; tiny?: boolean; /** Country this area covers completely, whose own label is then hidden. */ covers?: string }

export interface WorldMapProps {
  layer?: MapLayer;
  areas?: MapArea[];
  projection?: ProjectionId;
  fills?: Record<string, string>;
  marks?: Record<string, CountryMark>;
  selected?: string | null;
  onCountryClick?: (id: string, lngLat: [number, number]) => void;
  onMapClick?: (lngLat: [number, number]) => void;
  onHover?: (id: string | null) => void;
  markers?: MapMarker[];
  lines?: MapLine[];
  showLabels?: boolean;
  showCapitals?: boolean;
  interactive?: boolean;
  focusIds?: string[] | null;
  focusMaxZoom?: number;
  restrict?: Set<string> | null;
  quiz?: boolean;
  highlightFeature?: string | null;
  physicalOverlay?: boolean;
  /** Draw only some physical layers (unlabelled), e.g. lakes on a pinpoint map where a lake is asked. */
  physLayers?: PhysLayers;
  dayNight?: boolean;
  graticule?: boolean;
  tooltip?: (id: string) => ReactNode;
  className?: string;
  ariaLabel?: string;
  children?: ReactNode;
}

/**
 * Projecting ~250 countries is by far the most expensive step of drawing a map, so it happens once per projection,
 * at a fixed reference scale, and every map size is drawn by scaling those paths with an SVG transform (strokes use
 * non-scaling-stroke). The whole map uses simplified shapes; detailed borders are added lazily for zoomed-in views.
 * Before, every size change (layout animations, the keyboard, rotating) re-projected the detailed shapes, which
 * froze slow phones for seconds and left quiz maps blank.
 */
const REF_SCALE = 150;
// Untyped in @types/d3-geo-projection: projects a GeoJSON object to planar coordinates in one pass.
const geoProject = (d3gp as unknown as { geoProject: (o: object, p: GeoProjection) => object }).geoProject;
interface GeoEntry { atlas: object; ref: GeoProjection; shapes: RefShape[]; hi: Map<string, string>; ready: Promise<GeoEntry>; done: boolean }
const PATH_CACHE = new Map<string, GeoEntry>();
function refProjection(id: ProjectionId): GeoProjection {
  return makeProjection(id === 'orthographic' ? 'naturalEarth' : id).scale(REF_SCALE).translate([0, 0]);
}
/** Projects all countries for a projection in small time slices, so the page stays responsive while it runs. */
function geoEntry(atlas: AtlasData, projId: ProjectionId): GeoEntry {
  const hit = PATH_CACHE.get(projId);
  if (hit && hit.atlas === atlas) return hit;
  const ref = refProjection(projId);
  // Project each shape once, then measure the planar result (much cheaper than projecting it four times).
  const planar = geoPath().digits(1);
  const entry = { atlas, ref, shapes: [], hi: new Map(), done: false } as unknown as GeoEntry;
  entry.ready = new Promise<GeoEntry>((resolve) => {
    let i = 0;
    const step = () => {
      const end = performance.now() + 10;
      while (i < atlas.shapesLo.length && performance.now() < end) {
        const s = atlas.shapesLo[i++];
        const c = atlas.byId.get(s.id);
        const g = geoProject(s, ref) as Feature;
        const focus = geoProject(focusGeometry(s), ref) as Feature;
        const d = planar(g) || '';
        if (!d) continue;
        const [cx, cy] = planar.centroid(focus);
        const [[x0, y0], [x1, y1]] = planar.bounds(g);
        entry.shapes.push({ id: s.id, d, cx, cy, area: planar.area(focus), tiny: (c?.area ?? Infinity) < 3000, playable: !!c?.sovereign, box: [x0, y0, x1, y1] });
      }
      if (i < atlas.shapesLo.length) { setTimeout(step, 0); return; }
      entry.done = true;
      resolve(entry);
    };
    step();
  });
  PATH_CACHE.set(projId, entry);
  return entry;
}
const COLORING = new WeakMap<object, Map<string, number>>();
function cachedColoring(atlas: ReturnType<typeof useAtlas>) {
  let c = COLORING.get(atlas);
  if (!c) { c = politicalColoring(atlas.countries); COLORING.set(atlas, c); }
  return c;
}

interface Projected { id: string; d: string; cx: number; cy: number; areaPx: number; small: boolean; playable: boolean }
/** Country paths in reference units (see REF_SCALE), independent of the map's size. */
interface RefShape { id: string; d: string; cx: number; cy: number; area: number; tiny: boolean; playable: boolean; box: [number, number, number, number] }

const MARK_FILL: Record<CountryMark, string> = {
  correct: 'var(--good-fill)', wrong: 'var(--bad-fill)', target: 'var(--target-fill)', hint: 'var(--hint-fill)', dim: 'var(--dim-fill)',
  chosen: 'var(--chosen-fill)', route: 'var(--route-fill)', start: 'var(--start-fill)', end: 'var(--end-fill)',
};

function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const w = Math.round(e.contentRect.width), h = Math.round(e.contentRect.height);
      setSize((s) => (s.w === w && s.h === h ? s : { w, h }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

export function buildProjection(id: ProjectionId, w: number, h: number): GeoProjection {
  const p = makeProjection(id === 'orthographic' ? 'naturalEarth' : id);
  if (id === 'mercator') {
    p.fitExtent([[4, 4], [w - 4, h - 4]], { type: 'MultiPoint', coordinates: [[-179.9, -58], [179.9, 82]] } as never);
  } else {
    p.fitExtent([[6, 6], [w - 6, h - 6]], { type: 'Sphere' });
  }
  return p;
}

type Box = [[number, number], [number, number]];
/**
 * The box to frame a country in. Fiji and Russia run across the 180° line, so the flat map cuts them in two and draws
 * a part on the far side. Framing both parts would show the whole world, so only the side of the largest part counts.
 */
export function focusBounds(shape: CountryShape, projection: GeoProjection): Box {
  const planar = geoPath();
  const g = (geoProject(focusGeometry(shape), projection) as Feature<Polygon | MultiPolygon>).geometry;
  const parts = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map((coordinates) => {
    const part = { type: 'Polygon' as const, coordinates };
    return { area: planar.area(part), box: planar.bounds(part) as Box };
  }).sort((p, q) => q.area - p.area);
  const middle = ([[a], [c]]: Box) => (a + c) / 2;
  const [[left], [right]] = geoPath(projection).bounds({ type: 'Sphere' });
  const near = parts.filter((p) => Math.abs(middle(p.box) - middle(parts[0].box)) < (right - left) / 2).map((p) => p.box);
  return [
    [Math.min(...near.map((r) => r[0][0])), Math.min(...near.map((r) => r[0][1]))],
    [Math.max(...near.map((r) => r[1][0])), Math.max(...near.map((r) => r[1][1]))],
  ];
}

const CountryLayer = memo(function CountryLayer({
  paths, fill, marks, restrict, onEnter, onLeave, onClick,
}: {
  paths: Projected[];
  fill: (id: string) => string;
  marks?: Record<string, CountryMark>;
  restrict?: Set<string> | null;
  onEnter: (id: string, e: React.PointerEvent) => void;
  onLeave: () => void;
  onClick: (id: string, e: React.MouseEvent) => void;
}) {
  return (
    <g className="countries">
      {paths.map((p) => {
        const m = marks?.[p.id];
        const off = restrict && !restrict.has(p.id);
        return (
          <path
            key={p.id}
            d={p.d}
            className={`country${off ? ' off' : ''}${m ? ` mark-${m}` : ''}`}
            fill={m ? MARK_FILL[m] : fill(p.id)}
            onPointerEnter={off ? undefined : (e) => onEnter(p.id, e)}
            onPointerLeave={off ? undefined : onLeave}
            onClick={off ? undefined : (e) => onClick(p.id, e)}
            data-id={p.id}
          />
        );
      })}
    </g>
  );
});

export const WorldMap = forwardRef<MapHandle, WorldMapProps>(function WorldMap(props, ref) {
  const {
    layer = 'political', projection: projId = 'naturalEarth', fills, marks, selected, onCountryClick, onMapClick, onHover,
    areas, markers, lines, showLabels = true, showCapitals = false, interactive = true, focusIds, focusMaxZoom = 8, restrict, quiz = false,
    highlightFeature, physicalOverlay, physLayers, dayNight = false, graticule = true, tooltip, className = '', ariaLabel, children,
  } = props;
  const atlas = useAtlas();
  const { t, name, fname, lang } = useT();
  const reduced = useReducedMotion();
  const [wrapRef, { w, h }] = useSize<HTMLDivElement>();
  const svgRef = useRef<SVGSVGElement>(null);
  const gRef = useRef<SVGGElement>(null);
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const [k, setK] = useState(1);
  const [view, setView] = useState(0);
  const [hiTick, setHiTick] = useState(0);
  const transformRef = useRef<ZoomTransform>(zoomIdentity);
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const items = useProgress((s) => (layer === 'knowledge' || layer === 'explore' ? s.items : null));

  const needsPhys = physicalOverlay || !!highlightFeature || !!(physLayers && Object.values(physLayers).some(Boolean)) || ['physical', 'terrain', 'water', 'mountains'].includes(layer);
  const { phys } = usePhysicalMaybe(needsPhys);
  const climate = useClimate(layer === 'climate');

  const projection = useMemo(() => (w && h ? buildProjection(projId, w, h) : null), [projId, w, h]);
  const path = useMemo<GeoPath | null>(() => (projection ? geoPath(projection) : null), [projection]);

  const [geo, setGeo] = useState<GeoEntry | null>(() => {
    const e = PATH_CACHE.get(projId);
    return e && e.done && e.atlas === atlas ? e : null;
  });
  useEffect(() => {
    const e = geoEntry(atlas, projId);
    if (e.done) { setGeo(e); return; }
    let alive = true;
    void e.ready.then(() => { if (alive) setGeo(e); });
    return () => { alive = false; };
  }, [atlas, projId]);
  /** Screen = a * reference + (x, y); exact, since both projections differ only in scale and translation. */
  const fit = useMemo(() => {
    if (!projection || !geo) return null;
    const A: [number, number] = [0, 0], B: [number, number] = [60, 30];
    const pa = projection(A)!, pb = projection(B)!, ra = geo.ref(A)!, rb = geo.ref(B)!;
    const a = (pb[0] - pa[0]) / (rb[0] - ra[0]);
    return { a, x: pa[0] - a * ra[0], y: pa[1] - a * ra[1] };
  }, [projection, geo]);
  const paths = useMemo<Projected[]>(() => {
    if (!fit || !geo) return [];
    const a2 = fit.a * fit.a;
    return geo.shapes.map((s) => {
      const areaPx = s.area * a2;
      return { id: s.id, d: s.d, cx: fit.a * s.cx + fit.x, cy: fit.a * s.cy + fit.y, areaPx, small: s.tiny || areaPx < 2, playable: s.playable };
    });
  }, [geo, fit]);

  const coloring = useMemo(() => cachedColoring(atlas), [atlas]);
  const fillFn = useMemo(() => {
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

  // On tall, narrow containers (phones) start zoomed in so the map fills the height.
  const baseTransform = useMemo(() => {
    if (!projection || !path || !w || !h || h < w * 0.75) return zoomIdentity;
    let y0: number, y1: number;
    if (projId === 'mercator') { y0 = projection([0, 82])![1]; y1 = projection([0, -58])![1]; }
    else [[, y0], [, y1]] = path.bounds({ type: 'Sphere' });
    const k0 = Math.min(3.2, (h * 0.96) / Math.max(1, y1 - y0));
    if (k0 <= 1.05) return zoomIdentity;
    const c = projection([15, 20])!;
    return zoomIdentity.translate(w / 2, h / 2).scale(k0).translate(-c[0], -(y0 + y1) / 2);
  }, [projection, path, w, h, projId]);

  // ---- zoom ---------------------------------------------------------------------------------
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !w || !h) return;
    const z = d3zoom<SVGSVGElement, unknown>()
      // a fixed extent: d3 otherwise measures the svg at every transition, and a map that is briefly 0 px wide
      // (a question sliding out) turned the zoom into NaN, leaving the map blank until it was opened again
      .extent([[0, 0], [w, h]])
      .scaleExtent([1, 80])
      .translateExtent([[-w * 0.25, -h * 0.25], [w * 1.25, h * 1.25]])
      .clickDistance(5)
      .filter((ev: Event & { button?: number; ctrlKey?: boolean; type: string }) => interactive && (!ev.ctrlKey || ev.type === 'wheel') && !ev.button)
      .on('zoom', (ev) => {
        const tf = ev.transform;
        if (!Number.isFinite(tf.k) || !Number.isFinite(tf.x) || !Number.isFinite(tf.y)) return;
        transformRef.current = ev.transform;
        gRef.current?.setAttribute('transform', ev.transform.toString());
        setK((prev) => (Math.abs(prev - ev.transform.k) / prev > 0.04 ? ev.transform.k : prev));
      })
      .on('end', (ev) => { setK(ev.transform.k); setView((v) => v + 1); });
    zoomRef.current = z;
    const sel = select(svg);
    sel.call(z);
    if (!interactive) sel.on('dblclick.zoom', null);
    const cur = transformRef.current;
    sel.call(z.transform, cur.k === 1 && cur.x === 0 && cur.y === 0 ? baseTransform : cur);
    return () => { sel.on('.zoom', null); };
  }, [w, h, interactive, baseTransform]);

  // ---- detail on zoom: swap in detailed borders for the countries in view, a few at a time ---------------
  const detail = !!fit && !!geo && atlas.shapesLo !== atlas.shapes && (k * Math.max(w, h)) / 1000 >= 2.5;
  useEffect(() => {
    if (!detail || !fit || !geo) return;
    const t = transformRef.current;
    const [sx0, sy0] = t.invert([0, 0]);
    const [sx1, sy1] = t.invert([w, h]);
    const x0 = (sx0 - fit.x) / fit.a, x1 = (sx1 - fit.x) / fit.a, y0 = (sy0 - fit.y) / fit.a, y1 = (sy1 - fit.y) / fit.a;
    const todo = geo.shapes.filter((p) => !geo.hi.has(p.id) && p.box[2] >= x0 && p.box[0] <= x1 && p.box[3] >= y0 && p.box[1] <= y1).map((p) => p.id);
    if (!todo.length) return;
    const hiPath = geoPath(geo.ref).digits(2);
    let i = 0;
    let timer = 0;
    const step = () => {
      const end = performance.now() + 12;
      while (i < todo.length && performance.now() < end) {
        const s = atlas.shapeById.get(todo[i++]);
        if (s) geo.hi.set(s.id, hiPath(s) || '');
      }
      setHiTick((x) => x + 1);
      if (i < todo.length) timer = window.setTimeout(step, 0);
    };
    timer = window.setTimeout(step, 0);
    return () => window.clearTimeout(timer);
  }, [detail, view, geo, fit, atlas, w, h]);
  const shown = useMemo<Projected[]>(() => {
    if (!detail || !geo) return paths;
    return paths.map((p) => { const d = geo.hi.get(p.id); return d ? { ...p, d } : p; });
    // hiTick: geo.hi is filled in place
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail, geo, paths, hiTick]);
  const pathById = useMemo(() => new Map(shown.map((p) => [p.id, p])), [shown]);
  const refTransform = fit ? `matrix(${fit.a},0,0,${fit.a},${fit.x},${fit.y})` : undefined;

  const dur = reduced ? 0 : 750;
  type FlyOpts = { maxZoom?: number; duration?: number; padRight?: number; padBottom?: number };
  /** Animate so that the projected box [x0,y0]-[x1,y1] fits the free part of the map. */
  const fitBox = useCallback((x0: number, y0: number, x1: number, y1: number, opts: FlyOpts) => {
    const svg = svgRef.current, z = zoomRef.current;
    if (!svg || !z) return;
    let tr = baseTransform;
    if (Number.isFinite(x0)) {
      const pad = 0.12;
      const bw = Math.max(x1 - x0, 4), bh = Math.max(y1 - y0, 4);
      const pr = opts.padRight && w > 900 ? opts.padRight : 0;
      const pb = opts.padBottom ? Math.min(opts.padBottom, h * 0.7) : 0;
      const ew = w - pr, eh = h - pb;
      const scale = Math.max(1, Math.min(opts.maxZoom ?? focusMaxZoom, (1 - pad * 2) / Math.max(bw / ew, bh / eh)));
      tr = zoomIdentity.translate(ew / 2, eh / 2).scale(scale).translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
    }
    select(svg).transition().duration(opts.duration ?? dur).call(z.transform, tr);
  }, [w, h, dur, focusMaxZoom, baseTransform]);

  const flyTo = useCallback((ids: string[] | null, opts: FlyOpts = {}) => {
    if (!projection) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const id of ids ?? []) {
      const s = atlas.shapeById.get(id);
      if (!s) continue;
      const [[a, b], [c, d]] = focusBounds(s, projection);
      x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, c); y1 = Math.max(y1, d);
    }
    fitBox(x0, y0, x1, y1, opts);
  }, [atlas, projection, fitBox]);

  /** Frame a set of [lng, lat] points (e.g. a pinpoint guess and the answer). */
  const flyToPoints = useCallback((pts: [number, number][], opts: FlyOpts = {}) => {
    if (!projection) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const ll of pts) {
      const p = projection(ll);
      if (!p) continue;
      x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]);
    }
    const m = 18; // keep pins away from the edges
    fitBox(x0 - m, y0 - m, x1 + m, y1 + m, { maxZoom: 6, ...opts });
  }, [projection, fitBox]);

  const flyToPoint = useCallback((lng: number, lat: number, kk = 5) => {
    const svg = svgRef.current, z = zoomRef.current;
    if (!svg || !z || !projection) return;
    const p = projection([lng, lat]);
    if (!p) return;
    select(svg).transition().duration(dur).call(z.transform, zoomIdentity.translate(w / 2, h / 2).scale(kk).translate(-p[0], -p[1]));
  }, [projection, w, h, dur]);

  useImperativeHandle(ref, () => ({
    flyTo, flyToPoint, flyToPoints,
    reset: () => flyTo(null),
    zoomBy: (f: number) => { const svg = svgRef.current, z = zoomRef.current; if (svg && z) select(svg).transition().duration(reduced ? 0 : 300).call(z.scaleBy, f); },
  }), [flyTo, flyToPoint, flyToPoints, reduced]);

  const focusKey = focusIds?.join(',') ?? '';
  useEffect(() => {
    if (!path) return;
    if (focusIds && focusIds.length) flyTo(focusIds);
    else if (focusIds === null) flyTo(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey, path]);

  // ---- interaction --------------------------------------------------------------------------
  const toLngLat = useCallback((clientX: number, clientY: number): [number, number] | null => {
    const svg = svgRef.current;
    if (!svg || !projection?.invert) return null;
    const r = svg.getBoundingClientRect();
    const [x, y] = transformRef.current.invert([clientX - r.left, clientY - r.top]);
    const ll = projection.invert([x, y]);
    return ll && Number.isFinite(ll[0]) ? [ll[0], ll[1]] : null;
  }, [projection]);

  const cbRef = useRef({ onCountryClick, onHover, onMapClick, toLngLat });
  cbRef.current = { onCountryClick, onHover, onMapClick, toLngLat };
  const onEnter = useCallback((id: string, e: React.PointerEvent) => {
    if (e.pointerType === 'touch') return;
    const r = svgRef.current!.getBoundingClientRect();
    setHover({ id, x: e.clientX - r.left, y: e.clientY - r.top });
    cbRef.current.onHover?.(id);
  }, []);
  const onLeave = useCallback(() => { setHover(null); cbRef.current.onHover?.(null); }, []);
  const onClick = useCallback((id: string, e: React.MouseEvent) => {
    const { onCountryClick: cc, onMapClick: mc, toLngLat: tl } = cbRef.current;
    if (mc) return; // handled by svg click
    e.stopPropagation();
    const ll = tl(e.clientX, e.clientY) ?? [0, 0];
    cc?.(id, ll);
  }, []);
  const onSvgClick = (e: React.MouseEvent) => {
    if (e.defaultPrevented) return;
    if (!onMapClick) return;
    const ll = toLngLat(e.clientX, e.clientY);
    if (ll) onMapClick(ll);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!hover) return;
    const r = svgRef.current!.getBoundingClientRect();
    setHover((hv) => (hv ? { ...hv, x: e.clientX - r.left, y: e.clientY - r.top } : hv));
  };
  const onKey = (e: React.KeyboardEvent) => {
    const svg = svgRef.current, z = zoomRef.current;
    if (!svg || !z || !interactive) return;
    const step = 60;
    const map: Record<string, () => void> = {
      ArrowLeft: () => select(svg).call(z.translateBy, step / transformRef.current.k, 0),
      ArrowRight: () => select(svg).call(z.translateBy, -step / transformRef.current.k, 0),
      ArrowUp: () => select(svg).call(z.translateBy, 0, step / transformRef.current.k),
      ArrowDown: () => select(svg).call(z.translateBy, 0, -step / transformRef.current.k),
      '+': () => select(svg).call(z.scaleBy, 1.4), '=': () => select(svg).call(z.scaleBy, 1.4),
      '-': () => select(svg).call(z.scaleBy, 1 / 1.4), '0': () => flyTo(null),
    };
    if (map[e.key]) { e.preventDefault(); map[e.key](); }
  };

  // ---- derived overlays ---------------------------------------------------------------------
  const sphereD = useMemo(() => (path ? path({ type: 'Sphere' }) || '' : ''), [path]);
  const gratD = useMemo(() => (path && graticule ? path(geoGraticule10()) || '' : ''), [path, graticule]);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!dayNight && layer !== 'timezones') return;
    const id = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(id);
  }, [dayNight, layer]);
  const nightD = useMemo(() => {
    if (!path || !dayNight) return null;
    const [slng, slat] = subsolarPoint(now);
    const anti: [number, number] = [slng + 180, -slat];
    return {
      night: path(geoCircle().center(anti).radius(90)()) || '',
      twilight: path(geoCircle().center(anti).radius(96)()) || '',
      sun: projection?.([slng, slat]) ?? null,
    };
  }, [path, projection, dayNight, now]);

  const climateImg = useClimateImage(layer === 'climate' ? climate : null, projection, w, h, projId);

  const physFeatures = useMemo(() => {
    if (!phys || !path) return null;
    const show = layer === 'physical' || layer === 'water' || layer === 'mountains' || layer === 'terrain' || physicalOverlay;
    const meta = atlas.featureById;
    const pl = physLayers ?? {};
    const rivers = (show && layer !== 'mountains') || pl.rivers ? phys.rivers.map((f) => ({ id: String(f.id), d: path(f) || '', rank: meta.get(String(f.id))?.rank ?? 6 })) : [];
    const lakes = (show && layer !== 'mountains') || pl.lakes ? phys.lakes.map((f) => ({ id: String(f.id), d: path(f) || '' })) : [];
    const ranges = (show && layer !== 'water') || pl.ranges ? phys.regions.filter((f) => String(f.id).startsWith('range:')).map((f) => ({ id: String(f.id), d: path(f) || '' })) : [];
    const deserts = layer === 'physical' || pl.deserts ? phys.regions.filter((f) => String(f.id).startsWith('desert:')).map((f) => ({ id: String(f.id), d: path(f) || '' })) : [];
    let highlight: { d: string; kind: string } | null = null;
    if (highlightFeature) {
      const all: Feature[] = [...phys.rivers, ...phys.lakes, ...phys.regions, ...phys.marine];
      const f = all.find((x) => String(x.id) === highlightFeature);
      if (f) highlight = { d: path(f) || '', kind: highlightFeature.split(':')[0] };
    }
    return { rivers, lakes, ranges, deserts, highlight };
  }, [phys, path, layer, physicalOverlay, physLayers?.lakes, physLayers?.rivers, physLayers?.ranges, physLayers?.deserts, highlightFeature, atlas]);

  const marineLabels = useMemo(() => {
    if (!projection || quiz || !(layer === 'physical' || layer === 'water')) return [];
    return atlas.features.filter((f) => (f.kind === 'ocean' || f.kind === 'sea') && (f.rank ?? 9) <= 3).map((f) => {
      const p = projection([f.lng, f.lat]);
      return p ? { id: f.id, x: p[0], y: p[1], text: fname(f), ocean: f.kind === 'ocean' } : null;
    }).filter(Boolean) as { id: string; x: number; y: number; text: string; ocean: boolean }[];
  }, [projection, atlas, layer, quiz, fname]);

  const peaks = useMemo(() => {
    if (!projection || !(layer === 'terrain' || layer === 'mountains')) return [];
    return atlas.features.filter((f): f is PhysFeature & { elevation: number } => f.kind === 'peak' && !!f.elevation && f.elevation > 3000).map((f) => {
      const p = projection([f.lng, f.lat]);
      return p ? { id: f.id, x: p[0], y: p[1], name: fname(f), elev: f.elevation } : null;
    }).filter(Boolean) as { id: string; x: number; y: number; name: string; elev: number }[];
  }, [projection, atlas, layer, fname]);

  const tzLines = useMemo(() => {
    if (!path || !projection || layer !== 'timezones') return null;
    const lines: { d: string; label: string; x: number; y: number }[] = [];
    for (let lon = -172.5; lon <= 180; lon += 15) {
      const d = path({ type: 'LineString', coordinates: Array.from({ length: 37 }, (_, i) => [lon, -85 + i * (170 / 36)]) }) || '';
      const off = Math.round((lon + 7.5) / 15);
      const p = projection([lon + 7.5, 78]);
      lines.push({ d, label: off === 0 ? 'UTC' : `${off > 0 ? '+' : '−'}${Math.abs(off)}`, x: p?.[0] ?? 0, y: p?.[1] ?? 0 });
    }
    return lines;
  }, [path, projection, layer]);

  const covered = useMemo(() => new Set((areas ?? []).map((a) => a.covers).filter(Boolean) as string[]), [areas]);
  const labelNodes = useMemo(() => {
    if (!showLabels || quiz) return [];
    return paths.filter((p) => {
      const c = atlas.byId.get(p.id);
      return c && c.status !== 'special' && (c.sovereign || k > 3) && p.areaPx * k * k > 1400 && !covered.has(p.id);
    });
  }, [paths, showLabels, quiz, k, atlas, covered]);

  const capitalNodes = useMemo(() => {
    if (!showCapitals || !projection) return [];
    return atlas.playable.flatMap((c) => c.capitals.slice(0, 1).map((cap) => {
      const p = projection([cap.lng, cap.lat]);
      return p ? { id: c.id, x: p[0], y: p[1], label: cap[lang] } : null;
    })).filter(Boolean) as { id: string; x: number; y: number; label: string }[];
  }, [showCapitals, projection, atlas, lang]);

  const projMarkers = useMemo(() => (projection && markers ? markers.map((m) => ({ ...m, p: projection([m.lng, m.lat]) })).filter((m) => m.p) : []), [projection, markers]);
  const projLines = useMemo(() => (path && lines ? lines.map((l) => ({ ...l, d: path({ type: 'LineString', coordinates: [l.from, l.to] }) || '' })) : []), [path, lines]);

  const selectedOutline = useMemo(() => {
    const ids = new Set<string>();
    if (selected) ids.add(selected);
    if (marks) for (const [id, m] of Object.entries(marks)) if (m !== 'dim') ids.add(id);
    return [...ids].map((id) => pathById.get(id)).filter(Boolean) as Projected[];
  }, [selected, marks, pathById]);

  const projAreas = useMemo(() => (path && areas ? areas.map((a) => {
    const d = path(a.geometry) || '';
    const [cx, cy] = path.centroid(a.geometry);
    return { ...a, d, cx, cy, areaPx: path.area(a.geometry) };
  }).filter((a) => a.d) : []), [path, areas]);
  const areaById = useMemo(() => new Map((areas ?? []).map((a) => [a.id, a])), [areas]);

  const inv = 1 / k;
  const smallNodes = useMemo(() => paths.filter((p) => p.small && p.playable && p.areaPx * k * k < 400 && (!restrict || restrict.has(p.id))), [paths, restrict, k]);

  return (
    <div ref={wrapRef} className={`worldmap relative h-full w-full overflow-hidden ${className}`} data-layer={layer}>
      {w > 0 && projection && path && (
        <svg
          ref={svgRef}
          width={w}
          height={h}
          className={`block select-none touch-none outline-none ${onMapClick ? 'cursor-crosshair' : interactive ? 'cursor-grab active:cursor-grabbing' : ''}`}
          role="application"
          aria-label={ariaLabel ?? t('map.aria')}
          tabIndex={interactive ? 0 : -1}
          onKeyDown={onKey}
          onClick={onSvgClick}
          onPointerMove={onMove}
        >
          <defs>
            <pattern id="desert-pattern" width="6" height="6" patternUnits="userSpaceOnUse">
              <circle cx="1.5" cy="1.5" r="0.7" fill="var(--desert-dot)" />
            </pattern>
            <filter id="soft-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3" /></filter>
          </defs>
          <g ref={gRef}>
            {projId === 'mercator' ? <rect x={-w} y={-h} width={w * 3} height={h * 3} className="ocean" /> : <path d={sphereD} className="ocean" />}
            {gratD && <path d={gratD} className="graticule" />}
            {climateImg && <image href={climateImg.href} x={0} y={0} width={w} height={h} opacity={0.92} preserveAspectRatio="none" />}
            <g transform={refTransform}>
              <CountryLayer paths={shown} fill={fillFn} marks={marks} restrict={restrict} onEnter={onEnter} onLeave={onLeave} onClick={onClick} />
            </g>
            {projAreas.length > 0 && (
              <g className="countries map-areas">
                {projAreas.map((a) => (
                  <path key={a.id} d={a.d} className="country" fill={fills?.[a.id] ?? 'var(--land)'} data-id={a.id}
                    onPointerEnter={(e) => onEnter(a.id, e)} onPointerLeave={onLeave} onClick={(e) => onClick(a.id, e)} />
                ))}
              </g>
            )}
            {physFeatures && (
              <g className="phys" pointerEvents="none">
                {physFeatures.deserts.map((f) => <path key={f.id} d={f.d} fill="url(#desert-pattern)" />)}
                {physFeatures.ranges.map((f) => <path key={f.id} d={f.d} className="range" />)}
                {physFeatures.lakes.map((f) => <path key={f.id} d={f.d} className="lake" />)}
                {physFeatures.rivers.map((f) => <path key={f.id} d={f.d} className="river" strokeWidth={Math.max(0.5, 2.2 - f.rank * 0.25)} />)}
              </g>
            )}
            {tzLines && (
              <g pointerEvents="none">
                {tzLines.map((l, i) => <path key={i} d={l.d} className="tzline" />)}
                {tzLines.map((l, i) => <text key={`t${i}`} transform={`translate(${l.x},${l.y}) scale(${inv})`} className="tzlabel" fontSize={10}>{l.label}</text>)}
              </g>
            )}
            <g transform={refTransform}>
              {selectedOutline.map((p) => (
                <path key={`o-${p.id}`} d={p.d} className={`country-outline co-${marks?.[p.id] ?? 'selected'}`} pointerEvents="none" />
              ))}
            </g>
            {physFeatures?.highlight && (
              <path d={physFeatures.highlight.d} className={`feature-highlight fh-${physFeatures.highlight.kind}`} pointerEvents="none" />
            )}
            {nightD && (
              <g pointerEvents="none">
                <path d={nightD.twilight} className="twilight" />
                <path d={nightD.night} className="night" />
                {nightD.sun && <circle cx={nightD.sun[0]} cy={nightD.sun[1]} r={7 * inv} className="sun" />}
              </g>
            )}
            {smallNodes.map((p) => (
              <circle
                key={`s-${p.id}`}
                cx={p.cx} cy={p.cy} r={(w < 600 ? 3 : 4.5) * inv}
                className={`small-country${marks?.[p.id] ? ` mark-${marks[p.id]}` : ''}${selected === p.id ? ' is-selected' : ''}`}
                fill={marks?.[p.id] ? MARK_FILL[marks[p.id]] : fillFn(p.id)}
                onPointerEnter={(e) => onEnter(p.id, e)}
                onPointerLeave={onLeave}
                onClick={(e) => onClick(p.id, e)}
              />
            ))}
            {projAreas.filter((a) => (a.tiny || a.areaPx < 2) && a.areaPx * k * k < 400).map((a) => (
              <circle
                key={`sa-${a.id}`}
                cx={a.cx} cy={a.cy} r={(w < 600 ? 3 : 4.5) * inv}
                className="small-country"
                fill={fills?.[a.id] ?? 'var(--land)'}
                data-id={a.id}
                onPointerEnter={(e) => onEnter(a.id, e)}
                onPointerLeave={onLeave}
                onClick={(e) => onClick(a.id, e)}
              />
            ))}
            {marineLabels.map((l) => (
              <text key={l.id} transform={`translate(${l.x},${l.y}) scale(${inv})`} className={l.ocean ? 'marine-label ocean-label' : 'marine-label'} fontSize={l.ocean ? 13 : 9.5}>{l.text}</text>
            ))}
            {peaks.map((p) => (
              <g key={p.id} transform={`translate(${p.x},${p.y}) scale(${inv})`} pointerEvents="none">
                <path d="M0,-6 L5,3 L-5,3 Z" className="peak" />
                {k > 2.5 && <text y={13} className="peak-label">{p.name} · {p.elev} m</text>}
              </g>
            ))}
            {labelNodes.map((p) => {
              const c = atlas.byId.get(p.id)!;
              return (
                <text key={`l-${p.id}`} transform={`translate(${p.cx},${p.cy}) scale(${inv})`} className={`country-label${c.sovereign ? '' : ' minor'}`} fontSize={Math.min(13, 9 + Math.sqrt(p.areaPx) / 40)} pointerEvents="none">
                  {name(c)}
                </text>
              );
            })}
            {showLabels && !quiz && projAreas.filter((a) => a.areaPx * k * k > 1400).map((a) => (
              <text key={`la-${a.id}`} transform={`translate(${a.cx},${a.cy}) scale(${inv})`} className="country-label minor" fontSize={Math.min(13, 9 + Math.sqrt(a.areaPx) / 40)} pointerEvents="none">
                {a.label}
              </text>
            ))}
            {capitalNodes.map((c) => (
              <g key={`c-${c.id}`} transform={`translate(${c.x},${c.y}) scale(${inv})`} pointerEvents="none">
                <rect x={-2.6} y={-2.6} width={5.2} height={5.2} className="capital-dot" transform="rotate(45)" />
                {k > 2.2 && <text x={6} y={3.5} className="capital-label">{c.label}</text>}
              </g>
            ))}
            {projLines.map((l, i) => <path key={`ln${i}`} d={l.d} className={`map-line${l.dashed ? ' dashed' : ''}`} stroke={l.color} pointerEvents="none" />)}
            {projMarkers.map((m, i) => (
              <g key={m.id ?? i} transform={`translate(${m.p![0]},${m.p![1]}) scale(${inv})`} className={`marker marker-${m.kind}`} onClick={m.onClick ? (e) => { e.stopPropagation(); m.onClick!(); } : undefined} style={m.onClick ? { cursor: 'pointer' } : undefined}>
                {m.kind === 'pin' || m.kind === 'guess' ? (
                  <>
                    <circle r={3} className="pin-dot" />
                    <path d="M0,0 C-7,-10 -7,-20 0,-20 C7,-20 7,-10 0,0 Z" transform="translate(0,-1)" className="pin-head" fill={m.color} />
                  </>
                ) : m.kind === 'target' ? (
                  <>
                    <circle r={10} className="target-ring" />
                    <circle r={4} className="target-dot" fill={m.color} />
                  </>
                ) : m.kind === 'peak' ? (
                  <path d="M0,-7 L6,4 L-6,4 Z" className="peak" />
                ) : (
                  <circle r={m.kind === 'capital' ? 4.5 : m.kind === 'city' ? 3.5 : m.kind === 'visit' ? 2.8 : 4} className={`dot dot-${m.kind}`} fill={m.color} pointerEvents={m.kind === 'visit' ? 'none' : undefined} />
                )}
                {m.label && <text x={9} y={4} className="marker-label">{m.label}</text>}
              </g>
            ))}
          </g>
        </svg>
      )}
      {hover && !quiz && (
        <div className="pointer-events-none absolute z-10 max-w-[240px] -translate-x-1/2 rounded-lg bg-navy/95 px-2.5 py-1.5 text-xs font-semibold text-white shadow-lift" style={{ left: hover.x, top: hover.y - 44 }}>
          {tooltip ? tooltip(hover.id) : (() => {
            const c = atlas.byId.get(hover.id);
            const a = c ? null : areaById.get(hover.id);
            const flag = c ? c.cca2 : a?.flag;
            const label = c ? name(c) : a?.label;
            return label ? <span className="flex items-center gap-1.5">{flag && <img src={`/flags/${flag.toLowerCase()}.svg`} alt="" className="h-3 w-4 rounded-[2px] object-cover" />}{label}</span> : null;
          })()}
        </div>
      )}
      {children}
    </div>
  );
});

function usePhysicalMaybe(enabled: boolean) {
  const r = usePhysical();
  return enabled ? r : { phys: null, error: null };
}

/** Renders the Köppen grid into an image aligned with the projection (cached per size/projection). */
function useClimateImage(grid: ReturnType<typeof useClimate>, projection: GeoProjection | null, w: number, h: number, projId: string) {
  const [img, setImg] = useState<{ href: string; key: string } | null>(null);
  useEffect(() => {
    if (!grid || !projection || !w || !h) return;
    const key = `${projId}:${w}x${h}`;
    if (img?.key === key) return;
    const id = requestAnimationFrame(() => {
      const scale = Math.min(2, (window.devicePixelRatio || 1) * 1.5);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.scale(scale, scale);
      const p = geoPath(projection, ctx);
      const { cells, classes } = grid;
      for (let i = 0; i < cells.length; i += 3) {
        const lon = cells[i], lat = cells[i + 1];
        ctx.beginPath();
        p({ type: 'Polygon', coordinates: [[[lon, lat], [lon, lat + 1], [lon + 1, lat + 1], [lon + 1, lat], [lon, lat]]] });
        ctx.fillStyle = koppenColor(classes[cells[i + 2]]);
        ctx.fill();
      }
      setImg({ href: canvas.toDataURL('image/png'), key });
    });
    return () => cancelAnimationFrame(id);
  }, [grid, projection, w, h, projId, img?.key]);
  return img;
}

export default WorldMap;
