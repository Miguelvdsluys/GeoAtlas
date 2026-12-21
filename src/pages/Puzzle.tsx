import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { geoPath } from 'd3-geo';
import { merge } from 'topojson-client';
import type { GeometryObject } from 'topojson-specification';
import { ChevronLeft, Lightbulb, Minus, Plus, RotateCcw, Star, Timer, Trophy, Puzzle as PuzzleIcon, X } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { useGameScreen } from '@/hooks/useGameScreen';
import { Confetti, PageHeader, Seg } from '@/components/ui';
import { focusGeometry, politicalColoring } from '@/lib/mapUtil';
import { randomRng } from '@/lib/random';
import { sfx } from '@/lib/sound';
import { shareText } from '@/lib/share';
import { useBackHandler } from '@/hooks/useBackHandler';
import {
  PUZZLE_ASPECT, PUZZLE_REGIONS, isSnap, pieceAnchor, pieceOrder, puzzlePieces, puzzleProjection, puzzleRecordKey, puzzleStars, puzzleXp, snapTolerance,
  type PuzzleRegion,
} from '@/lib/puzzle';

const W = 1000;
const TRAY = 4;
const ZOOMS = [1, 1.7, 2.8, 4.5];
const fmt = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export default function PuzzlePage() {
  const { t } = useT();
  const [region, setRegion] = useState<PuzzleRegion | null>(null);
  const [names, setNames] = useState(true);
  const [run, setRun] = useState(0);
  useBackHandler(!!region && (() => setRegion(null)));
  if (region) return <PuzzleGame key={`${region}-${names}-${run}`} region={region} names={names} onExit={() => setRegion(null)} onRestart={() => setRun((n) => n + 1)} />;
  return (
    <div>
      <PageHeader eyebrow={t('nav.quizzes')} title={t('puzzle.title')} subtitle={t('puzzle.subtitle')} icon={<PuzzleIcon className="h-6 w-6" />} />
      <div className="mb-5"><Seg value={names ? 'names' : 'shapes'} onChange={(v) => setNames(v === 'names')} options={[{ value: 'names', label: t('puzzle.withNames') }, { value: 'shapes', label: t('puzzle.shapesOnly') }]} /></div>
      <RegionGrid names={names} onPick={setRegion} />
      <p className="mt-5 text-sm text-muted">{t('puzzle.how')}</p>
    </div>
  );
}

function RegionGrid({ names, onPick }: { names: boolean; onPick: (r: PuzzleRegion) => void }) {
  const atlas = useAtlas();
  const { t } = useT();
  const records = useProgress((s) => s.records);
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {PUZZLE_REGIONS.map((r) => {
        const best = records[puzzleRecordKey(r, names)]?.value;
        const stars = records[`${puzzleRecordKey(r, names)}:stars`]?.value ?? 0;
        return (
          <button key={r} type="button" onClick={() => onPick(r)} data-testid={`puzzle-${r}`} className="card flex flex-col p-4 text-left transition hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-lift">
            <RegionThumb region={r} />
            <div className="mt-3 font-display text-lg font-semibold">{t(`region.${r}` as never)}</div>
            <div className="text-xs text-muted">{t('puzzle.pieces', { n: puzzlePieces(atlas, r).length })}</div>
            <div className="mt-2 flex items-center justify-between text-xs">
              <span className="flex gap-0.5 text-warn">{[0, 1, 2].map((i) => <Star key={i} className={`h-3.5 w-3.5 ${i < stars ? 'fill-current' : 'opacity-30'}`} />)}</span>
              {best ? <span className="flex items-center gap-1 font-semibold text-muted"><Timer className="h-3.5 w-3.5" />{fmt(best)}</span> : null}
            </div>
          </button>
        );
      })}
    </div>
  );
}

/** Small outline of the region for the picker. */
function RegionThumb({ region }: { region: PuzzleRegion }) {
  const atlas = useAtlas();
  const d = useMemo(() => {
    const h = Math.round(240 / PUZZLE_ASPECT[region]);
    const proj = puzzleProjection(region, 240, h, 4);
    const path = geoPath(proj);
    return { h, d: atlas.shapesLo.filter((s) => atlas.byId.get(s.id)?.continent === region).map((s) => path(s) || '').join('') };
  }, [atlas, region]);
  return (
    <svg viewBox={`0 0 240 ${d.h}`} className="h-24 w-full" aria-hidden>
      <path d={d.d} className="fill-accent/30 stroke-accent/60" strokeWidth={0.6} />
    </svg>
  );
}

interface Piece { id: string; d: string; x0: number; y0: number; x1: number; y1: number; cx: number; cy: number }
interface Drag { id: string; x: number; y: number; over: boolean }

