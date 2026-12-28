import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { geoOrthographic, geoPath, geoGraticule10, geoContains, geoBounds, geoCircle, geoCentroid, geoArea } from 'd3-geo';
import { feature } from 'topojson-client';
import { presimplify, simplify, quantile } from 'topojson-simplify';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature } from 'geojson';
import { useAtlas, useClimate, usePhysical } from '@/data/atlas';
import type { CountryShape } from '@/data/types';
import { useReducedMotion } from '@/state/settings';
import { subsolarPoint } from '@/lib/geo';
import { focusGeometry } from '@/lib/mapUtil';
import { CITY_DOT } from '@/lib/travelColors';
import { useT } from '@/i18n';
import { type Cap, capOf, climateRaster, paintClimate, resolveColor, thinned } from './globeDraw';
import { useCountryFill } from './useCountryFill';
import type { CountryMark, MapArea, MapLayer, MapLine, MapMarker } from './WorldMap';

export interface GlobeHandle {
  flyTo: (id: string, opts?: { duration?: number; zoom?: number }) => Promise<void>;
  /** Turns to a group of countries (a continent) and zooms so they fit. */
  flyToAll: (ids: string[]) => Promise<void>;
  flyToPoint: (lng: number, lat: number, zoom?: number) => Promise<void>;
  spinTo: (id: string) => Promise<void>;
  reset: () => void;
  zoomBy: (f: number) => void;
}

export interface GlobeProps {
  layer?: MapLayer;
  /** Clickable places on top of the countries (overseas parts), as on the flat map. */
  areas?: MapArea[];
  fills?: Record<string, string>;
  marks?: Record<string, CountryMark>;
  selected?: string | null;
  markers?: MapMarker[];
  lines?: MapLine[];
  onCountryClick?: (id: string, lngLat: [number, number]) => void;
  /** A tap on the globe (sea included), with the point that was tapped. */
  onMapClick?: (lngLat: [number, number]) => void;
  autoRotate?: boolean;
  dayNight?: boolean;
  interactive?: boolean;
  className?: string;
  ariaLabel?: string;
  /** Quicker fly-to animations (for maps you navigate a lot, like Mijn reizen). */
  fast?: boolean;
  /** Draw country names on the visible side (more names as you zoom in). */
  showLabels?: boolean;
  /** Mark the capitals; their names appear once there is room for them. */
  showCapitals?: boolean;
  /** River, lake, sea, ... to light up. */
  highlightFeature?: string | null;
  /** Part of the frame covered by a panel: the globe moves to the middle of what is left. */
  inset?: { right?: number; bottom?: number };
  /** Darker, thicker country borders (like the travel map). */
  strongBorders?: boolean;
}

const simplifiedCache = new WeakMap<object, Map<number, CountryShape[]>>();
/** Country shapes with only the most important points kept (q: lower keeps fewer points). */
function simplified(atlas: ReturnType<typeof useAtlas>, q: number): CountryShape[] {
  let byQ = simplifiedCache.get(atlas);
  if (!byQ) { byQ = new Map(); simplifiedCache.set(atlas, byQ); }
  const hit = byQ.get(q);
  if (hit) return hit;
  const topo = JSON.parse(JSON.stringify(atlas.topo)) as Topology<{ countries: GeometryCollection }>;
  const pre = presimplify(topo as never);
  const simp = simplify(pre, quantile(pre, q)) as unknown as Topology<{ countries: GeometryCollection }>;
  const out = (feature(simp, simp.objects.countries) as unknown as { features: CountryShape[] }).features.map((f) => ({ ...f, id: String(f.id), geometry: dropFlipped(f.geometry) }));
  byQ.set(q, out);
  return out;
}

/** Simplifying can squash a tiny island so its ring turns inside out; on a sphere that fills the whole world. Drop those. */
function dropFlipped(g: CountryShape['geometry']): CountryShape['geometry'] {
  if (!g) return g;
  const ok = (rings: unknown) => geoArea({ type: 'Polygon', coordinates: rings } as never) < 2 * Math.PI;
  if (g.type === 'Polygon') return ok(g.coordinates) ? g : { type: 'MultiPolygon', coordinates: [] } as never;
  if (g.type === 'MultiPolygon') return { ...g, coordinates: g.coordinates.filter(ok) };
  return g;
}

