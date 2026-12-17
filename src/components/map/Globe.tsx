import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { geoOrthographic, geoPath, geoGraticule10, geoContains, geoBounds, geoCircle, geoCentroid } from 'd3-geo';
import { feature } from 'topojson-client';
import { presimplify, simplify, quantile } from 'topojson-simplify';
import type { Topology, GeometryCollection } from 'topojson-specification';
import { useAtlas } from '@/data/atlas';
import type { CountryShape } from '@/data/types';
import { useProgress } from '@/state/progress';
import { useReducedMotion } from '@/state/settings';
import { countryMastery } from '@/lib/srs';
import { subsolarPoint } from '@/lib/geo';
import { focusGeometry, politicalColoring } from '@/lib/mapUtil';
import { useT } from '@/i18n';
import type { CountryMark, MapMarker } from './WorldMap';

export interface GlobeHandle {
  flyTo: (id: string, opts?: { duration?: number; zoom?: number }) => Promise<void>;
  flyToPoint: (lng: number, lat: number, zoom?: number) => Promise<void>;
  spinTo: (id: string) => Promise<void>;
  reset: () => void;
  zoomBy: (f: number) => void;
}

export interface GlobeProps {
  layer?: 'political' | 'knowledge' | 'plain';
  fills?: Record<string, string>;
  marks?: Record<string, CountryMark>;
  selected?: string | null;
  markers?: MapMarker[];
  onCountryClick?: (id: string, lngLat: [number, number]) => void;
  autoRotate?: boolean;
  dayNight?: boolean;
  interactive?: boolean;
  className?: string;
  ariaLabel?: string;
  /** Quicker fly-to animations (for maps you navigate a lot, like Mijn reizen). */
  fast?: boolean;
}

