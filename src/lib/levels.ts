/**
 * Levels: every quiz type has a ladder of ten levels that get harder (smaller continents first, then the whole
 * world; beginner up to expert). A level is passed with 60% (one star); 80% and 95% earn the second and third star.
 * Passing a level unlocks the next one.
 */
import { MODE_META, type QuizConfig, type QuizModeId, type RegionId } from './quiz/types';
import type { Difficulty } from './xp';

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

export interface LevelResult { best: number; stars: number; plays: number; ts: number }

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
    gameMode: def.mode === 'blitz' ? 'time-attack' : 'normal', count: def.count,
    timeLimit: def.mode === 'blitz' ? (def.master ? 90 : 60) : 90,
    input: def.master && meta.input ? 'type' : 'auto', customIds: [], level: def.id, poolSize: def.pool,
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
export function nextLevelResult(cur: LevelResult | undefined, score: number, ts = Date.now()): LevelResult {
  const best = Math.max(cur?.best ?? 0, score);
  return { best, stars: Math.max(cur?.stars ?? 0, starsFor(score)), plays: (cur?.plays ?? 0) + 1, ts };
}

/** Merges level results from two devices: best score, most stars, most plays. */
export function mergeLevels(a: Record<string, LevelResult> = {}, b: Record<string, LevelResult> = {}): Record<string, LevelResult> {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const c = out[k];
    out[k] = c ? { best: Math.max(c.best, v.best), stars: Math.max(c.stars, v.stars), plays: Math.max(c.plays, v.plays), ts: Math.max(c.ts, v.ts) } : v;
  }
  return out;
}
