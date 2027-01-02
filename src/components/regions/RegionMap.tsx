import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { zoom as d3zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from 'd3-zoom';
import { select } from 'd3-selection';
import 'd3-transition';
import { Maximize, Minus, Plus } from 'lucide-react';
import { useT } from '@/i18n';
import { useReducedMotion } from '@/state/settings';
import type { Region, RegionMapData } from '@/lib/regions';

export type RegionMark = 'correct' | 'wrong' | 'target' | 'done' | 'missed';
const MARK: Record<RegionMark, string> = { correct: 'var(--good-fill)', wrong: 'var(--bad-fill)', target: 'var(--target-fill)', done: 'var(--route-fill)', missed: 'var(--hint-fill)' };
export interface RegionMapHandle { show: (r: Region) => void; reset: () => void }

/** The smallest a region may be on the screen (px) before it gets a ring you can tap. */
const TAP = 20;

/**
 * Detailed map of one country with its regions, lakes and rivers, and the land around it. Drag to move, pinch or
 * scroll to zoom. The shapes are flat already; zooming only changes the transform, so it stays smooth on a phone.
 */
export const RegionMap = forwardRef<RegionMapHandle, {
  data: RegionMapData; marks?: Record<string, RegionMark>; onPick?: (r: Region) => void; names?: 'all' | Set<string>; capitals?: 'all' | Set<string>;
  selected?: string | null; className?: string; ariaLabel: string;
}>(function RegionMap({ data, marks = {}, onPick, names, capitals, selected, className = '', ariaLabel }, ref) {
  const { t, lang } = useT();
  const reduced = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const gRef = useRef<SVGGElement>(null);
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const tf = useRef<ZoomTransform>(zoomIdentity);
  const [k, setK] = useState(1);
  const [{ w, h }, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = (cw: number, ch: number) => setSize((s) => (s.w === Math.round(cw) && s.h === Math.round(ch) ? s : { w: Math.round(cw), h: Math.round(ch) }));
    const ro = new ResizeObserver(([e]) => measure(e.contentRect.width, e.contentRect.height));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  /** Drawing units to screen pixels, before zooming. */
  const base = useMemo(() => {
    const s = w && h ? Math.min(w / data.w, h / data.h) : 0;
    return { s, x: (w - data.w * s) / 2, y: (h - data.h * s) / 2 };
  }, [w, h, data]);
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !w || !h) return;
    const z = d3zoom<SVGSVGElement, unknown>()
      .extent([[0, 0], [w, h]]).scaleExtent([1, 24]).translateExtent([[0, 0], [w, h]]).clickDistance(6)
      .on('zoom', (ev) => {
        const e = ev.transform as ZoomTransform;
        if (!Number.isFinite(e.k) || !Number.isFinite(e.x) || !Number.isFinite(e.y)) return;
        tf.current = e;
        gRef.current?.setAttribute('transform', e.toString());
        setK((p) => (Math.abs(p - e.k) / p > 0.08 ? e.k : p));
      })
      .on('end', (ev) => setK(ev.transform.k));
    zoomRef.current = z;
    const sel = select(svg);
    sel.call(z).call(z.transform, zoomIdentity);
    return () => { sel.on('.zoom', null); };
  }, [w, h, data]);
  const go = (next: ZoomTransform) => {
    const z = zoomRef.current, svg = svgRef.current;
    if (!z || !svg) return;
    if (reduced) select(svg).call(z.transform, next); else select(svg).transition().duration(450).call(z.transform, next);
  };
  const zoomBy = (f: number) => {
    const z = zoomRef.current, svg = svgRef.current;
    if (z && svg) select(svg).transition().duration(reduced ? 0 : 250).call(z.scaleBy, f);
  };
  useImperativeHandle(ref, () => ({
    reset: () => go(zoomIdentity),
    /** Brings a region into view, closer by when it is too small to see well. */
    show: (r) => {
      const [x0, y0, x1, y1] = r.b.map((v, i) => v * base.s + (i % 2 ? base.y : base.x));
      const size = Math.max(x1 - x0, y1 - y0, 1);
      const cur = tf.current;
      const [a, b] = cur.apply([x0, y0]), [c, d] = cur.apply([x1, y1]);
      if (size * cur.k >= 44 && a >= 0 && b >= 0 && c <= w && d <= h) return;
      const kk = Math.max(1, Math.min(10, size >= 44 ? 1 : 70 / size));
      go(zoomIdentity.translate(w / 2, h / 2).scale(kk).translate(-(x0 + x1) / 2, -(y0 + y1) / 2));
    },
  }));

  /** One screen pixel in drawing units at the current zoom. */
  const px = base.s ? 1 / (base.s * k) : 1;
  const has = (s: 'all' | Set<string> | undefined, id: string) => s === 'all' || !!s?.has(id);
  const label = (r: Region) => {
    const text = r[lang];
    // with every name switched on, a name shows as soon as it fits inside its region
    const fits = (r.m[2] - r.m[0]) / px > text.length * 5.4 && (r.m[3] - r.m[1]) / px > 13;
    return names !== 'all' || fits || selected === r.id ? text : null;
  };
  const small = data.regions.filter((r) => Math.max(r.m[2] - r.m[0], r.m[3] - r.m[1]) / px < TAP);
  return (
    <div ref={box} className={`worldmap relative overflow-hidden ${className}`} data-testid="region-map">
      <svg ref={svgRef} width={w || '100%'} height={h || '100%'} role="group" aria-label={ariaLabel} className="block touch-none select-none">
        <rect width="100%" height="100%" fill="var(--ocean-fill)" />
        <g ref={gRef}>
          {base.s > 0 && (
            <g transform={`translate(${base.x} ${base.y}) scale(${base.s})`}>
              <path d={data.land} fill="var(--land-territory)" stroke="var(--land-territory)" strokeWidth={5} />
              {data.insets.map(([x, y, iw, ih]) => <rect key={x} x={x} y={y} width={iw} height={ih} fill="var(--ocean-fill-2)" stroke="var(--border)" strokeWidth={1} vectorEffect="non-scaling-stroke" />)}
              {data.regions.map((r) => (
                <path key={r.id} d={r.d} fill={marks[r.id] ? MARK[marks[r.id]] : 'var(--land)'} stroke="var(--label)" strokeOpacity={selected === r.id ? 1 : 0.6} strokeWidth={selected === r.id ? 2.4 : 0.9} strokeLinejoin="round" vectorEffect="non-scaling-stroke"
                  data-region={r.id} className={onPick ? 'cursor-pointer' : undefined} style={{ transition: 'fill .2s' }} onClick={onPick ? () => onPick(r) : undefined} />
              ))}
              <g style={{ pointerEvents: 'none' }}>
                <path d={data.lakes} fill="var(--lake)" />
                <path d={data.rivers} fill="none" stroke="var(--river)" strokeWidth={0.9} strokeOpacity={0.55} vectorEffect="non-scaling-stroke" />
              </g>
              {small.map((r) => (
                <circle key={r.id} cx={r.p[0]} cy={r.p[1]} r={9 * px} fill={marks[r.id] ? MARK[marks[r.id]] : 'var(--land)'} fillOpacity={marks[r.id] ? 0.85 : 0.35} stroke="var(--border)" strokeWidth={1} vectorEffect="non-scaling-stroke"
                  className={onPick ? 'cursor-pointer' : undefined} onClick={onPick ? () => onPick(r) : undefined} />
              ))}
              <g style={{ pointerEvents: 'none' }}>
                {data.regions.map((r) => (r.at && has(capitals, r.id) ? <circle key={r.id} cx={r.at[0]} cy={r.at[1]} r={2.8 * px} fill="var(--label)" stroke="var(--label-halo)" strokeWidth={1} vectorEffect="non-scaling-stroke" /> : null))}
                {data.regions.map((r) => {
                  const text = has(names, r.id) ? label(r) : null;
                  const cap = has(capitals, r.id) && r.cap && (names !== 'all' || selected === r.id) ? r.cap[lang] : null;
                  if (!text) return null;
                  return (
                    <text key={r.id} x={r.p[0]} y={r.p[1] + (r.at && has(capitals, r.id) ? -9 * px : 0)} className="country-label" style={{ fontSize: 11.5 * px, strokeWidth: 3 * px }}>
                      {text}{cap && cap !== text && <tspan x={r.p[0]} dy={12 * px} style={{ fontWeight: 500 }}>{cap}</tspan>}
                    </text>
                  );
                })}
              </g>
            </g>
          )}
        </g>
      </svg>
      <div className="absolute bottom-2 right-2 flex flex-col gap-1">
        <button type="button" className="btn-secondary h-9 w-9 p-0" onClick={() => zoomBy(1.8)} aria-label={t('puzzle.zoomIn')}><Plus className="h-4 w-4" /></button>
        <button type="button" className="btn-secondary h-9 w-9 p-0" onClick={() => zoomBy(1 / 1.8)} aria-label={t('puzzle.zoomOut')}><Minus className="h-4 w-4" /></button>
        <button type="button" className="btn-secondary h-9 w-9 p-0" onClick={() => go(zoomIdentity)} aria-label={t('regions.whole')}><Maximize className="h-4 w-4" /></button>
      </div>
    </div>
  );
});
