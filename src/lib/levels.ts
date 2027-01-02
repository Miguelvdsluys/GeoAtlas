/**
 * Levels: every quiz type has a ladder of twenty to forty levels that get harder (well-known countries first,
 * then the whole world; beginner up to expert). A level is passed with 60% (one star); 80% and 95% earn the second and third star.
 * Passing a level unlocks the next one.
 */
import { MODE_META, type QuizConfig, type QuizModeId, type RegionId } from './quiz/types';
import type { Difficulty } from './xp';
import { betterTrail, decodeTrail } from './ghost';

export type LevelMode = Exclude<QuizModeId, 'learn' | 'all-countries' | 'flag-minute'>;
export type Tier = 'beginner' | 'medium' | 'advanced' | 'expert';

export interface LevelDef {
  id: string; // `${mode}:${number}`: a fixed number, not the place in the ladder (see CLASSIC_LEVELS)
  mode: LevelMode;
  n: number; // place in the ladder as the player sees it, 1-based
  /**
   * Place in the order the ladder is written in (LADDER and the others). The questions of a level, and which subjects
   * it leaves to other levels, follow from this one, so showing the levels in another order never changes them.
   */
  step: number;
  tier: Tier;
  region: RegionId;
  /** Only the N best-known countries of the region; undefined = all. */
  pool?: number;
  difficulty: Difficulty;
  /** Way of asking (MODE_META variants); the first one unless the level has a theme. */
  variant: string;
  count: number;
  /** Only photos this well-known (1 = iconic … 5 = for experts), for the photo-pin ladder. */
  fame?: [from: number, to: number];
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

export const PASS = 0.6;

/**
 * Every ladder is built around the ten original levels. Those keep their id (`flags:1` … `flags:10`), and with it
 * their questions, everyone's stars and the friends' scores, but not their place: newer levels (id 11 and up) stand in
 * between. So the number in an id is NOT the place in the ladder; that is `LevelDef.n`.
 */
export const CLASSIC_LEVELS = 10;
/** Id number of the final "master" level of every ladder. */
export const MASTER_LEVEL = CLASSIC_LEVELS;
export const isMasterLevel = (id: string) => id.endsWith(`:${MASTER_LEVEL}`);
/** One of the ten original levels (see above), or one added later? */
export const isClassicLevel = (id: string) => Number(id.split(':')[1]) <= CLASSIC_LEVELS;

/**
 * Quizzes added after the levels document of friends (250 entries) was nearly full: all their levels share its one
 * packed entry, also the first ten (see socialLevels).
 */
const PACKED_MODES = new Set(['flag-type', 'flag-match', 'flag-color', 'flag-map', 'estimate', 'cities', 'photo-pin', 'regions', 'draw', 'history', 'old-flags']);
export const isPackedLevel = (id: string) => !isClassicLevel(id) || PACKED_MODES.has(id.split(':')[0]);

const TIERS: Tier[] = ['beginner', 'medium', 'advanced', 'expert'];
interface Step { id: number; region: RegionId; tier: Tier; pool?: number; variant?: string; fame?: [number, number] }
const S = (id: number, tier: Tier, region: RegionId, pool?: number): Step => ({ id, tier, region, pool });

/**
 * From the best-known countries to all of them. Three things only ever go up: the tier (more answer options and
 * look-alike distractors), the size of the pool per region, and with it how unfamiliar the countries are. The last
 * level asks to type the answer. New steps get a new id number; never renumber or reuse one, players hold results.
 */
const LADDER: Step[] = [
  S(1, 'beginner', 'world', 20),
  S(11, 'beginner', 'world', 30),
  S(12, 'beginner', 'europe', 15),
  S(2, 'beginner', 'europe', 20),
  S(13, 'beginner', 'asia', 12),
  S(14, 'beginner', 'world', 35),
  S(15, 'beginner', 'north-america', 12),
  S(16, 'beginner', 'africa', 15),
  S(3, 'beginner', 'world', 40),
  S(17, 'medium', 'world', 50),
  S(4, 'medium', 'south-america'),
  S(18, 'medium', 'europe', 30),
  S(19, 'medium', 'asia', 20),
  S(5, 'medium', 'asia', 25),
  S(20, 'medium', 'north-america', 16),
  S(21, 'medium', 'world', 70),
  S(6, 'medium', 'africa', 25),
  S(22, 'medium', 'asia', 35),
  S(23, 'medium', 'europe', 38),
  S(7, 'advanced', 'world', 90),
  S(24, 'advanced', 'north-america'),
  S(25, 'advanced', 'africa', 40),
  S(8, 'advanced', 'europe'),
  S(26, 'advanced', 'asia'),
  S(27, 'advanced', 'world', 120),
  S(9, 'expert', 'world', 150),
  S(28, 'expert', 'africa'),
  S(29, 'expert', 'oceania'),
  S(30, 'expert', 'world', 175),
  S(10, 'expert', 'world'),
];

/** Quizzes about land borders: North America has few of them and Oceania none, so other regions take those steps. */
const BORDER_STEPS: Record<number, Omit<Step, 'id' | 'tier'>> = {
  13: { region: 'asia', pool: 18 }, 15: { region: 'south-america' }, 20: { region: 'africa', pool: 20 }, 24: { region: 'world', pool: 100 }, 29: { region: 'asia' },
};
const BORDER_LADDER = LADDER.map((s) => ({ ...s, ...BORDER_STEPS[s.id] }));

/** Quizzes with a limited collection of photos or facts: fewer levels, so the same ones don't keep coming back. */
const SHORT_LADDER: Step[] = [
  S(1, 'beginner', 'world', 20),
  S(11, 'beginner', 'world', 30),
  S(2, 'beginner', 'europe', 20),
  S(12, 'beginner', 'asia', 20),
  S(3, 'beginner', 'world', 40),
  S(13, 'medium', 'europe', 30),
  S(4, 'medium', 'south-america'),
  S(14, 'medium', 'world', 60),
  S(5, 'medium', 'asia', 25),
  S(15, 'medium', 'north-america'),
  S(6, 'medium', 'africa', 25),
  S(16, 'medium', 'asia', 35),
  S(7, 'advanced', 'world', 90),
  S(17, 'advanced', 'asia'),
  S(8, 'advanced', 'europe'),
  S(18, 'advanced', 'world', 120),
  S(9, 'expert', 'world', 150),
  S(19, 'expert', 'africa'),
  S(20, 'expert', 'world', 175),
  S(10, 'expert', 'world'),
];

/**
 * "Waar is deze foto?": every step picks its photos by how well-known they are, from icons like the Eiffel Tower to
 * places only experts recognise, and takes turns between themes and parts of the world. All of these levels are newer
 * than the original ten, so they start at id 11 (which also lets them share one entry in the friends' document).
 */
const P = (id: number, tier: Tier, region: RegionId, from: number, to: number, variant = 'mixed'): Step => ({ id, tier, region, fame: [from, to], variant });
const PHOTO_LADDER: Step[] = [
  P(11, 'beginner', 'world', 1, 1),
  P(12, 'beginner', 'world', 1, 1, 'landmark'),
  P(13, 'beginner', 'europe', 1, 1),
  P(14, 'beginner', 'world', 1, 1, 'nature'),
  P(15, 'beginner', 'world', 1, 1),
  P(16, 'beginner', 'north-america', 1, 2),
  P(17, 'beginner', 'europe', 1, 2, 'cities'),
  P(18, 'beginner', 'asia', 1, 2),
  P(19, 'beginner', 'world', 1, 2, 'landmark'),
  P(20, 'beginner', 'africa', 1, 2),
  P(21, 'beginner', 'world', 1, 2, 'nature'),
  P(22, 'medium', 'world', 1, 2, 'cities'),
  P(23, 'medium', 'europe', 2, 3, 'landmark'),
  P(24, 'medium', 'oceania', 1, 3),
  P(25, 'medium', 'south-america', 1, 3),
  P(26, 'medium', 'asia', 2, 3, 'landmark'),
  P(27, 'medium', 'north-america', 2, 3, 'nature'),
  P(28, 'medium', 'world', 2, 3),
  P(29, 'medium', 'africa', 2, 3),
  P(30, 'medium', 'europe', 2, 3, 'nature'),
  P(31, 'medium', 'asia', 2, 3, 'cities'),
  P(32, 'medium', 'world', 2, 3, 'landmark'),
  P(33, 'medium', 'south-america', 2, 3),
  P(34, 'medium', 'world', 2, 3, 'nature'),
  P(35, 'advanced', 'oceania', 2, 4),
  P(36, 'advanced', 'world', 3, 4, 'cities'),
  P(37, 'advanced', 'europe', 3, 4),
  P(38, 'advanced', 'asia', 3, 4, 'nature'),
  P(39, 'advanced', 'north-america', 3, 4),
  P(40, 'advanced', 'africa', 3, 4),
  P(41, 'advanced', 'world', 3, 4, 'landmark'),
  P(42, 'advanced', 'south-america', 3, 4),
  P(43, 'advanced', 'world', 3, 4, 'nature'),
  P(44, 'expert', 'europe', 4, 5),
  P(45, 'expert', 'africa', 4, 5),
  P(46, 'expert', 'asia', 4, 5),
  P(47, 'expert', 'world', 4, 5, 'landmark'),
  P(48, 'expert', 'oceania', 4, 5),
  P(49, 'expert', 'world', 4, 5),
  P(10, 'expert', 'world', 3, 5),
];
/**
 * The flag games start harder than the other quizzes and reach the difficult answers sooner. Per game the part of the
 * world of every level, one letter each, from beginner to expert: already in the order they are shown, and chosen so
 * that on the same level the games (and the Vlaggenquiz) are in different parts of the world as much as possible.
 * That way there are enough flags to never repeat one in the next levels (lib/quiz/flagPlan deals them).
 */
const FLAG_REGIONS: Record<string, RegionId> = { w: 'world', e: 'europe', a: 'asia', f: 'africa' };
const FLAG_PLAN: Partial<Record<LevelMode, string>> = {
  'flag-type': 'weaff weaaafff weeaaafff eeaaafww',
  'flag-color': 'wweaf wweeeaaf wwweeeaff eaaaffww',
  'flag-map': 'wwwea wwwweeaa wwwweeeaa aaffwwww',
  // matching takes 25 to 30 flags at a time, more than one part of the world can give twice in a row
  'flag-match': 'wwwww wwwwwwww wwwwwwwww wwwwwwww',
};
const flagLadder = (mode: LevelMode, plan: string): Step[] => {
  const tiers = plan.split(' ').flatMap((part, t) => [...part].map((r) => ({ tier: TIERS[t], region: FLAG_REGIONS[r] })));
  return LADDER.map(({ id }, i): Step => {
    const { tier, region } = tiers[i];
    const pool = region === 'world'
      ? (i < 5 ? (mode === 'flag-match' ? 90 : 75) : i < 9 ? 90 : i < 13 ? 110 : i < 18 ? 140 : i < 22 ? 170 : undefined)
      : { beginner: 28, medium: 36, advanced: 42, expert: undefined }[tier];
    return { id, tier, region, pool };
  });
};
const ladderOf = (mode: LevelMode): Step[] =>
  FLAG_PLAN[mode] ? flagLadder(mode, FLAG_PLAN[mode]!) : mode === 'photo-pin' ? PHOTO_LADDER : mode === 'neighbors' || mode === 'border' || mode === 'hop' ? BORDER_LADDER
    : mode === 'landscape' || mode === 'skylines' || mode === 'culture' ? SHORT_LADDER : LADDER;

/**
 * Other ways of asking, used in turn by the newer levels so a long ladder stays varied: the simple ones on the easy
 * levels, the harder ones (turned shapes, pointing at a capital, density) from medium on. `world` lists themes that
 * only have enough to ask about when the whole world takes part.
 */
const VARIANTS: Partial<Record<LevelMode, { easy: string[]; hard: string[]; world?: string[] }>> = {
  capitals: { easy: ['country-of', 'capital-of'], hard: ['click', 'country-of', 'capital-of'] },
  flags: { easy: ['country-to-flag', 'flag-to-country'], hard: ['country-to-flag', 'flag-to-country'] },
  silhouettes: { easy: ['normal'], hard: ['rotated', 'normal'] },
  pinpoint: { easy: ['capitals', 'cities'], hard: ['mixed', 'cities', 'capitals'] },
  'higher-lower': { easy: ['area', 'population'], hard: ['mixed', 'density', 'elevation', 'population', 'area'] },
  ranking: { easy: ['area', 'population'], hard: ['mixed', 'latitude', 'density', 'elevation'] },
  trivia: { easy: ['language', 'mixed'], hard: ['currency', 'mixed', 'language'], world: ['language', 'currency', 'mixed', 'largest-city', 'independence'] },
  estimate: { easy: ['population', 'mixed'], hard: ['distance', 'mixed', 'area', 'elevation', 'density', 'population'], world: ['records', 'population', 'distance', 'years', 'elevation', 'rivers', 'area', 'mixed'] },
  physical: { easy: ['mixed'], hard: ['mixed'], world: ['mountains', 'seas', 'islands', 'rivers', 'lakes', 'mixed'] },
  culture: { easy: ['mixed'], hard: ['mixed'], world: ['food', 'festivals', 'customs', 'mixed'] },
  skylines: { easy: ['country', 'city'], hard: ['city', 'country'] },
  cities: { easy: ['city-guess', 'mixed'], hard: ['mixed', 'city-guess', 'city-numbers'], world: ['mixed', 'city-guess', 'city-numbers', 'city-country', 'city-distance'] },
};

export const LEVEL_MODES = (Object.keys(MODE_META) as QuizModeId[]).filter((m): m is LevelMode => m !== 'all-countries' && m !== 'learn' && m !== 'flag-minute');

/** Order of the parts of the world within a difficulty. */
const REGION_ORDER: RegionId[] = ['world', 'europe', 'asia', 'africa', 'north-america', 'south-america', 'oceania'];
/**
 * Within a difficulty the levels of the same part of the world stand together, each from easy to hard. The whole world
 * comes first, but last for experts: every ladder starts with the best-known countries and ends with the master level.
 */
const regionPlace = (d: LevelDef) => (d.region === 'world' && d.tier === 'expert' ? REGION_ORDER.length : REGION_ORDER.indexOf(d.region));

const ladders = new Map<LevelMode, LevelDef[]>();
/** The levels of a quiz in the order you play them. */
export function levelsFor(mode: LevelMode): LevelDef[] {
  const known = ladders.get(mode);
  if (known) return known;
  const base = MODE_META[mode].defaultCount || 10;
  const themes = VARIANTS[mode];
  const turn = { easy: 0, hard: 0, world: 0 };
  const defs = ladderOf(mode).map((step, i): LevelDef => {
    const master = step.id === MASTER_LEVEL;
    let variant = MODE_META[mode].variants[0];
    if (step.variant) variant = step.variant;
    else if (step.id > CLASSIC_LEVELS && themes) {
      const kind = themes.world && step.region === 'world' ? 'world' : step.tier === 'beginner' ? 'easy' : 'hard';
      const list = themes[kind]!;
      variant = list[turn[kind]++ % list.length];
    }
    return {
      id: `${mode}:${step.id}`, mode, n: 0, step: i + 1, tier: step.tier, region: step.region, pool: step.pool, difficulty: step.tier, master, variant,
      ...(step.fame ? { fame: step.fame } : {}),
      count: master ? Math.round(base * 1.5) : base,
    };
  }).sort((a, b) => TIERS.indexOf(a.tier) - TIERS.indexOf(b.tier) || regionPlace(a) - regionPlace(b) || a.step - b.step);
  defs.forEach((d, i) => { d.n = i + 1; });
  ladders.set(mode, defs);
  return defs;
}
/** The levels in the order their questions are dealt out (LevelDef.step). */
export const levelsByStep = (mode: LevelMode): LevelDef[] => [...levelsFor(mode)].sort((a, b) => a.step - b.step);
export const TOTAL_LEVELS = LEVEL_MODES.reduce((n, m) => n + levelsFor(m).length, 0);

export function levelById(id: string | undefined): LevelDef | null {
  if (!id) return null;
  const mode = id.split(':')[0] as LevelMode;
  if (!LEVEL_MODES.includes(mode)) return null;
  return levelsFor(mode).find((d) => d.id === id) ?? null;
}

/**
 * The score for one, two and three stars. A drawing from memory never comes near 95%, so the levels of Teken het land
 * have their own steps (the same as the stars for one drawing).
 */
export const starSteps = (id?: string): [number, number, number] => (id?.startsWith('draw:') ? [0.4, 0.65, 0.85] : [PASS, 0.8, 0.95]);
export const starsFor = (score: number, id?: string): number => starSteps(id).filter((s) => score >= s).length;

/**
 * Level 1 is always open; every next level opens once the previous one has at least one star. A level you played
 * before, or that lies before one you passed, is open too: levels added in between never lock what you already had.
 */
export const levelUnlocked = (levels: Record<string, LevelResult>, def: LevelDef): boolean => unlockedIn(levelsFor(def.mode), levels, def);
interface Rung { id: string; n: number; tier: Tier }
/** The same for any ladder (also those of the games in lib/gameLevels). */
export const unlockedIn = (defs: Rung[], levels: Record<string, LevelResult>, def: Rung): boolean =>
  def.n === 1 || !!levels[def.id] || defs.slice(def.n - 2).some((d) => (levels[d.id]?.stars ?? 0) > 0);

/**
 * Where you are in a ladder: the first level without a star in the highest difficulty you passed a level of, or else
 * after it (or anywhere, once you are at the end). Undefined when every level has a star.
 */
export const currentLevel = (levels: Record<string, LevelResult>, mode: LevelMode): LevelDef | undefined => currentIn(levelsFor(mode), levels);
export function currentIn<D extends Rung>(defs: D[], levels: Record<string, LevelResult>): D | undefined {
  const reached = [...defs].reverse().find((d) => levels[d.id]?.stars)?.tier ?? defs[0].tier;
  const from = defs.findIndex((d) => d.tier === reached);
  return defs.find((d, i) => i >= from && !levels[d.id]?.stars) ?? defs.find((d) => !levels[d.id]?.stars);
}

/** The variant of a level when it differs from the way this quiz normally asks, to show with the level. */
export const levelTheme = (def: LevelDef): string | null => (def.variant === MODE_META[def.mode].variants[0] ? null : def.variant);

/** Quiz settings for a level. */
export function levelConfig(def: LevelDef): QuizConfig {
  const meta = MODE_META[def.mode];
  return {
    mode: def.mode, variant: def.variant, region: def.region, difficulty: def.difficulty,
    // levels never have a time limit: you pass them with enough correct answers, the time is only a statistic
    gameMode: 'normal', count: def.count, timeLimit: 0,
    input: def.master && meta.input ? 'type' : 'auto', customIds: [], level: def.id, poolSize: def.pool,
    // the same questions on every attempt (and for every friend), see levelQuestions
    seed: `level:${def.id}`,
  };
}

export function modeStars(levels: Record<string, LevelResult>, mode: LevelMode): { stars: number; max: number; done: number; total: number } {
  return ladderStars(levelsFor(mode), levels);
}
export function ladderStars(defs: Rung[], levels: Record<string, LevelResult>): { stars: number; max: number; done: number; total: number } {
  let stars = 0, done = 0;
  for (const d of defs) {
    const s = levels[d.id]?.stars ?? 0;
    stars += s;
    if (s > 0) done++;
  }
  return { stars, max: defs.length * 3, done, total: defs.length };
}

/** Best result of a level after a new attempt. */
export function nextLevelResult(cur: LevelResult | undefined, score: number, ts = Date.now(), ms?: number, trail?: string, id?: string): LevelResult {
  const best = Math.max(cur?.best ?? 0, score);
  const r: LevelResult = { best, stars: Math.max(cur?.stars ?? 0, starsFor(score, id)), plays: (cur?.plays ?? 0) + 1, ts };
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
