/**
 * "Vlag tekenen": draw a flag from memory by picking a layout and painting its parts. A drawing is compared with the
 * real layout on a grid, so a nearly right drawing (a wrong stripe, a cross in the wrong colour) still scores.
 */
import { seeded, shuffle } from '@/lib/random';

export type FlagColor = 'red' | 'white' | 'blue' | 'sky' | 'green' | 'yellow' | 'orange' | 'black';
export const FLAG_COLORS: Record<FlagColor, string> = {
  red: '#d52b1e', white: '#ffffff', blue: '#1f3f8f', sky: '#6cb4e4', green: '#128a3e', yellow: '#fcd116', orange: '#f77f00', black: '#111111',
};
export const UNPAINTED = '#cbd2da';

/** Flags are drawn in a 150 × 100 box. Shapes later in the list are drawn on top. */
export const FW = 150, FH = 100;
type Shape =
  | { slot: number; rect: [number, number, number, number] }
  | { slot: number; poly: [number, number][] }
  | { slot: number; circle: [number, number, number] };

export type Layout = 'h2' | 'h3' | 'h4' | 'col' | 'v3' | 'nordic' | 'nordic2' | 'disc' | 'tri2' | 'tri3' | 'band' | 'band3';

const h = (n: number) => Array.from({ length: n }, (_, i): Shape => ({ slot: i, rect: [0, (FH / n) * i, FW, FH / n] }));
const v = (n: number) => Array.from({ length: n }, (_, i): Shape => ({ slot: i, rect: [(FW / n) * i, 0, FW / n, FH] }));

export const LAYOUTS: Record<Layout, { slots: number; shapes: Shape[] }> = {
  h2: { slots: 2, shapes: h(2) },
  h3: { slots: 3, shapes: h(3) },
  h4: { slots: 4, shapes: h(4) },
  // Colombia: the top stripe is twice as high
  col: { slots: 3, shapes: [{ slot: 0, rect: [0, 0, FW, 50] }, { slot: 1, rect: [0, 50, FW, 25] }, { slot: 2, rect: [0, 75, FW, 25] }] },
  v3: { slots: 3, shapes: v(3) },
  nordic: { slots: 2, shapes: [{ slot: 0, rect: [0, 0, FW, FH] }, { slot: 1, rect: [42, 0, 18, FH] }, { slot: 1, rect: [0, 41, FW, 18] }] },
  nordic2: {
    slots: 3,
    shapes: [{ slot: 0, rect: [0, 0, FW, FH] }, { slot: 1, rect: [38, 0, 26, FH] }, { slot: 1, rect: [0, 37, FW, 26] }, { slot: 2, rect: [44, 0, 14, FH] }, { slot: 2, rect: [0, 43, FW, 14] }],
  },
  disc: { slots: 2, shapes: [{ slot: 0, rect: [0, 0, FW, FH] }, { slot: 1, circle: [72, 50, 30] }] },
  tri2: { slots: 3, shapes: [...h(2), { slot: 2, poly: [[0, 0], [72, 50], [0, FH]] }] },
  tri3: { slots: 4, shapes: [...h(3), { slot: 3, poly: [[0, 0], [56, 50], [0, FH]] }] },
  band: { slots: 3, shapes: [{ slot: 1, rect: [0, 0, FW, 50] }, { slot: 2, rect: [0, 50, FW, 50] }, { slot: 0, rect: [0, 0, 55, FH] }] },
  band3: { slots: 4, shapes: [{ slot: 1, rect: [0, 0, FW, FH / 3] }, { slot: 2, rect: [0, FH / 3, FW, FH / 3] }, { slot: 3, rect: [0, (FH / 3) * 2, FW, FH / 3] }, { slot: 0, rect: [0, 0, 38, FH] }] },
};
export const LAYOUT_IDS = Object.keys(LAYOUTS) as Layout[];