function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888';
}
const MARK_VAR: Record<CountryMark, string> = {
  correct: '--good-fill', wrong: '--bad-fill', target: '--target-fill', hint: '--hint-fill', dim: '--dim-fill', chosen: '--chosen-fill', route: '--route-fill', start: '--start-fill', end: '--end-fill',
};

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export const Globe = forwardRef<GlobeHandle, GlobeProps>(function Globe(props, ref) {
  const { layer = 'political', areas, fills, marks, selected, markers, lines, onCountryClick, onMapClick, autoRotate = false, dayNight = false, interactive = true, className = '', ariaLabel, fast = false, showLabels = false, showCapitals = false, highlightFeature, inset, strongBorders = false } = props;
  const atlas = useAtlas();
  const { name, fname, lang, t } = useT();
  const reduced = useReducedMotion();
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const rot = useRef<[number, number, number]>([-10, -25, 0]);
  const zoom = useRef(1);
  const busy = useRef(false); // animating or dragging → use low-res geometry
  const raf = useRef<number | null>(null);
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const [themeTick, setThemeTick] = useState(0);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) }));
    ro.observe(el);
    const mo = new MutationObserver(() => setThemeTick((x) => x + 1));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => { ro.disconnect(); mo.disconnect(); };
  }, []);

  const lowShapes = useMemo(() => (atlas.shapesLo !== atlas.shapes ? atlas.shapesLo : simplified(atlas, 0.55)), [atlas]);
  // very light geometry for drawing while the globe moves (rotating, flying, dragging)
  const tinyShapes = useMemo(() => simplified(atlas, 0.12), [atlas]);
  // bounding cap per shape (centre + radius in degrees), so shapes on the far side are skipped
  const caps = useMemo(() => {
    const m = new Map<string, Cap>();
    for (const s of tinyShapes) {
      const { c, r } = capOf(s);
      m.set(s.id, { c, r: r + 1.5 }); // a little slack for the full-detail outline
    }
    return m;
  }, [tinyShapes]);
  const bounds = useMemo(() => atlas.shapes.map((s) => ({ s, b: geoBounds(s) })), [atlas]);

  const colors = useMemo(() => {
    void themeTick;
    if (typeof document === 'undefined') return null;
    const marksC = Object.fromEntries(Object.entries(MARK_VAR).map(([k, v]) => [k, cssVar(v)])) as Record<CountryMark, string>;
    const dark = document.documentElement.dataset.theme === 'dark';
    return { marks: marksC, land: cssVar('--land'), border: cssVar('--border'), ocean: cssVar('--ocean-fill'), ocean2: cssVar('--ocean-fill-2'), grat: cssVar('--graticule'), river: cssVar('--river'), lake: cssVar('--lake'), range: cssVar('--range'), rangeStroke: cssVar('--range-stroke'), desert: cssVar('--desert-dot'), label: cssVar('--label'), halo: cssVar('--label-halo'), accent: `rgb(${cssVar('--accent').split(' ').join(',')})`, dark };
  }, [themeTick]);

  const layerFill = useCountryFill(layer, fills);
  const fillOf = useMemo(() => {
    const cache = new Map<string, string>(); // resolving a CSS variable is slow, so once per country
    return (id: string): string => {
      if (!colors) return '#ccc';
      const mk = marks?.[id];
      if (mk) return colors.marks[mk];
      let c = cache.get(id);
      if (!c) { c = resolveColor(layerFill(id), cssVar); cache.set(id, c); }
      return c;
    };
  }, [colors, marks, layerFill]);

  const areaList = useMemo(() => (areas ?? []).map((a) => ({ ...a, cap: capOf(a.geometry), km2: geoArea(a.geometry) * 6371 ** 2 })), [areas]);
  const areaById = useMemo(() => new Map(areaList.map((a) => [a.id, a])), [areaList]);

  // biggest countries first, so they win when names overlap
  const labelList = useMemo(() => {
    if (!showLabels) return [];
    const covered = new Set(areaList.map((a) => a.covers));
    return [
      ...atlas.countries.filter((c) => c.centroid && c.area && c.status !== 'special' && !covered.has(c.id)).map((c) => ({ at: c.centroid, km2: c.area ?? 0, bold: c.sovereign, label: name(c) })),
      ...areaList.map((a) => ({ at: a.cap.c, km2: a.km2, bold: false, label: a.label })),
    ].sort((a, b) => b.km2 - a.km2);
  }, [atlas, showLabels, name, areaList]);
  const capitalList = useMemo(() => (showCapitals
    ? atlas.playable.filter((c) => c.capitals.length).sort((a, b) => (b.area ?? 0) - (a.area ?? 0)).map((c) => ({ id: c.id, at: [c.capitals[0].lng, c.capitals[0].lat] as [number, number], label: c.capitals[0][lang] }))
    : []), [atlas, showCapitals, lang]);

  // ---- layers: rivers, lakes, mountains, deserts, climate zones ------------------------------
  const physLayer = ['physical', 'terrain', 'water', 'mountains'].includes(layer);
  const { phys } = usePhysical(physLayer || !!highlightFeature);
  const physItems = useMemo(() => {
    if (!phys || !physLayer) return [];
    const item = (kind: 'desert' | 'range' | 'lake' | 'river') => (f: Feature) => ({ kind, f, thin: thinned(f), cap: capOf(f), rank: atlas.featureById.get(String(f.id))?.rank ?? 6 });
    const region = (k: string) => phys.regions.filter((f) => String(f.id).startsWith(`${k}:`));
    return [
      ...(layer === 'physical' ? region('desert').map(item('desert')) : []),
      ...(layer !== 'water' ? region('range').map(item('range')) : []),
      ...(layer !== 'mountains' ? [...phys.lakes.map(item('lake')), ...phys.rivers.map(item('river'))] : []),
    ];
  }, [phys, physLayer, layer, atlas]);
  const highlight = useMemo(() => (phys && highlightFeature
    ? [...phys.rivers, ...phys.lakes, ...phys.regions, ...phys.marine].find((f) => String(f.id) === highlightFeature) ?? null
    : null), [phys, highlightFeature]);
  const seas = useMemo(() => (layer === 'physical' || layer === 'water' ? atlas.features.filter((f) => (f.kind === 'ocean' || f.kind === 'sea') && (f.rank ?? 9) <= 3) : []), [atlas, layer]);
  const peaks = useMemo(() => (layer === 'terrain' || layer === 'mountains' ? atlas.features.filter((f) => f.kind === 'peak' && (f.elevation ?? 0) > 3000) : []), [atlas, layer]);
  const climateGrid = useClimate(layer === 'climate');
  const climate = useMemo(() => (layer === 'climate' && climateGrid ? climateRaster(climateGrid) : null), [layer, climateGrid]);
  const climateCanvas = useRef<{ key: string; el: HTMLCanvasElement } | null>(null);

  // the night moves along while the globe is open
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!dayNight) return;
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(id);
  }, [dayNight]);

  const shift = useRef<[number, number]>([0, 0]);

  const lastBusy = useRef(0);
  const sharpen = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (sharpen.current) clearTimeout(sharpen.current); }, []);
  const pathCache = useRef<{ key: string; paths: (readonly [string, Path2D])[] }>({ key: '', paths: [] });
  const projection = useMemo(() => geoOrthographic().precision(0.4).clipAngle(90), []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const { w, h } = size;
    if (!canvas || !w || !h || !colors) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const r = (Math.min(w, h) / 2 - 14) * zoom.current;
    const cx = w / 2 + shift.current[0], cy = h / 2 + shift.current[1];
    projection.translate([cx, cy]).scale(r).rotate(rot.current);
    const path = geoPath(projection, ctx);

    // atmosphere glow
    const glow = ctx.createRadialGradient(cx, cy, r * 0.92, cx, cy, r * 1.12);
    glow.addColorStop(0, colors.dark ? 'rgba(90,170,220,0.35)' : 'rgba(40,120,170,0.22)');
    glow.addColorStop(1, 'rgba(40,120,170,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx, cy, r * 1.12, 0, Math.PI * 2); ctx.fill();

    // ocean sphere with light
    const og = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
    og.addColorStop(0, colors.ocean);
    og.addColorStop(1, colors.ocean2);
    ctx.beginPath(); path({ type: 'Sphere' }); ctx.fillStyle = og; ctx.fill();

    ctx.beginPath(); path(geoGraticule10()); ctx.strokeStyle = colors.grat; ctx.lineWidth = 0.6; ctx.stroke();

    const center: [number, number] = [-rot.current[0], -rot.current[1]];
    const moving = busy.current;
    if (climate) {
      // coarse while moving, sharp once still; kept until the view changes
      const s = moving ? 0.4 : Math.min(1.5, dpr);
      const ck = `${rot.current.join(',')}|${zoom.current}|${cx},${cy}|${w}x${h}|${s}`;
      if (climateCanvas.current?.key !== ck) {
        const el = climateCanvas.current?.el ?? document.createElement('canvas');
        el.width = Math.ceil(w * s); el.height = Math.ceil(h * s);
        const c2 = el.getContext('2d')!;
        const img = c2.createImageData(el.width, el.height);
        paintClimate(img, climate, cx * s, cy * s, r * s, center);
        c2.putImageData(img, 0, 0);
        climateCanvas.current = { key: ck, el };
      }
      const { el } = climateCanvas.current!;
      ctx.drawImage(el, 0, 0, el.width / s, el.height / s);
    }
    // detail: light while moving; once still, first medium and a moment later full detail when zoomed in,
    // so the last frame of a movement never stalls on the heavy outlines
    const time = performance.now();
    if (moving) lastBusy.current = time;
    const settling = time - lastBusy.current < 250;
    if (!busy.current && settling && zoom.current >= 2.2) { if (sharpen.current) clearTimeout(sharpen.current); sharpen.current = setTimeout(() => { sharpen.current = null; drawRef.current(); }, 260); }
    const all = busy.current ? tinyShapes : zoom.current < 2.2 || settling ? lowShapes : atlas.shapes;
    // only what is on screen: the near side, and when zoomed in only the part inside the frame
    const halfDiag = Math.hypot(w / 2 + Math.abs(shift.current[0]), h / 2 + Math.abs(shift.current[1]));
    const reach = halfDiag < r ? (Math.asin(halfDiag / r) * 180) / Math.PI + 2 : 90;
    const near = (cap?: Cap) => !cap || geoDistanceDeg(center, cap.c) - cap.r < reach;
    const shapes = all.filter((s) => near(caps.get(s.id)));
    // projected outlines are cached per view, so a redraw for new colours (a tap) skips the projection work
    const key = `${rot.current.join(',')}|${zoom.current}|${cx},${cy}|${w}x${h}|${all === tinyShapes ? 't' : all === lowShapes ? 'l' : 'f'}`;
    if (pathCache.current.key !== key) {
      const geo = geoPath(projection);
      pathCache.current = { key, paths: shapes.map((sh) => { const p2 = new Path2D(); geo.context(p2 as unknown as CanvasRenderingContext2D)(sh); return [sh.id, p2] as const; }) };
    }
    const cached = pathCache.current.paths;
    for (const [id, p2] of cached) {
      ctx.fillStyle = fillOf(id);
      ctx.fill(p2);
    }
    if (strongBorders) { ctx.strokeStyle = colors.dark ? 'rgba(225,235,245,0.75)' : 'rgba(30,45,55,0.8)'; ctx.lineWidth = 0.9; ctx.lineJoin = 'round'; }
    else { ctx.strokeStyle = climate ? 'rgba(30, 40, 50, 0.6)' : colors.border; ctx.lineWidth = 0.5; }
    for (const [, p2] of cached) ctx.stroke(p2);
    for (const a of areaList) {
      if (!near(a.cap)) continue;
      ctx.beginPath(); path(a.geometry);
      ctx.fillStyle = fills?.[a.id] ?? colors.land; ctx.fill(); ctx.stroke();
    }
    for (const { kind, f, thin, cap, rank } of physItems) {
      if (!near(cap)) continue;
      ctx.beginPath(); path(moving ? thin : f);
      if (kind === 'river') { ctx.strokeStyle = colors.river; ctx.lineWidth = Math.max(0.5, 2.2 - rank * 0.25); ctx.stroke(); }
      else if (kind === 'desert') { ctx.fillStyle = desertPattern(ctx, colors.desert); ctx.fill(); }
      else {
        ctx.fillStyle = kind === 'lake' ? colors.lake : colors.range; ctx.fill();
        ctx.strokeStyle = kind === 'lake' ? colors.river : colors.rangeStroke; ctx.lineWidth = 0.5; ctx.stroke();
      }
    }
    if (layer === 'timezones') {
      ctx.beginPath();
      for (let lon = -172.5; lon <= 180; lon += 15) path({ type: 'LineString', coordinates: Array.from({ length: 37 }, (_, i) => [lon, -85 + i * (170 / 36)]) });
      ctx.setLineDash([3, 3]); ctx.strokeStyle = colors.dark ? 'rgba(140, 190, 220, 0.4)' : 'rgba(22, 78, 112, 0.35)'; ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]);
    }
    const outlined = new Set<string>();
    if (selected) outlined.add(selected);
    if (marks) Object.entries(marks).forEach(([id, m]) => m !== 'dim' && outlined.add(id));
    if (hover) outlined.add(hover.id);
    for (const id of outlined) {
      const s = atlas.shapeById.get(id) ?? areaById.get(id)?.geometry;
      if (!s) continue;
      ctx.beginPath(); path(s);
      ctx.strokeStyle = id === selected ? colors.accent : colors.dark ? '#e9d8b4' : '#0b1b2b';
      ctx.lineWidth = id === selected ? 2.2 : 1.4;
      ctx.stroke();
    }
    if (highlight) {
      ctx.beginPath(); path(highlight);
      const river = highlightFeature?.startsWith('river:');
      if (!river) { ctx.fillStyle = 'rgba(240, 184, 77, 0.35)'; ctx.fill(); }
      ctx.strokeStyle = '#c47f12'; ctx.lineWidth = river ? 4 : 2.5; ctx.lineCap = 'round'; ctx.stroke(); ctx.lineCap = 'butt';
    }
    // small countries: dots
    for (const c of atlas.playable) {
      if (c.area && c.area > 2500) continue;
      const p = projection(c.centroid);
      if (!p) continue;
      if (geoDistanceDeg(center, c.centroid) > 88) continue;
      ctx.beginPath(); ctx.arc(p[0], p[1], 3, 0, Math.PI * 2);
      ctx.fillStyle = fillOf(c.id); ctx.fill();
      ctx.strokeStyle = c.id === selected ? colors.accent : colors.border; ctx.lineWidth = c.id === selected ? 2 : 0.8; ctx.stroke();
    }

    for (const a of areaList) {
      if (!a.tiny || geoDistanceDeg(center, a.cap.c) > 88) continue;
      const p = projection(a.cap.c)!;
      ctx.beginPath(); ctx.arc(p[0], p[1], 3, 0, Math.PI * 2);
      ctx.fillStyle = fills?.[a.id] ?? colors.land; ctx.fill();
      ctx.strokeStyle = colors.border; ctx.lineWidth = 0.8; ctx.stroke();
    }

    /** Where a place is on screen, or null when it is on the far side. */
    const spot = (at: [number, number], max = 88) => (geoDistanceDeg(center, at) > max ? null : projection(at));
    if (dayNight) {
      const [slng, slat] = subsolarPoint(now);
      const night = geoCircle().center([slng + 180, -slat]);
      ctx.fillStyle = 'rgba(3,12,26,0.12)'; ctx.beginPath(); path(night.radius(96)()); ctx.fill();
      ctx.fillStyle = 'rgba(3,12,26,0.35)'; ctx.beginPath(); path(night.radius(90)()); ctx.fill();
      const sun = spot([slng, slat]);
      if (sun) { ctx.beginPath(); ctx.arc(sun[0], sun[1], 7, 0, Math.PI * 2); ctx.fillStyle = '#f6c344'; ctx.fill(); ctx.strokeStyle = '#fff4c9'; ctx.lineWidth = 2; ctx.stroke(); }
    }
    for (const l of lines ?? []) {
      ctx.beginPath(); path({ type: 'LineString', coordinates: [l.from, l.to] });
      ctx.setLineDash(l.dashed ? [6, 5] : []); ctx.strokeStyle = l.color || colors.accent; ctx.lineWidth = 2.2; ctx.stroke(); ctx.setLineDash([]);
    }

    // names: one that would cover an earlier name is left out (or moves to another side of its dot)
    const boxes: [number, number, number, number][] = [];
    const write = (text: string, x: number, y: number, fs: number, o: { weight?: number; align?: 'center' | 'left' | 'right'; color?: string; font?: string; force?: boolean } = {}): boolean => {
      ctx.font = `${o.font ?? ''} ${o.weight ?? 600} ${fs}px ${o.font ? 'Fraunces, Georgia, serif' : 'Manrope, system-ui, sans-serif'}`.trim();
      const tw = ctx.measureText(text).width;
      const x0 = o.align === 'left' ? x : o.align === 'right' ? x - tw : x - tw / 2;
      const box: [number, number, number, number] = [x0 - 2, y - fs / 2 - 1, x0 + tw + 2, y + fs / 2 + 1];
      if (!o.force && boxes.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) return false;
      boxes.push(box);
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.strokeStyle = colors.halo; ctx.lineWidth = 3; ctx.strokeText(text, x0, y);
      ctx.fillStyle = o.color ?? colors.label; ctx.fillText(text, x0, y);
      return true;
    };
    for (const { at, label, km2, bold } of labelList) {
      const px = (Math.sqrt(km2) / 6371) * r; // rough on-screen size of the country
      if (px < 15) break; // sorted by size
      const p = spot(at, 80);
      if (p) write(label, p[0], p[1], Math.max(8.5, Math.min(14, 7.5 + px / 18)), { weight: bold ? 700 : 500 });
    }
    for (const f of seas) {
      const p = spot([f.lng, f.lat], 75);
      if (p) write(f.kind === 'ocean' ? fname(f).toUpperCase() : fname(f), p[0], p[1], f.kind === 'ocean' ? 12 : 9.5, { font: 'italic', color: colors.dark ? '#79aecb' : '#3d7392' });
    }
    for (const f of peaks) {
      const p = spot([f.lng, f.lat]);
      if (!p) continue;
      ctx.beginPath(); ctx.moveTo(p[0], p[1] - 6); ctx.lineTo(p[0] + 5, p[1] + 3); ctx.lineTo(p[0] - 5, p[1] + 3); ctx.closePath();
      ctx.fillStyle = '#8a5a33'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.8; ctx.stroke();
      if (r > NAMES_FROM_RADIUS && geoDistanceDeg(center, [f.lng, f.lat]) < NAMES_WITHIN) write(`${fname(f)} · ${f.elevation} m`, p[0], p[1] + 10, 9);
    }
    if (layer === 'timezones') {
      // the offsets stay in view, near the bottom of what you see
      const lat = Math.max(-75, Math.min(75, center[1] - reach * 0.7));
      for (let off = -12; off < 12; off++) {
        const p = spot([off * 15, lat], 80);
        if (p) write(off === 0 ? 'UTC' : `${off > 0 ? '+' : '−'}${Math.abs(off)}`, p[0], p[1], 10, { weight: 700 });
      }
    }
    const caps2 = capitalList.map((c) => ({ ...c, p: spot(c.at) })).filter((c) => c.p && c.p[0] > -80 && c.p[0] < w + 80 && c.p[1] > -20 && c.p[1] < h + 20);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#0b1b2b'; ctx.lineWidth = 1.2;
    for (const { p } of caps2) {
      const [x, y] = p!;
      ctx.beginPath(); ctx.moveTo(x, y - 3.7); ctx.lineTo(x + 3.7, y); ctx.lineTo(x, y + 3.7); ctx.lineTo(x - 3.7, y); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    // the capital of the chosen country always gets its name, the others where there is room
    const chosen = caps2.find((c) => c.id === selected);
    if (chosen) write(chosen.label, chosen.p![0] + 7, chosen.p![1], 11, { align: 'left', weight: 700, force: true });
    if (r > NAMES_FROM_RADIUS) for (const { p, label, at, id } of caps2) {
      if (id === selected || geoDistanceDeg(center, at) > NAMES_WITHIN) continue;
      const [x, y] = p!;
      if (!write(label, x + 7, y, 10, { align: 'left' }) && !write(label, x - 7, y, 10, { align: 'right' }) && !write(label, x, y + 10, 10)) write(label, x, y - 10, 10);
    }
    for (const m of markers ?? []) {
      const p = spot([m.lng, m.lat], 89);
      if (!p) continue;
      const color = m.color || (m.kind === 'visit' ? CITY_DOT : colors.accent);
      if (m.kind === 'target' || m.kind === 'pin') {
        // a ring around the point, so a chosen spot stands out from ordinary dots
        ctx.beginPath(); ctx.arc(p[0], p[1], 10, 0, Math.PI * 2);
        ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(p[0], p[1], m.kind === 'visit' ? 2.8 : 5, 0, Math.PI * 2);
      ctx.fillStyle = color; ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = m.kind === 'visit' ? 1 : 1.5; ctx.stroke();
      if (m.label) write(m.label, p[0] + 14, p[1], 11, { align: 'left', weight: 700, force: true });
    }
    // rim
    ctx.beginPath(); path({ type: 'Sphere' }); ctx.strokeStyle = colors.dark ? 'rgba(180,210,230,0.35)' : 'rgba(11,27,43,0.25)'; ctx.lineWidth = 1; ctx.stroke();
  }, [size, colors, projection, atlas, lowShapes, fillOf, fills, selected, marks, hover, dayNight, now, markers, lines, strongBorders, labelList, capitalList, tinyShapes, caps, areaList, areaById, physItems, highlight, highlightFeature, seas, peaks, climate, layer, fname]);

  const drawRef = useRef(draw);
  drawRef.current = draw;
  const schedule = useCallback(() => {
    if (raf.current != null) return;
    raf.current = requestAnimationFrame(() => { raf.current = null; drawRef.current(); });
  }, []);
  useEffect(() => { schedule(); }, [draw, schedule]);

  // slide the globe out from under a panel
  const [sx, sy] = [inset?.right && size.w > 900 ? -inset.right / 2 : 0, inset?.bottom ? -Math.min(inset.bottom, size.h * 0.7) / 2 : 0];
  useEffect(() => {
    const from = shift.current;
    if (from[0] === sx && from[1] === sy) return;
    if (reduced) { shift.current = [sx, sy]; schedule(); return; }
    const start = performance.now();
    let id = 0;
    const step = (time: number) => {
      const p = Math.min(1, Math.max(0, time - start) / 450), e = ease(p);
      shift.current = [from[0] + (sx - from[0]) * e, from[1] + (sy - from[1]) * e];
      lastBusy.current = time; // light outlines until it has settled
      schedule();
      if (p < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [sx, sy, reduced, schedule]);

  // auto-rotation: low-detail geometry at ~30 fps, paused while the globe is off-screen or the tab is hidden
  const dragging = useRef(false);
  const visible = useRef(true);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => { visible.current = e.isIntersecting; });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!autoRotate || reduced) return;
    let lastDraw = performance.now(), id = 0;
    const tick = (now: number) => {
      if (!dragging.current && !animating.current && visible.current && !document.hidden && now - lastDraw >= 33) {
        rot.current = [rot.current[0] + Math.min(100, now - lastDraw) * 0.006, rot.current[1], 0];
        lastDraw = now;
        busy.current = true;
        drawRef.current();
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(id); busy.current = false; drawRef.current(); };
  }, [autoRotate, reduced]);

  const animating = useRef(false);
  const animateTo = useCallback((target: [number, number, number], targetZoom: number, duration: number, extraSpin = 0) => new Promise<void>((resolve) => {
    if (coast.current != null) { cancelAnimationFrame(coast.current); coast.current = null; }
    if (reduced || duration === 0) { rot.current = target; zoom.current = targetZoom; drawRef.current(); resolve(); return; }
    const from = rot.current.slice() as [number, number, number];
    const z0 = zoom.current;
    // shortest longitudinal path (+ optional extra full turns)
    let dl = target[0] - from[0];
    dl = ((dl + 540) % 360) - 180 + extraSpin * 360;
    const start = performance.now();
    animating.current = true; busy.current = true;
    const step = (now: number) => {
      const tt = Math.min(1, (now - start) / duration), e = ease(tt);
      rot.current = [from[0] + dl * e, from[1] + (target[1] - from[1]) * e, 0];
      zoom.current = z0 + (targetZoom - z0) * e;
      drawRef.current();
      if (tt < 1) requestAnimationFrame(step);
      else { animating.current = false; busy.current = false; drawRef.current(); resolve(); }
    };
    requestAnimationFrame(step);
  }), [reduced]);

  const zoomFor = useCallback((id: string) => {
    const c = atlas.byId.get(id);
    const area = c?.area ?? areaById.get(id)?.km2 ?? 100000;
    return Math.max(1.1, Math.min(6, 2.6 - Math.log10(area) * 0.3 + 1.5));
  }, [atlas, areaById]);

  useImperativeHandle(ref, () => ({
    flyTo: (id, opts = {}) => {
      const s = atlas.shapeById.get(id);
      const at = s ? geoCentroid(focusGeometry(s)) : areaById.get(id)?.cap.c;
      if (!at) return Promise.resolve();
      const [lng, lat] = at;
      return animateTo([-lng, -lat, 0], opts.zoom ?? zoomFor(id), opts.duration ?? (fast ? 650 : 1400));
    },
    flyToAll: (ids) => {
      const features = ids.map((id) => atlas.shapeById.get(id)).filter((s): s is CountryShape => !!s).map(focusGeometry);
      if (!features.length) return Promise.resolve();
      const c = geoCentroid({ type: 'FeatureCollection', features }) as [number, number];
      const far = Math.max(...features.map((f) => geoDistanceDeg(c, geoCentroid(f) as [number, number])));
      const z = 0.95 / Math.sin((Math.min(80, far + 6) * Math.PI) / 180);
      return animateTo([-c[0], -c[1], 0], Math.max(1, Math.min(6, z)), fast ? 650 : 1200);
    },
    flyToPoint: (lng, lat, z = 2.5) => animateTo([-lng, -lat, 0], z, fast ? 600 : 1200),
    spinTo: async (id) => {
      const s = atlas.shapeById.get(id);
      if (!s) return;
      const [lng, lat] = geoCentroid(focusGeometry(s));
      await animateTo([rot.current[0], -15, 0], 1, 500);
      await animateTo([-lng, -lat, 0], 1, 2400, 2);
      await animateTo([-lng, -lat, 0], zoomFor(id), 1000);
    },
    reset: () => { void animateTo([rot.current[0], -25, 0], 1, 700); },
    zoomBy: (f) => { zoom.current = Math.max(0.8, Math.min(12, zoom.current * f)); drawRef.current(); },
  }), [atlas, areaById, animateTo, zoomFor, fast]);

  // hit testing
  const countryAt = useCallback((x: number, y: number): { id: string; ll: [number, number] } | null => {
    const ll = projection.invert?.([x, y]) as [number, number] | undefined;
    if (!ll || !Number.isFinite(ll[0])) return null;
    const center: [number, number] = [-rot.current[0], -rot.current[1]];
    if (geoDistanceDeg(center, ll) > 90) return null;
    // small countries first (dots)
    for (const c of atlas.playable) {
      if (c.area && c.area > 2500) continue;
      const p = projection(c.centroid);
      if (p && Math.hypot(p[0] - x, p[1] - y) < 7 && geoDistanceDeg(center, c.centroid) < 88) return { id: c.id, ll };
    }
    for (const a of areaList) {
      const p = a.tiny && geoDistanceDeg(center, a.cap.c) < 88 ? projection(a.cap.c) : null;
      if (p && Math.hypot(p[0] - x, p[1] - y) < 7) return { id: a.id, ll };
      if (geoDistanceDeg(ll, a.cap.c) <= a.cap.r + 1 && geoContains(a.geometry, ll)) return { id: a.id, ll };
    }
    for (const { s, b } of bounds) {
      const [[w0, s0], [e0, n0]] = b;
      const inLon = w0 <= e0 ? ll[0] >= w0 && ll[0] <= e0 : ll[0] >= w0 || ll[0] <= e0;
      if (!inLon || ll[1] < s0 || ll[1] > n0) continue;
      if (geoContains(s, ll)) return { id: s.id, ll };
    }
    return null;
  }, [projection, bounds, atlas, areaList]);

  // pointer interaction
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const downAt = useRef<{ x: number; y: number; t: number } | null>(null);
  const pinch = useRef<number | null>(null);
  // flick: the globe keeps turning after a quick drag and slows down
  const velocity = useRef<{ vx: number; vy: number; t: number }>({ vx: 0, vy: 0, t: 0 });
  const coast = useRef<number | null>(null);
  const stopCoast = () => { if (coast.current != null) cancelAnimationFrame(coast.current); coast.current = null; };
  useEffect(() => stopCoast, []);
  const onPointerDown = (e: React.PointerEvent) => {
    if (!interactive) return;
    stopCoast();
    velocity.current = { vx: 0, vy: 0, t: performance.now() };
    (e.target as Element).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    downAt.current = { x: e.clientX, y: e.clientY, t: performance.now() };
    dragging.current = true;
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const prev = pointers.current.get(e.pointerId);
    if (prev && interactive) {
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.current.size === 2) {
        const [a, b] = [...pointers.current.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch.current) zoom.current = Math.max(0.8, Math.min(12, zoom.current * (d / pinch.current)));
        pinch.current = d;
      } else {
        // degrees per pixel so the surface follows your finger
        const r = Math.max(40, (Math.min(size.w, size.h) / 2 - 14) * zoom.current);
        const k = 57.3 / r;
        const dx = (e.clientX - prev.x) * k, dy = -(e.clientY - prev.y) * k;
        rot.current = [rot.current[0] + dx, Math.max(-89, Math.min(89, rot.current[1] + dy)), 0];
        const now = performance.now(), dt = Math.max(1, now - velocity.current.t);
        // smoothed speed in degrees per ms
        velocity.current = { vx: velocity.current.vx * 0.5 + (dx / dt) * 0.5, vy: velocity.current.vy * 0.5 + (dy / dt) * 0.5, t: now };
      }
      busy.current = true;
      schedule();
      return;
    }
    if (e.pointerType === 'mouse') {
      const hit = countryAt(e.clientX - rect.left, e.clientY - rect.top);
      setHover(hit ? { id: hit.id, x: e.clientX - rect.left, y: e.clientY - rect.top } : null);
    }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (pointers.current.size === 0) {
      dragging.current = false;
      const v = velocity.current;
      const recent = performance.now() - v.t < 80;
      if (recent && !reduced && Math.hypot(v.vx, v.vy) > 0.05) {
        let { vx, vy } = v, last = performance.now();
        const step = (now: number) => {
          const dt = Math.min(48, now - last); last = now;
          rot.current = [rot.current[0] + vx * dt, Math.max(-89, Math.min(89, rot.current[1] + vy * dt)), 0];
          const f = Math.pow(0.93, dt / 16);
          vx *= f; vy *= f;
          drawRef.current();
          if (Math.hypot(vx, vy) > 0.004) coast.current = requestAnimationFrame(step);
          else { coast.current = null; busy.current = false; drawRef.current(); }
        };
        coast.current = requestAnimationFrame(step);
      } else { busy.current = false; schedule(); }
    }
    const d = downAt.current;
    if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6 && (onCountryClick || onMapClick)) {
      const rect = canvasRef.current!.getBoundingClientRect();
      const x = e.clientX - rect.left, y = e.clientY - rect.top;
      const hit = onCountryClick ? countryAt(x, y) : null;
      if (hit) onCountryClick!(hit.id, hit.ll);
      else if (onMapClick) {
        const ll = projection.invert?.([x, y]) as [number, number] | undefined;
        const center: [number, number] = [-rot.current[0], -rot.current[1]];
        if (ll && Number.isFinite(ll[0]) && geoDistanceDeg(center, ll) <= 90) onMapClick(ll);
      }
    }
    downAt.current = null;
  };
  const onWheel = (e: React.WheelEvent) => {
    if (!interactive) return;
    zoom.current = Math.max(0.8, Math.min(12, zoom.current * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
    schedule();
  };
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const prevent = (e: WheelEvent) => interactive && e.preventDefault();
    el.addEventListener('wheel', prevent, { passive: false });
    return () => el.removeEventListener('wheel', prevent);
  }, [interactive]);
  const onKey = (e: React.KeyboardEvent) => {
    const step = 8 / zoom.current;
    const k: Record<string, () => void> = {
      ArrowLeft: () => { rot.current = [rot.current[0] + step, rot.current[1], 0]; },
      ArrowRight: () => { rot.current = [rot.current[0] - step, rot.current[1], 0]; },
      ArrowUp: () => { rot.current = [rot.current[0], Math.max(-89, rot.current[1] - step), 0]; },
      ArrowDown: () => { rot.current = [rot.current[0], Math.min(89, rot.current[1] + step), 0]; },
      '+': () => { zoom.current = Math.min(12, zoom.current * 1.2); }, '=': () => { zoom.current = Math.min(12, zoom.current * 1.2); },
      '-': () => { zoom.current = Math.max(0.8, zoom.current / 1.2); },
    };
    if (k[e.key]) { e.preventDefault(); k[e.key](); schedule(); }
  };

  const hoverFlag = hover ? atlas.byId.get(hover.id)?.cca2 ?? areaById.get(hover.id)?.flag : null;
  return (
    <div ref={wrapRef} className={`relative h-full w-full ${className}`}>
      <canvas
        ref={canvasRef}
        style={{ width: size.w, height: size.h }}
        className={`block touch-none outline-none ${onMapClick && !onCountryClick ? 'cursor-crosshair' : interactive ? 'cursor-grab active:cursor-grabbing' : ''}`}
        role="application"
        aria-label={ariaLabel ?? t('map.globeAria')}
        tabIndex={interactive ? 0 : -1}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => setHover(null)}
        onWheel={onWheel}
        onKeyDown={onKey}
      />
      {hover && (
        <div className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-lg bg-navy/95 px-2.5 py-1.5 text-xs font-semibold text-white shadow-lift" style={{ left: hover.x, top: hover.y - 40 }}>
          <span className="flex items-center gap-1.5">
            {hoverFlag && <img src={`/flags/${hoverFlag.toLowerCase()}.svg`} alt="" className="h-3 w-4 rounded-[2px] object-cover" />}
            {areaById.get(hover.id)?.label ?? name(atlas.byId.get(hover.id))}
          </span>
        </div>
      )}
    </div>
  );
});

/** From this globe radius (px) on, capitals and peaks get their name; below it the dots are too close together. */
const NAMES_FROM_RADIUS = 300;
/** Names of dots stop this many degrees from the middle: at the edge they would hang outside the globe. */
const NAMES_WITHIN = 72;

let desertCache: { color: string; pattern: CanvasPattern } | null = null;
/** The same dotted pattern as deserts have on the flat map. */
function desertPattern(ctx: CanvasRenderingContext2D, color: string): CanvasPattern | string {
  if (desertCache?.color === color) return desertCache.pattern;
  const el = document.createElement('canvas');
  el.width = el.height = 6;
  const c = el.getContext('2d')!;
  c.fillStyle = color; c.beginPath(); c.arc(1.5, 1.5, 0.7, 0, Math.PI * 2); c.fill();
  const pattern = ctx.createPattern(el, 'repeat');
  if (!pattern) return 'transparent';
  desertCache = { color, pattern };
  return pattern;
}

function geoDistanceDeg(a: [number, number], b: [number, number]) {
  const r = Math.PI / 180;
  const d = Math.acos(Math.min(1, Math.sin(a[1] * r) * Math.sin(b[1] * r) + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.cos((a[0] - b[0]) * r)));
  return d / r;
}

export default Globe;