function PuzzleGame({ region, names, onExit, onRestart }: { region: PuzzleRegion; names: boolean; onExit: () => void; onRestart: () => void }) {
  const atlas = useAtlas();
  const tx = useT();
  const { t, name } = tx;
  const H = Math.round(W / PUZZLE_ASPECT[region]);
  const board = useMemo(() => {
    const proj = puzzleProjection(region, W, H);
    const path = geoPath(proj);
    const list = puzzlePieces(atlas, region);
    const ids = new Set(list.map((c) => c.id));
    const pieces = new Map<string, Piece>();
    for (const c of list) {
      const geo = focusGeometry(atlas.shapeById.get(c.id)!);
      const [[x0, y0], [x1, y1]] = path.bounds(geo);
      const [cx, cy] = pieceAnchor([[x0, y0], [x1, y1]], W, H);
      pieces.set(c.id, { id: c.id, d: path(geo) || '', x0, y0, x1, y1, cx, cy });
    }
    const geoms = (atlas.topo.objects.countries.geometries as (GeometryObject & { id?: string | number })[]);
    const inRegion = (g: { id?: string | number }) => atlas.byId.get(String(g.id))?.continent === region;
    const land = path(merge(atlas.topo, geoms.filter(inRegion) as never)) || '';
    const rest = path(merge(atlas.topo, geoms.filter((g) => !inRegion(g)) as never)) || '';
    // small countries and territories are drawn in place from the start
    const fixed = atlas.shapesLo.filter((s) => inRegion(s) && !ids.has(s.id)).map((s) => ({ id: s.id, d: path(focusGeometry(s)) || '' }));
    return { pieces, order: pieceOrder(list, randomRng()).map((c) => c.id), land, rest, fixed, colors: politicalColoring(list) };
  }, [atlas, region, H]);

  const [placed, setPlaced] = useState<string[]>([]);
  const [mistakes, setMistakes] = useState(0);
  const [startTs] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [endMs, setEndMs] = useState<number | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [flash, setFlash] = useState<{ id: string; ok: boolean; key: number } | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [zoom, setZoom] = useState(0);
  const [center, setCenter] = useState<[number, number]>([W / 2, H / 2]);
  const [result, setResult] = useState<{ ms: number; stars: number; xp: number; record: boolean } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const pan = useRef<{ x: number; y: number; c: [number, number] } | null>(null);
  const done = placed.length === board.order.length;
  useGameScreen(!done);

  useEffect(() => {
    if (done) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [done]);

  const vbW = W / ZOOMS[zoom], vbH = H / ZOOMS[zoom];
  const clampC = useCallback((c: [number, number], z: number): [number, number] => {
    const w = W / ZOOMS[z], h = H / ZOOMS[z];
    return [Math.min(W - w / 2, Math.max(w / 2, c[0])), Math.min(H - h / 2, Math.max(h / 2, c[1]))];
  }, [H]);
  const [cx, cy] = clampC(center, zoom);
  const vb = { x: cx - vbW / 2, y: cy - vbH / 2, w: vbW, h: vbH };

  const pxPerUnit = () => (svgRef.current?.getBoundingClientRect().width || W) / vb.w;
  const toSvg = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    const r = svg?.getBoundingClientRect();
    if (!r || !r.width) return { x: 0, y: 0, inside: false };
    return { x: vb.x + ((clientX - r.left) / r.width) * vb.w, y: vb.y + ((clientY - r.top) / r.height) * vb.h, inside: clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom };
  };
  /** Where the dragged piece is drawn: centred under the finger, a little higher so the finger does not cover it. */
  const ghostOffset = (d: Drag) => {
    const p = pieceOf(d.id);
    const s = toSvg(d.x, d.y);
    const lift = 34 / pxPerUnit();
    return { dx: s.x - p.cx, dy: s.y - p.cy - lift, inside: s.inside };
  };
  const pieceOf = (id: string) => board.pieces.get(id)!;

  const finish = (miss: number) => {
    const ms = Date.now() - startTs;
    setEndMs(ms);
    const n = board.order.length;
    const stars = puzzleStars(n, miss);
    const xp = puzzleXp(n, miss, names);
    const st = useProgress.getState();
    const key = puzzleRecordKey(region, names);
    const prev = st.records[key]?.value;
    st.setRecord(key, ms, false);
    st.setRecord(`${key}:stars`, stars);
    st.addGameResult(xp, { 'puzzle:done': 1, [`puzzle:${region}`]: 1 });
    sfx.finish();
    setResult({ ms, stars, xp, record: prev !== undefined && ms < prev });
  };

  const drop = (d: Drag) => {
    const { dx, dy, inside } = ghostOffset(d);
    setDrag(null);
    if (!inside) return; // dropped back in the tray: no mistake
    const p = pieceOf(d.id);
    const ok = isSnap(dx, dy, snapTolerance(p.x1 - p.x0, p.y1 - p.y0, pxPerUnit()));
    setFlash({ id: d.id, ok, key: Date.now() });
    if (ok) {
      sfx.correct();
      const list = [...placed, d.id];
      setPlaced(list);
      if (hint === d.id) setHint(null);
      if (list.length === board.order.length) finish(mistakes);
    } else {
      sfx.wrong();
      setMistakes((m) => m + 1);
    }
  };

  // follow the finger while dragging, also outside the map
  const dragRef = useRef(drag);
  dragRef.current = drag;
  useEffect(() => {
    if (!drag) return;
    const move = (e: PointerEvent) => setDrag((d) => (d ? { ...d, x: e.clientX, y: e.clientY, over: toSvg(e.clientX, e.clientY).inside } : d));
    const up = (e: PointerEvent) => { const d = dragRef.current; if (d) drop({ ...d, x: e.clientX, y: e.clientY }); };
    const cancel = () => setDrag(null);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel); };
  }, [!!drag]); // eslint-disable-line react-hooks/exhaustive-deps

  const tray = board.order.filter((id) => !placed.includes(id)).slice(0, TRAY);
  const useHint = () => {
    const id = tray[0];
    if (!id || hint) return;
    setHint(id);
    setMistakes((m) => m + 1);
    setTimeout(() => setHint((h) => (h === id ? null : h)), 2500);
  };
  const setZoomAt = (z: number) => { setZoom(z); setCenter(clampC([cx, cy], z)); };

  const elapsed = (endMs ?? now - startTs);
  const ghost = drag ? ghostOffset(drag) : null;

  return (
    <div className="mx-auto w-full max-w-5xl select-none" data-testid="puzzle-game">
      <Confetti show={!!result && result.stars === 3} />
      <div className="mb-3 flex items-center gap-3">
        <button className="btn-ghost h-10 w-10 shrink-0 p-0" onClick={onExit} aria-label={t('quiz.stop')}><X className="h-5 w-5" /></button>
        <div className="min-w-0 flex-1">
          <div className="font-display text-lg font-semibold leading-tight">{t('puzzle.title')} · {t(`region.${region}` as never)}</div>
          <div className="h-1.5 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-accent transition-all" style={{ width: `${(placed.length / board.order.length) * 100}%` }} /></div>
        </div>
        <span className="shrink-0 text-sm font-bold tabular-nums text-muted">{placed.length}/{board.order.length}</span>
        <span className="flex shrink-0 items-center gap-1 text-sm font-bold tabular-nums text-muted"><Timer className="h-4 w-4" />{fmt(elapsed)}</span>
        <span className="chip shrink-0 tabular-nums" title={t('puzzle.mistakes')}>✗ {mistakes}</span>
      </div>

      <div className="card relative overflow-hidden">
        <svg ref={svgRef} viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} className="block w-full" style={{ touchAction: 'none', aspectRatio: `${W} / ${H}`, overflow: 'visible' }}
          role="img" aria-label={t('puzzle.board')}
          onPointerDown={(e) => { if (zoom > 0 && !drag) pan.current = { x: e.clientX, y: e.clientY, c: [cx, cy] }; }}
          onPointerMove={(e) => {
            const p = pan.current;
            if (!p || drag) return;
            const k = vb.w / (svgRef.current?.getBoundingClientRect().width || W);
            setCenter(clampC([p.c[0] - (e.clientX - p.x) * k, p.c[1] - (e.clientY - p.y) * k], zoom));
          }}
          onPointerUp={() => { pan.current = null; }} onPointerLeave={() => { pan.current = null; }}>
          <rect x={-W} y={-H} width={W * 3} height={H * 3} fill="var(--ocean-fill)" />
          <path d={board.rest} fill="var(--land-territory)" opacity={0.55} />
          <path d={board.land} fill="var(--land)" className="stroke-faint" strokeWidth={1.2 / ZOOMS[zoom]} />
          {board.fixed.map((f) => <path key={f.id} d={f.d} fill="var(--land-muted)" className="stroke-faint" strokeWidth={0.6 / ZOOMS[zoom]} />)}
          {placed.map((id) => (
            <path key={id} d={pieceOf(id).d} fill={`var(--pol-${board.colors.get(id) ?? 0})`} className="stroke-ink/50" strokeWidth={0.8 / ZOOMS[zoom]}>
              <title>{name(atlas.byId.get(id))}</title>
            </path>
          ))}
          {flash?.ok && <path key={flash.key} d={pieceOf(flash.id).d} className="puzzle-snap fill-good/60" />}
          {hint && <path d={pieceOf(hint).d} className="puzzle-hint fill-warn/50 stroke-warn" strokeWidth={2 / ZOOMS[zoom]} />}
          {drag && ghost && (
            <g transform={`translate(${ghost.dx} ${ghost.dy})`} style={{ pointerEvents: 'none' }}>
              <path d={pieceOf(drag.id).d} fill={`var(--pol-${board.colors.get(drag.id) ?? 0})`} className="stroke-ink" strokeWidth={1.2 / ZOOMS[zoom]} opacity={0.92} />
            </g>
          )}
        </svg>
        <div className="absolute right-2 top-2 flex flex-col gap-1">
          <button className="btn-secondary h-9 w-9 p-0" onClick={() => setZoomAt(Math.min(ZOOMS.length - 1, zoom + 1))} disabled={zoom === ZOOMS.length - 1} aria-label={t('puzzle.zoomIn')}><Plus className="h-4 w-4" /></button>
          <button className="btn-secondary h-9 w-9 p-0" onClick={() => setZoomAt(Math.max(0, zoom - 1))} disabled={zoom === 0} aria-label={t('puzzle.zoomOut')}><Minus className="h-4 w-4" /></button>
        </div>
        {flash && !flash.ok && <div key={flash.key} className="puzzle-miss pointer-events-none absolute inset-x-0 bottom-3 mx-auto w-fit rounded-full bg-bad px-3 py-1 text-sm font-bold text-white">{t('puzzle.notThere')}</div>}
      </div>

      {result ? (
        <div className="card mt-4 p-5" data-testid="puzzle-result">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex gap-1 text-warn">{[0, 1, 2].map((i) => <Star key={i} className={`h-8 w-8 ${i < result.stars ? 'fill-current' : 'opacity-25'}`} />)}</div>
            <div className="min-w-0 flex-1">
              <div className="h-display text-2xl">{t('puzzle.done')}</div>
              <div className="text-sm text-muted">{t('puzzle.result', { time: fmt(result.ms), n: mistakes })} · +{result.xp} XP</div>
              {result.record && <div className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-sand/20 px-3 py-1 text-sm font-bold text-sand"><Trophy className="h-4 w-4" />{t('puzzle.record')}</div>}
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn-secondary" onClick={onExit}><ChevronLeft className="h-4 w-4" />{t('puzzle.otherRegion')}</button>
            <button className="btn-primary" onClick={onRestart}><RotateCcw className="h-4 w-4" />{t('quiz.playAgain')}</button>
            <button className="btn-secondary" onClick={() => void shareText(`🧩 GeoAtlas · ${t('puzzle.title')} ${t(`region.${region}` as never)}\n${'⭐'.repeat(result.stars)} ${fmt(result.ms)} · ✗ ${mistakes}`)}>{t('share.button')}</button>
          </div>
        </div>
      ) : (
        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="label">{t('puzzle.tray')}</span>
            <button className="btn-ghost text-sm" onClick={useHint} disabled={!!hint || !tray.length}><Lightbulb className="h-4 w-4" />{t('puzzle.hint')}</button>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {tray.map((id) => {
              const p = pieceOf(id);
              const w = Math.max(4, p.x1 - p.x0), h = Math.max(4, p.y1 - p.y0), pad = Math.max(w, h) * 0.08;
              const hidden = drag?.id === id;
              return (
                <button key={id} type="button" data-testid={`piece-${id}`} aria-label={names ? name(atlas.byId.get(id)) : t('puzzle.piece')}
                  className={`card flex touch-none flex-col items-center gap-1 p-2 transition ${hidden ? 'opacity-30' : 'hover:border-accent/50'}`}
                  onPointerDown={(e) => { e.preventDefault(); setDrag({ id, x: e.clientX, y: e.clientY, over: false }); }}>
                  <svg viewBox={`${p.x0 - pad} ${p.y0 - pad} ${w + pad * 2} ${h + pad * 2}`} className="h-14 w-full" aria-hidden>
                    <path d={p.d} fill={`var(--pol-${board.colors.get(id) ?? 0})`} className="stroke-ink/70" strokeWidth={Math.max(w, h) / 60} />
                  </svg>
                  {names && <span className="w-full truncate text-center text-[11px] font-semibold leading-tight">{name(atlas.byId.get(id))}</span>}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-muted">{t(zoom > 0 ? 'puzzle.panHint' : 'puzzle.dragHint')}</p>
        </div>
      )}
    </div>
  );
}
