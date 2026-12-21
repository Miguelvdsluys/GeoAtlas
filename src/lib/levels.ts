/**
 * Levels: every quiz type has a ladder of ten levels that get harder (smaller continents first, then the whole
 * world; beginner up to expert). A level is passed with 60% (one star); 80% and 95% earn the second and third star.
 * Passing a level unlocks the next one.
 */
import { MODE_META, type QuizConfig, type QuizModeId, type RegionId } from './quiz/types';
import type { Difficulty } from './xp';
import { betterTrail, decodeTrail } from './ghost';

export type LevelMode = Exclude<QuizModeId, 'learn' | 'all-countries'>;
export type Tier = 'beginner' | 'medium' | 'advanced' | 'expert';

export interface LevelDef {
  id: string; // `${mode}:${n}`
  mode: LevelMode;
  n: number; // 1-based
  tier: Tier;
  region: RegionId;
  /** Only the N best-known countries of the region; undefined = all. */
  pool?: number;
  difficulty: Difficulty;
  count: number;
  /** The final level of every ladder: more questions, and typing the answer where the quiz allows it. */
  master: boolean;
}

/** `best` is the best share of correct answers; `ms` the fastest time of a passed attempt (a statistic only). */
export interface LevelResult {
  best: number; stars: number; plays: number; ts: number; ms?: number;
  /** Fastest time of an attempt with the best score: breaks ties between friends with the same score. */
  bestMs?: number;
  /** Trail of the best attempt (lib/ghost), raced by friends as a ghost. */
  ghost?: string;
}

export const LEVEL_COUNT = 10;
export const PASS = 0.6;

/**
 * From the best-known countries to all of them: every level adds less familiar countries, more answer options and
 * look-alike distractors (difficulty), and the last level asks to type the answer.
 */
const LADDER: { region: RegionId; tier: Tier; pool?: number }[] = [
  { region: 'world', tier: 'beginner', pool: 20 },
  { region: 'europe', tier: 'beginner', pool: 20 },
  { region: 'world', tier: 'beginner', pool: 40 },
  { region: 'south-america', tier: 'medium' },
  { region: 'asia', tier: 'medium', pool: 25 },
  { region: 'africa', tier: 'medium', pool: 25 },
  { region: 'world', tier: 'advanced', pool: 90 },
  { region: 'europe', tier: 'advanced' },
  { region: 'world', tier: 'expert', pool: 150 },
  { region: 'world', tier: 'expert' },
];

export const LEVEL_MODES = (Object.keys(MODE_META) as QuizModeId[]).filter((m): m is LevelMode => m !== 'all-countries' && m !== 'learn');

export function levelsFor(mode: LevelMode): LevelDef[] {
  const base = MODE_META[mode].defaultCount || 10;
  return LADDER.map((step, i) => {
    const master = i === LADDER.length - 1;
    return {
      id: `${mode}:${i + 1}`, mode, n: i + 1, tier: step.tier, region: step.region, pool: step.pool, difficulty: step.tier, master,
      count: master ? Math.round(base * 1.5) : base,
    };
  });
}

export function levelById(id: string | undefined): LevelDef | null {
  if (!id) return null;
  const [mode, n] = id.split(':');
  if (!LEVEL_MODES.includes(mode as LevelMode)) return null;
  return levelsFor(mode as LevelMode)[Number(n) - 1] ?? null;
}

export function starsFor(score: number): number {
  return score >= 0.95 ? 3 : score >= 0.8 ? 2 : score >= PASS ? 1 : 0;
}

/** Level 1 is always open; every next level opens once the previous one has at least one star. */
export function levelUnlocked(levels: Record<string, LevelResult>, def: LevelDef): boolean {
  return def.n === 1 || (levels[`${def.mode}:${def.n - 1}`]?.stars ?? 0) > 0;
}

/** Quiz settings for a level. */
export function levelConfig(def: LevelDef): QuizConfig {
  const meta = MODE_META[def.mode];
  return {
    mode: def.mode, variant: meta.variants[0], region: def.region, difficulty: def.difficulty,
    // levels never have a time limit: you pass them with enough correct answers, the time is only a statistic
    gameMode: 'normal', count: def.count, timeLimit: 0,
    input: def.master && meta.input ? 'type' : 'auto', customIds: [], level: def.id, poolSize: def.pool,
    // the same questions on every attempt (and for every friend), see levelQuestions
    seed: `level:${def.id}`,
  };
}

export function modeStars(levels: Record<string, LevelResult>, mode: LevelMode): { stars: number; max: number; done: number } {
  let stars = 0, done = 0;
  for (let n = 1; n <= LEVEL_COUNT; n++) {
    const s = levels[`${mode}:${n}`]?.stars ?? 0;
    stars += s;
    if (s > 0) done++;
  }
  return { stars, max: LEVEL_COUNT * 3, done };
}

/** Best result of a level after a new attempt. */
export function nextLevelResult(cur: LevelResult | undefined, score: number, ts = Date.now(), ms?: number, trail?: string): LevelResult {
  const best = Math.max(cur?.best ?? 0, score);
  const r: LevelResult = { best, stars: Math.max(cur?.stars ?? 0, starsFor(score)), plays: (cur?.plays ?? 0) + 1, ts };
  const fastest = minMs(cur?.ms, ms && score >= PASS ? ms : undefined);
  if (fastest) r.ms = fastest;
  const bestMs = score > (cur?.best ?? -1) ? ms : score === cur?.best ? minMs(cur.bestMs, ms) : cur?.bestMs;
  if (bestMs) r.bestMs = bestMs;
  const ghost = pickGhost(cur?.ghost, trail);
  if (ghost) r.ghost = ghost;
  return r;
}
/** The better of two ghost trails. */
function pickGhost(a?: string, b?: string): string | undefined {
  if (!a || !b) return a || b || undefined;
  return betterTrail(decodeTrail(b), decodeTrail(a)) ? b : a;
}
const minMs = (a?: number, b?: number) => (a && b ? Math.min(a, b) : a || b || undefined);

/** Correct answers needed for a level (one star), and for two and three stars. */
export function levelNeeds(def: Pick<LevelDef, 'count'>): [number, number, number] {
  return [PASS, 0.8, 0.95].map((f) => Math.ceil(def.count * f - 1e-9)) as [number, number, number];
}
/** Score of a level attempt: the share of correct answers (partial credit does not count). */
export const levelScore = (correct: number, total: number) => (total > 0 ? correct / total : 0);

/** Merges level results from two devices: best score, most stars, most plays. */
export function mergeLevels(a: Record<string, LevelResult> = {}, b: Record<string, LevelResult> = {}): Record<string, LevelResult> {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const c = out[k];
    if (!c) { out[k] = v; continue; }
    const m: LevelResult = { best: Math.max(c.best, v.best), stars: Math.max(c.stars, v.stars), plays: Math.max(c.plays, v.plays), ts: Math.max(c.ts, v.ts) };
    const ms = minMs(c.ms, v.ms);
    if (ms) m.ms = ms;
    const bestMs = c.best === v.best ? minMs(c.bestMs, v.bestMs) : c.best > v.best ? c.bestMs : v.bestMs;
    if (bestMs) m.bestMs = bestMs;
    const ghost = pickGhost(c.ghost, v.ghost);
    if (ghost) m.ghost = ghost;
    out[k] = m;
  }
  return out;
}
