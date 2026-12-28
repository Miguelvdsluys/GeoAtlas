import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature as GeoFeature } from 'geojson';
import type { AtlasData, Country, CountryShape, PhysFeature, AtlasMeta } from './types';

const BASE = import.meta.env.BASE_URL || '/';
const url = (p: string) => `${BASE}data/${p}`;

async function getJSON<T>(p: string): Promise<T> {
  const res = await fetch(url(p));
  if (!res.ok) throw new Error(`HTTP ${res.status} bij laden van ${p}`);
  return res.json() as Promise<T>;
}

import { FEATURE_COUNTRY_FIX } from '@/lib/quiz/features';
export function buildAtlas(
  raw: { meta: AtlasMeta; countries: Country[] },
  topo: Topology<{ countries: GeometryCollection }>,
  features: PhysFeature[],
  topoLo?: Topology<{ countries: GeometryCollection }> | null,
): AtlasData {
  const toShapes = (t: Topology<{ countries: GeometryCollection }>) =>
    (feature(t, t.objects.countries) as unknown as { features: CountryShape[] }).features.map((f) => ({ ...f, id: String(f.id) }));
  const shapes = toShapes(topo);
  const ARR = ['alt', 'capitals', 'borders', 'languages', 'currencies', 'tld', 'timezones', 'zones', 'seas', 'rivers', 'lakes', 'ranges', 'landscapes', 'islands', 'peaks', 'climate', 'cities', 'landmarks', 'flagColors'] as const;
  for (const c of raw.countries) {
    const rec = c as unknown as Record<string, unknown>;
    for (const k of ARR) if (!Array.isArray(rec[k])) rec[k] = [];
    c.flagColors = c.flagColors.filter(Boolean);
    if (!c.official) c.official = c.name;
    if (!c.latlng) c.latlng = [c.centroid[1], c.centroid[0]];
    if (!c.bounds) c.bounds = [[c.centroid[0], c.centroid[1]], [c.centroid[0], c.centroid[1]]];
    if (c.sovereign === undefined) c.sovereign = false;
    // the Dutch government has used Eswatini since 2018
    if (c.id === 'SWZ' && c.name.nl === 'Swaziland') { c.name = { ...c.name, nl: 'Eswatini' }; if (!c.alt.includes('Swaziland')) c.alt = [...c.alt, 'Swaziland']; }
  }
  for (const f of features) if (FEATURE_COUNTRY_FIX[f.id]) f.countries = FEATURE_COUNTRY_FIX[f.id];
  const byId = new Map(raw.countries.map((c) => [c.id, c]));
  return {
    meta: raw.meta,
    countries: raw.countries,
    byId,
    playable: raw.countries.filter((c) => c.sovereign),
    topo,
    shapes,
    shapeById: new Map(shapes.map((s) => [s.id, s])),
    shapesLo: topoLo ? toShapes(topoLo) : shapes,
    features,
    featureById: new Map(features.map((f) => [f.id, f])),
    physical: null,
  };
}

let corePromise: Promise<AtlasData> | null = null;
export function loadAtlas(): Promise<AtlasData> {
  if (!corePromise) {
    corePromise = Promise.all([
      getJSON<{ meta: AtlasMeta; countries: Country[] }>('countries.json'),
      getJSON<Topology<{ countries: GeometryCollection }>>('countries.topo.json'),
      getJSON<PhysFeature[]>('features.json'),
      // Optional: without it the map simply draws the detailed shapes.
      getJSON<Topology<{ countries: GeometryCollection }>>('countries-lo.topo.json').catch(() => null),
    ]).then(([c, t, f, lo]) => buildAtlas(c, t, f, lo));
    corePromise.catch(() => { corePromise = null; });
  }
  return corePromise;
}

type PhysTopo = Topology<{ rivers: GeometryCollection; lakes: GeometryCollection; regions: GeometryCollection; marine: GeometryCollection }>;
let physPromise: Promise<NonNullable<AtlasData['physical']>> | null = null;
export function loadPhysical() {
  if (!physPromise) {
    physPromise = getJSON<PhysTopo>('physical.topo.json').then((t) => {
      const get = (k: keyof PhysTopo['objects']) => (feature(t, t.objects[k]) as unknown as { features: GeoFeature[] }).features.map((f) => ({ ...f, id: String(f.id) }));
      return { rivers: get('rivers'), lakes: get('lakes'), regions: get('regions'), marine: get('marine') };
    });
    physPromise.catch(() => { physPromise = null; });
  }
  return physPromise;
}

export interface ClimateGrid { res: number; classes: string[]; cells: number[] }
let climatePromise: Promise<ClimateGrid> | null = null;
export function loadClimate() {
  if (!climatePromise) {
    climatePromise = getJSON<ClimateGrid>('climate-grid.json');
    climatePromise.catch(() => { climatePromise = null; });
  }
  return climatePromise;
}

const AtlasContext = createContext<AtlasData | null>(null);
/** Exposed for tests and embedding. */
export const AtlasContextProvider = AtlasContext.Provider;

export function AtlasProvider({ children, fallback, error }: { children: ReactNode; fallback: ReactNode; error: (e: Error, retry: () => void) => ReactNode }) {
  const [data, setData] = useState<AtlasData | null>(null);
  const [err, setErr] = useState<Error | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    loadAtlas().then((d) => alive && setData(d)).catch((e) => alive && setErr(e));
    return () => { alive = false; };
  }, [attempt]);
  if (err) return <>{error(err, () => { setErr(null); setAttempt((a) => a + 1); })}</>;
  if (!data) return <>{fallback}</>;
  return <AtlasContext.Provider value={data}>{children}</AtlasContext.Provider>;
}

export function useAtlas(): AtlasData {
  const ctx = useContext(AtlasContext);
  if (!ctx) throw new Error('useAtlas outside AtlasProvider');
  return ctx;
}

/** Lazily load the physical geography layer. */
export function usePhysical(enabled = true) {
  const [phys, setPhys] = useState<AtlasData['physical']>(null);
  const [error, setError] = useState<Error | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    loadPhysical().then((p) => alive && setPhys(p)).catch((e) => alive && setError(e));
    return () => { alive = false; };
  }, [enabled]);
  return { phys, error };
}

export function useClimate(enabled = true) {
  const [grid, setGrid] = useState<ClimateGrid | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    loadClimate().then((g) => alive && setGrid(g)).catch(() => {});
    return () => { alive = false; };
  }, [enabled]);
  return grid;
}