export interface FlagAnswer { id: string; layout: Layout; colors: FlagColor[] }
/** Flags that these layouts can draw (closely enough that a right drawing looks like the real flag). */
export const DRAWABLE: FlagAnswer[] = [
  { id: 'FRA', layout: 'v3', colors: ['blue', 'white', 'red'] },
  { id: 'ITA', layout: 'v3', colors: ['green', 'white', 'red'] },
  { id: 'BEL', layout: 'v3', colors: ['black', 'yellow', 'red'] },
  { id: 'IRL', layout: 'v3', colors: ['green', 'white', 'orange'] },
  { id: 'ROU', layout: 'v3', colors: ['blue', 'yellow', 'red'] },
  { id: 'MLI', layout: 'v3', colors: ['green', 'yellow', 'red'] },
  { id: 'GIN', layout: 'v3', colors: ['red', 'yellow', 'green'] },
  { id: 'CIV', layout: 'v3', colors: ['orange', 'white', 'green'] },
  { id: 'NGA', layout: 'v3', colors: ['green', 'white', 'green'] },
  { id: 'PER', layout: 'v3', colors: ['red', 'white', 'red'] },
  { id: 'DEU', layout: 'h3', colors: ['black', 'red', 'yellow'] },
  { id: 'NLD', layout: 'h3', colors: ['red', 'white', 'blue'] },
  { id: 'RUS', layout: 'h3', colors: ['white', 'blue', 'red'] },
  { id: 'AUT', layout: 'h3', colors: ['red', 'white', 'red'] },
  { id: 'HUN', layout: 'h3', colors: ['red', 'white', 'green'] },
  { id: 'BGR', layout: 'h3', colors: ['white', 'green', 'red'] },
  { id: 'EST', layout: 'h3', colors: ['sky', 'black', 'white'] },
  { id: 'LTU', layout: 'h3', colors: ['yellow', 'green', 'red'] },
  { id: 'LUX', layout: 'h3', colors: ['red', 'white', 'sky'] },
  { id: 'YEM', layout: 'h3', colors: ['red', 'white', 'black'] },
  { id: 'SLE', layout: 'h3', colors: ['green', 'white', 'sky'] },
  { id: 'GAB', layout: 'h3', colors: ['green', 'yellow', 'blue'] },
  { id: 'ARM', layout: 'h3', colors: ['red', 'blue', 'orange'] },
  { id: 'IDN', layout: 'h2', colors: ['red', 'white'] },
  { id: 'POL', layout: 'h2', colors: ['white', 'red'] },
  { id: 'UKR', layout: 'h2', colors: ['blue', 'yellow'] },
  { id: 'MUS', layout: 'h4', colors: ['red', 'blue', 'yellow', 'green'] },
  { id: 'COL', layout: 'col', colors: ['yellow', 'blue', 'red'] },
  { id: 'DNK', layout: 'nordic', colors: ['red', 'white'] },
  { id: 'SWE', layout: 'nordic', colors: ['blue', 'yellow'] },
  { id: 'FIN', layout: 'nordic', colors: ['white', 'blue'] },
  { id: 'NOR', layout: 'nordic2', colors: ['red', 'white', 'blue'] },
  { id: 'ISL', layout: 'nordic2', colors: ['blue', 'white', 'red'] },
  { id: 'JPN', layout: 'disc', colors: ['white', 'red'] },
  { id: 'BGD', layout: 'disc', colors: ['green', 'red'] },
  { id: 'PLW', layout: 'disc', colors: ['sky', 'yellow'] },
  { id: 'CZE', layout: 'tri2', colors: ['white', 'red', 'blue'] },
  { id: 'PSE', layout: 'tri3', colors: ['black', 'white', 'green', 'red'] },
  { id: 'SDN', layout: 'tri3', colors: ['red', 'white', 'black', 'green'] },
  { id: 'BHS', layout: 'tri3', colors: ['sky', 'yellow', 'sky', 'black'] },
  { id: 'BEN', layout: 'band', colors: ['green', 'yellow', 'red'] },
  { id: 'MDG', layout: 'band', colors: ['white', 'red', 'green'] },
  { id: 'ARE', layout: 'band3', colors: ['red', 'green', 'white', 'black'] },
];
export const ROUND = 5;

/** The flags of one round: five different layouts where possible, so a round never asks only stripes. */
export function flagRound(seed: string, n = ROUND, recent: string[] = []): FlagAnswer[] {
  // flags you had lately (in any flag game) go to the back, the latest last
  const age = (id: string) => { const i = recent.indexOf(id); return i < 0 ? recent.length : i; };
  const list = shuffle(DRAWABLE, seeded(seed)).sort((a, b) => age(b.id) - age(a.id));
  const out: FlagAnswer[] = [];
  const layouts = new Set<Layout>();
  const fresh = list.filter((f) => !recent.includes(f.id));
  for (const f of fresh.length >= n ? fresh : list) if (out.length < n && !layouts.has(f.layout)) { out.push(f); layouts.add(f.layout); }
  for (const f of list) if (out.length < n && !out.includes(f)) out.push(f);
  return out;
}

function inside(s: Shape, x: number, y: number): boolean {
  if ('rect' in s) { const [rx, ry, w, hh] = s.rect; return x >= rx && x < rx + w && y >= ry && y < ry + hh; }
  if ('circle' in s) { const [cx, cy, r] = s.circle; return (x - cx) ** 2 + (y - cy) ** 2 <= r * r; }
  // point in polygon (ray casting)
  let hit = false;
  const p = s.poly;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** Which part of a layout covers the point (the shape drawn last wins). */
export function slotAt(layout: Layout, x: number, y: number): number {
  const shapes = LAYOUTS[layout].shapes;
  for (let i = shapes.length - 1; i >= 0; i--) if (inside(shapes[i], x, y)) return shapes[i].slot;
  return 0;
}

export interface Drawing { layout: Layout; colors: (FlagColor | null)[] }
const GRID_X = 60, GRID_Y = 40;

/** Share (0..1) of the flag that has the right colour. */
export function flagScore(d: Drawing, a: FlagAnswer): number {
  let ok = 0;
  for (let gy = 0; gy < GRID_Y; gy++) {
    for (let gx = 0; gx < GRID_X; gx++) {
      const x = ((gx + 0.5) / GRID_X) * FW, y = ((gy + 0.5) / GRID_Y) * FH;
      const mine = d.colors[slotAt(d.layout, x, y)];
      if (mine && mine === a.colors[slotAt(a.layout, x, y)]) ok++;
    }
  }
  return ok / (GRID_X * GRID_Y);
}

/** XP for one flag: up to 20, all of it only for a perfect drawing. */
export const flagXp = (score: number) => (score >= 0.999 ? 20 : Math.round(score * 14));
export const flagStars = (score: number) => (score >= 0.999 ? 3 : score >= 0.85 ? 2 : score >= 0.6 ? 1 : 0);

export function shapeProps(s: Shape) {
  if ('rect' in s) return { kind: 'rect' as const, x: s.rect[0], y: s.rect[1], width: s.rect[2], height: s.rect[3] };
  if ('circle' in s) return { kind: 'circle' as const, cx: s.circle[0], cy: s.circle[1], r: s.circle[2] };
  return { kind: 'polygon' as const, points: s.poly.map((p) => p.join(',')).join(' ') };
}
