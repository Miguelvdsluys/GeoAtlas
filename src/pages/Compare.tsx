import { useMemo, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, LabelList } from 'recharts';
import { X, Plus, Move, Info } from 'lucide-react';
import { geoAzimuthalEqualArea, geoCentroid, geoMercator, geoPath, geoRotation, geoGraticule10 } from 'd3-geo';
import type { Feature, Geometry, Position } from 'geojson';
import { useAtlas } from '@/data/atlas';
import type { Country } from '@/data/types';
import { useT } from '@/i18n';
import { CountryInput, PageHeader, Seg } from '@/components/ui';
import { Flag } from '@/components/map/Silhouette';
import { WorldMap } from '@/components/map/WorldMap';
import { focusGeometry } from '@/lib/mapUtil';
import { mainClimateGroup, formatOffset } from '@/lib/geo';
import { fmtMetric, METRICS, type MetricId } from '@/lib/quiz/engine';

const COLORS = ['#168c68', '#2b6f99', '#d9843a', '#9b59b6'];
const CHART_METRICS: MetricId[] = ['area', 'population', 'density', 'elevation', 'borders'];

export default function Compare() {
  const atlas = useAtlas();
  const tx = useT();
  const { t, name } = tx;
  const [ids, setIds] = useState<string[]>(['NLD', 'BEL', 'DEU']);
  const [metric, setMetric] = useState<MetricId>('area');
  const [overlay, setOverlay] = useState<'equal' | 'mercator'>('equal');
  const cs = ids.map((id) => atlas.byId.get(id)!).filter(Boolean);
  const add = (c: Country) => { if (!ids.includes(c.id) && ids.length < 4) setIds([...ids, c.id]); };
  const data = cs.map((c, i) => ({ id: c.id, name: name(c), value: METRICS[metric].get(c) ?? 0, color: COLORS[i] }));
  const fills = Object.fromEntries(cs.map((c, i) => [c.id, COLORS[i]]));

  const rows: { k: string; v: (c: Country) => React.ReactNode; best?: (c: Country) => number | null }[] = [
    { k: t('panel.capital'), v: (c) => tx.capitals(c) },
    { k: t('panel.continent'), v: (c) => `${tx.continent(c.continent)}${c.subregion ? ` · ${t(`sub.${c.subregion}` as never)}` : ''}` },
    { k: t('panel.area'), v: (c) => tx.km2(c.area), best: (c) => c.area },
    { k: t('panel.population'), v: (c) => tx.people(c.population?.value), best: (c) => c.population?.value ?? null },
    { k: t('panel.density'), v: (c) => tx.density(c.density), best: (c) => c.density },
    { k: t('panel.highest'), v: (c) => (c.highest ? `${c.highest.name} · ${tx.num(c.highest.elevation)} m` : '—'), best: (c) => c.highest?.elevation ?? null },
    { k: t('panel.neighbors'), v: (c) => c.borders.length, best: (c) => c.borders.length },
    { k: t('clue.climate'), v: (c) => { const g = mainClimateGroup(c); return g ? `${t(`koppenGroup.${g}` as never)} (${c.climate[0].k})` : '—'; } },
    { k: t('compare.location'), v: (c) => `${tx.num1(Math.abs(c.latlng[0]))}° ${c.latlng[0] >= 0 ? t('dir.N') : t('dir.S')}, ${tx.num1(Math.abs(c.latlng[1]))}° ${c.latlng[1] >= 0 ? t('dir.E') : t('dir.W')}` },
    { k: t('panel.landlocked'), v: (c) => (c.landlocked ? t('common.yes') : t('common.no')) },
    { k: t('panel.timezones'), v: (c) => c.timezones.length > 2 ? `${c.timezones.length}×` : c.timezones.map(formatOffset).join(', ') },
  ];

  return (
    <div>
      <PageHeader eyebrow={t('nav.compare')} title={t('compare.title')} subtitle={t('compare.subtitle')} />
      <div className="card mb-6 flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="flex flex-1 flex-wrap gap-2">
          {cs.map((c, i) => (
            <span key={c.id} className="flex items-center gap-2 rounded-full border-2 bg-surface py-1 pl-1.5 pr-2 text-sm font-semibold" style={{ borderColor: COLORS[i] }}>
              <Flag code={c.cca2} className="h-4 w-6" />{name(c)}
              <button onClick={() => setIds(ids.filter((x) => x !== c.id))} aria-label={t('common.remove')} className="text-muted hover:text-bad"><X className="h-4 w-4" /></button>
            </span>
          ))}
        </div>
        {ids.length < 4 ? <div className="sm:w-72"><CountryInput onPick={add} exclude={new Set(ids)} placeholder={t('compare.add')} /></div> : <span className="text-xs text-muted">{t('compare.max')}</span>}
      </div>

      {cs.length === 0 ? null : (
        <>
          <div className="card mb-6 overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-line">
                  <th className="p-4 text-left"><span className="label">{t('compare.property')}</span></th>
                  {cs.map((c, i) => <th key={c.id} className="p-4 text-left"><span className="flex items-center gap-2"><span className="h-3 w-3 rounded-full" style={{ background: COLORS[i] }} /><Flag code={c.cca2} className="h-4 w-6" /><span className="font-display text-base">{name(c)}</span></span></th>)}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const vals = r.best ? cs.map((c) => r.best!(c) ?? -Infinity) : [];
                  const max = vals.length ? Math.max(...vals) : null;
                  return (
                    <tr key={r.k} className="border-b border-line/60 last:border-0">
                      <td className="px-4 py-2.5 text-muted">{r.k}</td>
                      {cs.map((c, i) => <td key={c.id} className={`px-4 py-2.5 font-semibold ${max !== null && vals[i] === max && cs.length > 1 ? 'text-accent' : ''}`}>{r.v(c)}</td>)}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mb-6 grid gap-6 lg:grid-cols-2">
            <div className="card p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="h-display text-xl">{t('compare.chart')}</h2>
                <Seg value={metric} onChange={setMetric} options={CHART_METRICS.map((m) => ({ value: m, label: t(`metric.${m}` as never) }))} /></div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data} layout="vertical" margin={{ left: 10, right: 60 }}>
                    <XAxis type="number" hide domain={[0, 'dataMax']} />
                    <YAxis type="category" dataKey="name" width={110} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'rgb(var(--ink))' }} />
                    <Tooltip cursor={{ fill: 'rgb(var(--line) / 0.3)' }} contentStyle={{ background: 'rgb(var(--surface))', border: '1px solid rgb(var(--line))', borderRadius: 12, fontSize: 12 }} formatter={(v) => [fmtMetric(tx, metric, Number(v)), t(`metric.${metric}` as never)]} />
                    <Bar dataKey="value" radius={[4, 8, 8, 4]} isAnimationActive>
                      {data.map((d) => <Cell key={d.id} fill={d.color} />)}
                      <LabelList dataKey="value" position="right" formatter={(v: number) => fmtMetric(tx, metric, v)} style={{ fontSize: 11, fill: 'rgb(var(--muted))', fontWeight: 700 }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="card overflow-hidden">
              <div className="p-5 pb-3"><h2 className="h-display text-xl">{t('compare.onMap')}</h2></div>
              <div className="h-64"><WorldMap layer="plain" fills={fills} focusIds={ids} showLabels={false} /></div>
            </div>
          </div>

          <div className="card p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div><h2 className="h-display text-xl">{t('compare.overlay')}</h2><p className="text-sm text-muted">{t(`compare.overlay.${overlay}` as never)}</p></div>
              <Seg value={overlay} onChange={setOverlay} options={[{ value: 'equal', label: t('compare.equalArea') }, { value: 'mercator', label: t('compare.mercator') }]} />
            </div>
            {overlay === 'equal' ? <EqualAreaOverlay countries={cs} /> : <TrueSize countries={cs} />}
            <p className="mt-3 flex gap-2 text-xs text-muted"><Info className="h-4 w-4 shrink-0" />{t('compare.projectionNote')}</p>
          </div>
        </>
      )}
      {ids.length === 0 && <div className="card card-pad text-center text-muted"><Plus className="mx-auto mb-2 h-6 w-6" />{t('compare.empty')}</div>}
    </div>
  );
}

