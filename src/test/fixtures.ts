import fs from 'node:fs';
import path from 'node:path';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Geometry } from 'geojson';
import { buildAtlas } from '@/data/atlas';
import type { AtlasData } from '@/data/types';

const dir = path.resolve(__dirname, '../../public/data');
const read = (f: string) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));

let cached: AtlasData | null = null;
export function loadTestAtlas(): AtlasData {
  if (!cached) cached = buildAtlas(read('countries.json'), read('countries.topo.json'), read('features.json'), read('countries-lo.topo.json'));
  return cached;
}
let geoms: Map<string, Geometry> | null = null;
export function loadPhysGeoms(): Map<string, Geometry> {
  if (!geoms) {
    const t = read('physical.topo.json') as Topology<Record<string, GeometryCollection>>;
    geoms = new Map();
    for (const k of Object.keys(t.objects)) {
      for (const f of (feature(t, t.objects[k]) as unknown as { features: { id: string; geometry: Geometry }[] }).features) geoms.set(String(f.id), f.geometry);
    }
  }
  return geoms;
}
