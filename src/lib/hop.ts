/**
 * "Grenshoppen": a daily route puzzle. Everyone gets the same start and end country; you name countries in any order
 * until they connect the two over land borders. Every guess is coloured by how close it lies to a shortest route.
 */
import type { AtlasData, Country } from '@/data/types';
import { fame } from '@/lib/quiz/engine';
import { seeded, shuffle } from '@/lib/random';

/** Extra guesses on top of the countries a shortest route needs. */
export const HOP_SPARE = 4;
const POOL = 110;
const MIN_STEPS = 3; // borders crossed: at least two countries in between
const MAX_STEPS = 6;

export type HopColor = 'best' | 'close' | 'off';
export interface HopPuzzle { start: Country; end: Country; /** borders crossed on a shortest route */ steps: number; /** countries in between on one shortest route */ route: string[]; max: number }

/** Land borders between quiz countries only (territories and overseas parts don't count). */
export function hopGraph(atlas: AtlasData): Map<string, string[]> {
  const ids = new Set(atlas.playable.map((c) => c.id));
  const g = new Map<string, string[]>();
  for (const c of atlas.playable) g.set(c.id, c.borders.filter((b) => ids.has(b)));
  // borders are listed on both sides in the data, but make sure the graph is symmetric anyway
  for (const [id, list] of g) for (const b of list) { const o = g.get(b)!; if (!o.includes(id)) o.push(id); }
  return g;
}

const graphs = new WeakMap<AtlasData, Map<string, string[]>>();
/** The border graph, built once per atlas (the quiz asks for it on every question). */
export function hopGraphOf(atlas: AtlasData): Map<string, string[]> {
  let g = graphs.get(atlas);
  if (!g) { g = hopGraph(atlas); graphs.set(atlas, g); }
  return g;
}

/**
 * Quiz levels: how far apart start and end lie (borders crossed) and how many spare guesses you get on top of the
 * countries a shortest route needs. Easy levels are short hops with room for mistakes, expert routes are long and tight.
 */
export const HOP_LEVELS: Record<'beginner' | 'medium' | 'advanced' | 'expert' | 'adaptive', { min: number; max: number; spare: number }> = {
  beginner: { min: 2, max: 3, spare: 5 },
  medium: { min: 3, max: 4, spare: 4 },
  advanced: { min: 3, max: 5, spare: 3 },
  expert: { min: 4, max: 6, spare: 2 },
  adaptive: { min: 3, max: 5, spare: 4 },
};

/** Distance in borders crossed from `from` to every reachable country. */
export function hopDistances(g: Map<string, string[]>, from: string): Map<string, number> {
  const d = new Map<string, number>([[from, 0]]);
  const q = [from];
  while (q.length) {
    const cur = q.shift()!;
    for (const n of g.get(cur) ?? []) if (!d.has(n)) { d.set(n, d.get(cur)! + 1); q.push(n); }
  }
  return d;
}

/** One shortest route (countries in between, in order), restricted to `allowed` when given. */
export function hopRoute(g: Map<string, string[]>, from: string, to: string, allowed?: Set<string>): string[] | null {
  const prev = new Map<string, string | null>([[from, null]]);
  const q = [from];
  while (q.length) {
    const cur = q.shift()!;
    if (cur === to) break;
    for (const n of g.get(cur) ?? []) {
      if (prev.has(n) || (allowed && !allowed.has(n) && n !== to)) continue;
      prev.set(n, cur);
      q.push(n);
    }
  }
  if (!prev.has(to)) return null;
  const path: string[] = [];
  for (let p = prev.get(to) ?? null; p && p !== from; p = prev.get(p) ?? null) path.unshift(p);
  return path;
}

const cache = new WeakMap<AtlasData, Map<string, HopPuzzle>>();
export function hopPuzzle(atlas: AtlasData, day: string): HopPuzzle {
  let byDay = cache.get(atlas);
  if (!byDay) { byDay = new Map(); cache.set(atlas, byDay); }
  const hit = byDay.get(day);
  if (hit) return hit;
  const g = hopGraph(atlas);
  const rng = seeded(`hop:${day}`);
  const pool = atlas.playable.filter((c) => (g.get(c.id)?.length ?? 0) > 0).sort((a, b) => fame(b) - fame(a) || a.id.localeCompare(b.id)).slice(0, POOL);
  let puzzle: HopPuzzle | null = null;
  for (const start of shuffle(pool, rng)) {
    const dist = hopDistances(g, start.id);
    const ends = pool.filter((c) => { const d = dist.get(c.id); return d !== undefined && d >= MIN_STEPS && d <= MAX_STEPS; });
    if (!ends.length) continue;
    const end = ends[Math.floor(rng() * ends.length)];
    const route = hopRoute(g, start.id, end.id)!;
    puzzle = { start, end, steps: route.length + 1, route, max: route.length + HOP_SPARE };
    break;
  }
  if (!puzzle) throw new Error('no hop puzzle');
  byDay.set(day, puzzle);
  return puzzle;
}

/** Green when the country lies on a shortest route, orange when it is one detour away, red otherwise. */
export function hopColor(g: Map<string, string[]>, p: HopPuzzle, id: string, fromStart = hopDistances(g, p.start.id), toEnd = hopDistances(g, p.end.id)): HopColor {
  const a = fromStart.get(id), b = toEnd.get(id);
  if (a === undefined || b === undefined) return 'off';
  const len = a + b;
  return len === p.steps ? 'best' : len === p.steps + 1 ? 'close' : 'off';
}

/** The connected route through your guesses, or null while start and end are not connected yet. */
export function hopSolution(g: Map<string, string[]>, p: HopPuzzle, guesses: string[]): string[] | null {
  return hopRoute(g, p.start.id, p.end.id, new Set(guesses));
}

export interface HopState { solved: boolean; done: boolean; route: string[] | null; left: number }
/** `p.max` may be Infinity (practice: unlimited guesses). */
export function hopState(g: Map<string, string[]>, p: HopPuzzle, guesses: string[]): HopState {
  const route = hopSolution(g, p, guesses);
  const solved = !!route;
  return { solved, route, done: solved || guesses.length >= p.max, left: Math.max(0, p.max - guesses.length) };
}

/** XP for solving: 30, plus 10 for every guess you had left. */
export const hopXp = (p: HopPuzzle, used: number) => 30 + Math.max(0, p.max - used) * 10;

export const hopEmoji = (c: HopColor) => (c === 'best' ? '🟩' : c === 'close' ? '🟧' : '🟥');