/** All countries drawn at the same true scale (azimuthal equal-area, each centred on itself). */
function EqualAreaOverlay({ countries }: { countries: Country[] }) {
  const atlas = useAtlas();
  const { name } = useT();
  const S = 440;
  const shapes = useMemo(() => {
    const geos = countries.map((c) => { const f = focusGeometry(atlas.shapeById.get(c.id)!); return { c, f, center: geoCentroid(f) }; });
    // find a common scale so the largest fits
    let maxExtent = 0;
    for (const g of geos) {
      const p = geoAzimuthalEqualArea().rotate([-g.center[0], -g.center[1]]).scale(1).translate([0, 0]);
      const [[x0, y0], [x1, y1]] = geoPath(p).bounds(g.f);
      maxExtent = Math.max(maxExtent, x1 - x0, y1 - y0, Math.abs(x0) * 2, Math.abs(x1) * 2, Math.abs(y0) * 2, Math.abs(y1) * 2);
    }
    const scale = (S * 0.86) / (maxExtent || 1);
    return geos.map((g, i) => {
      const p = geoAzimuthalEqualArea().rotate([-g.center[0], -g.center[1]]).scale(scale).translate([S / 2, S / 2]);
      return { id: g.c.id, d: geoPath(p)(g.f) || '', color: COLORS[i], label: name(g.c) };
    });
  }, [countries, atlas, name]);
  return (
    <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
      <svg viewBox={`0 0 ${S} ${S}`} className="w-full max-w-[440px] rounded-2xl bg-raised" role="img" aria-label="overlay">
        <g stroke="rgb(var(--line))" strokeWidth="0.6">{Array.from({ length: 9 }, (_, i) => <line key={`h${i}`} x1={0} x2={S} y1={(i * S) / 8} y2={(i * S) / 8} />)}{Array.from({ length: 9 }, (_, i) => <line key={`v${i}`} y1={0} y2={S} x1={(i * S) / 8} x2={(i * S) / 8} />)}</g>
        {shapes.map((s) => <path key={s.id} d={s.d} fill={s.color} fillOpacity={0.28} stroke={s.color} strokeWidth={1.6} strokeLinejoin="round" />)}
      </svg>
      <ul className="space-y-1.5 text-sm">{shapes.map((s) => <li key={s.id} className="flex items-center gap-2"><span className="h-3 w-3 rounded-full" style={{ background: s.color }} />{s.label}</li>)}</ul>
    </div>
  );
}