function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888';
}
const MARK_VAR: Record<CountryMark, string> = {
  correct: '--good-fill', wrong: '--bad-fill', target: '--target-fill', hint: '--hint-fill', dim: '--dim-fill', chosen: '--chosen-fill', route: '--route-fill', start: '--start-fill', end: '--end-fill',
};

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export const Globe = forwardRef<GlobeHandle, GlobeProps>(function Globe(props, ref) {
  const { layer = 'political', fills, marks, selected, markers, onCountryClick, autoRotate = false, dayNight = false, interactive = true, className = '', ariaLabel, fast = false } = props;
  const atlas = useAtlas();
  const { name, t } = useT();
  const reduced = useReducedMotion();
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const rot = useRef<[number, number, number]>([-10, -25, 0]);
  const zoom = useRef(1);
  const busy = useRef(false); // animating or dragging → use low-res geometry
  const raf = useRef<number | null>(null);
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const items = useProgress((s) => (layer === 'knowledge' ? s.items : null));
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

  const lowShapes = useMemo(() => {
    if (atlas.shapesLo !== atlas.shapes) return atlas.shapesLo;
    const topo = JSON.parse(JSON.stringify(atlas.topo)) as Topology<{ countries: GeometryCollection }>;
    const pre = presimplify(topo as never);
    const simp = simplify(pre, quantile(pre, 0.55)) as unknown as Topology<{ countries: GeometryCollection }>;
    return (feature(simp, simp.objects.countries) as unknown as { features: CountryShape[] }).features.map((f) => ({ ...f, id: String(f.id) }));
  }, [atlas]);
  const bounds = useMemo(() => atlas.shapes.map((s) => ({ s, b: geoBounds(s) })), [atlas]);
  const coloring = useMemo(() => politicalColoring(atlas.countries), [atlas]);

  const colors = useMemo(() => {
    void themeTick;
    if (typeof document === 'undefined') return null;
    const pol = Array.from({ length: 6 }, (_, i) => cssVar(`--pol-${i}`));
    const m = Array.from({ length: 5 }, (_, i) => cssVar(`--m${i}`));
    const marksC = Object.fromEntries(Object.entries(MARK_VAR).map(([k, v]) => [k, cssVar(v)])) as Record<CountryMark, string>;
    const dark = document.documentElement.dataset.theme === 'dark';
    return { pol, m, marks: marksC, land: cssVar('--land'), territory: cssVar('--land-territory'), border: cssVar('--border'), ocean: cssVar('--ocean-fill'), ocean2: cssVar('--ocean-fill-2'), grat: cssVar('--graticule'), accent: `rgb(${cssVar('--accent').split(' ').join(',')})`, dark };
  }, [themeTick]);

  const fillOf = useMemo(() => {
    const mastery = new Map<string, number>();
    if (items) for (const c of atlas.playable) mastery.set(c.id, countryMastery(items, c.id).level);
    return (id: string): string => {
      if (!colors) return '#ccc';
      const mk = marks?.[id];
      if (mk) return colors.marks[mk];
      if (fills?.[id]) return fills[id];
      const c = atlas.byId.get(id);
      if (!c || !c.sovereign) return colors.territory;
      if (layer === 'plain') return colors.land;
      if (layer === 'knowledge') return colors.m[mastery.get(id) ?? 0];
      return colors.pol[coloring.get(id) ?? 0];
    };
  }, [colors, marks, fills, atlas, layer, items, coloring]);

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
    projection.translate([w / 2, h / 2]).scale(r).rotate(rot.current);
    const path = geoPath(projection, ctx);

    // atmosphere glow
    const glow = ctx.createRadialGradient(w / 2, h / 2, r * 0.92, w / 2, h / 2, r * 1.12);
    glow.addColorStop(0, colors.dark ? 'rgba(90,170,220,0.35)' : 'rgba(40,120,170,0.22)');
    glow.addColorStop(1, 'rgba(40,120,170,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(w / 2, h / 2, r * 1.12, 0, Math.PI * 2); ctx.fill();

    // ocean sphere with light
    const og = ctx.createRadialGradient(w / 2 - r * 0.35, h / 2 - r * 0.4, r * 0.1, w / 2, h / 2, r);
    og.addColorStop(0, colors.ocean);
    og.addColorStop(1, colors.ocean2);
    ctx.beginPath(); path({ type: 'Sphere' }); ctx.fillStyle = og; ctx.fill();

    ctx.beginPath(); path(geoGraticule10()); ctx.strokeStyle = colors.grat; ctx.lineWidth = 0.6; ctx.stroke();

    const shapes = busy.current ? lowShapes : atlas.shapes;
    for (const s of shapes) {
      ctx.beginPath(); path(s);
      ctx.fillStyle = fillOf(s.id);
      ctx.fill();
    }
    ctx.beginPath();
    for (const s of shapes) path(s);
    ctx.strokeStyle = colors.border; ctx.lineWidth = 0.5; ctx.stroke();

    const outlined = new Set<string>();
    if (selected) outlined.add(selected);
    if (marks) Object.entries(marks).forEach(([id, m]) => m !== 'dim' && outlined.add(id));
    if (hover) outlined.add(hover.id);
    for (const id of outlined) {
      const s = atlas.shapeById.get(id);
      if (!s) continue;
      ctx.beginPath(); path(s);
      ctx.strokeStyle = id === selected ? colors.accent : colors.dark ? '#e9d8b4' : '#0b1b2b';
      ctx.lineWidth = id === selected ? 2.2 : 1.4;
      ctx.stroke();
    }
    // small countries: dots
    for (const c of atlas.playable) {
      if (c.area && c.area > 2500) continue;
      const p = projection(c.centroid);
      if (!p) continue;
      const center = projection.invert?.([w / 2, h / 2]);
      if (center && geoDistanceDeg(center as [number, number], c.centroid) > 88) continue;
      ctx.beginPath(); ctx.arc(p[0], p[1], 3, 0, Math.PI * 2);
      ctx.fillStyle = fillOf(c.id); ctx.fill();
      ctx.strokeStyle = c.id === selected ? colors.accent : colors.border; ctx.lineWidth = c.id === selected ? 2 : 0.8; ctx.stroke();
    }

    if (dayNight) {
      const [slng, slat] = subsolarPoint(new Date());
      ctx.beginPath(); path(geoCircle().center([slng + 180, -slat]).radius(90)());
      ctx.fillStyle = 'rgba(3,12,26,0.35)'; ctx.fill();
    }
    if (markers) {
      const center = projection.invert?.([w / 2, h / 2]) as [number, number] | undefined;
      for (const m of markers) {
        if (center && geoDistanceDeg(center, [m.lng, m.lat]) > 89) continue;
        const p = projection([m.lng, m.lat]);
        if (!p) continue;
        ctx.beginPath(); ctx.arc(p[0], p[1], 5, 0, Math.PI * 2);
        ctx.fillStyle = m.color || colors.accent; ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
      }
    }
    // rim
    ctx.beginPath(); path({ type: 'Sphere' }); ctx.strokeStyle = colors.dark ? 'rgba(180,210,230,0.35)' : 'rgba(11,27,43,0.25)'; ctx.lineWidth = 1; ctx.stroke();
  }, [size, colors, projection, atlas, lowShapes, fillOf, selected, marks, hover, dayNight, markers]);

  const drawRef = useRef(draw);
  drawRef.current = draw;
  const schedule = useCallback(() => {
    if (raf.current != null) return;
    raf.current = requestAnimationFrame(() => { raf.current = null; drawRef.current(); });
  }, []);
  useEffect(() => { schedule(); }, [draw, schedule]);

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
    const area = c?.area ?? 100000;
    return Math.max(1.1, Math.min(6, 2.6 - Math.log10(area) * 0.3 + 1.5));
  }, [atlas]);

  useImperativeHandle(ref, () => ({
    flyTo: (id, opts = {}) => {
      const s = atlas.shapeById.get(id);
      if (!s) return Promise.resolve();
      const [lng, lat] = geoCentroid(focusGeometry(s));
      return animateTo([-lng, -lat, 0], opts.zoom ?? zoomFor(id), opts.duration ?? (fast ? 650 : 1400));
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
  }), [atlas, animateTo, zoomFor, fast]);

  // hit testing
  const countryAt = useCallback((x: number, y: number): { id: string; ll: [number, number] } | null => {
    const ll = projection.invert?.([x, y]) as [number, number] | undefined;
    if (!ll || !Number.isFinite(ll[0])) return null;
    const center = projection.invert?.([size.w / 2, size.h / 2]) as [number, number];
    if (geoDistanceDeg(center, ll) > 90) return null;
    // small countries first (dots)
    for (const c of atlas.playable) {
      if (c.area && c.area > 2500) continue;
      const p = projection(c.centroid);
      if (p && Math.hypot(p[0] - x, p[1] - y) < 7 && geoDistanceDeg(center, c.centroid) < 88) return { id: c.id, ll };
    }
    for (const { s, b } of bounds) {
      const [[w0, s0], [e0, n0]] = b;
      const inLon = w0 <= e0 ? ll[0] >= w0 && ll[0] <= e0 : ll[0] >= w0 || ll[0] <= e0;
      if (!inLon || ll[1] < s0 || ll[1] > n0) continue;
      if (geoContains(s, ll)) return { id: s.id, ll };
    }
    return null;
  }, [projection, bounds, atlas, size]);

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
    if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6 && onCountryClick) {
      const rect = canvasRef.current!.getBoundingClientRect();
      const hit = countryAt(e.clientX - rect.left, e.clientY - rect.top);
      if (hit) onCountryClick(hit.id, hit.ll);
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

  return (
    <div ref={wrapRef} className={`relative h-full w-full ${className}`}>
      <canvas
        ref={canvasRef}
        style={{ width: size.w, height: size.h }}
        className={`block touch-none outline-none ${interactive ? 'cursor-grab active:cursor-grabbing' : ''}`}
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
          {name(atlas.byId.get(hover.id))}
        </div>
      )}
    </div>
  );
});

function geoDistanceDeg(a: [number, number], b: [number, number]) {
  const r = Math.PI / 180;
  const d = Math.acos(Math.min(1, Math.sin(a[1] * r) * Math.sin(b[1] * r) + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.cos((a[0] - b[0]) * r)));
  return d / r;
}

export default Globe;