function rotateGeometry(g: Geometry, from: [number, number], to: [number, number]): Geometry {
  const ra = geoRotation([-from[0], -from[1]]);
  const rb = geoRotation([-to[0], -to[1]]);
  const tr = (p: Position): Position => rb.invert(ra(p as [number, number])) as Position;
  const map = (c: unknown): unknown => (typeof (c as number[])[0] === 'number' ? tr(c as Position) : (c as unknown[]).map(map));
  return { ...(g as object), coordinates: map((g as { coordinates: unknown }).coordinates) } as Geometry;
}

/** Drag a country across a Mercator map to see how the projection inflates areas towards the poles. */
function TrueSize({ countries }: { countries: Country[] }) {
  const atlas = useAtlas();
  const { t, name } = useT();
  const W = 860, H = 520;
  const [active, setActive] = useState(countries[0]?.id);
  const [targets, setTargets] = useState<Record<string, [number, number]>>({});
  const proj = useMemo(() => geoMercator().fitExtent([[0, 0], [W, H]], { type: 'MultiPoint', coordinates: [[-179, -60], [179, 78]] } as never), []);
  const path = useMemo(() => geoPath(proj), [proj]);
  const land = useMemo(() => atlas.shapesLo.map((s) => path(s) || '').join(''), [atlas, path]);
  const grat = useMemo(() => path(geoGraticule10()) || '', [path]);
  const shapes = countries.map((c, i) => {
    const f = focusGeometry(atlas.shapeById.get(c.id)!);
    const center = geoCentroid(f) as [number, number];
    const to = targets[c.id] ?? center;
    const g = to === center ? f.geometry : rotateGeometry(f.geometry, center, to);
    return { c, d: path({ type: 'Feature', properties: {}, geometry: g } as Feature) || '', color: COLORS[i] };
  });
  const onClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!active) return;
    const r = e.currentTarget.getBoundingClientRect();
    const ll = proj.invert?.([((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]);
    if (ll) setTargets({ ...targets, [active]: [ll[0], Math.max(-75, Math.min(78, ll[1]))] });
  };
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <Move className="h-4 w-4 text-muted" /><span className="text-muted">{t('compare.moveHelp')}</span>
        {countries.map((c, i) => <button key={c.id} onClick={() => setActive(c.id)} className={`chip ${active === c.id ? 'chip-on' : ''}`} style={{ borderColor: active === c.id ? COLORS[i] : undefined }}><span className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[i] }} />{name(c)}</button>)}
        <button className="btn-ghost px-2 py-1 text-xs" onClick={() => setTargets({})}>{t('atlas.reset')}</button>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full cursor-crosshair rounded-2xl" style={{ background: 'var(--ocean-fill)' }} onClick={onClick} role="img" aria-label={t('compare.mercator')}>
        <path d={grat} fill="none" stroke="var(--graticule)" />
        <path d={land} fill="var(--land)" stroke="var(--border)" strokeWidth={0.3} />
        {shapes.map((s) => <path key={s.c.id} d={s.d} fill={s.color} fillOpacity={0.45} stroke={s.color} strokeWidth={1.5} />)}
      </svg>
    </div>
  );
}
