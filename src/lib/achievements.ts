import type { AtlasData, Continent } from '@/data/types';
import type { ProgressData } from '@/state/progress';
import { countryMastery, itemKey, strength } from './srs';
import { JOURNEY } from './journey';
import { BOSSES, bossHeartsKey, bossesDefeated } from './bosses';
import { PUZZLE_REGIONS, puzzleRecordKey } from './puzzle';
import { leagueState, DIVISIONS } from './league';
import { eventsDone } from './events';
import { travelStats } from './travel';
import { LEVEL_MODES, LEVEL_COUNT } from './levels';

/** Badge tiers from easy to nearly impossible; 'diamond' badges are the rarest and shine. */
export type Tier = 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond';
/** Which part of the app a badge belongs to (filter on the achievements page). */
export type AchCategory = 'quiz' | 'streak' | 'knowledge' | 'levels' | 'bosses' | 'puzzle' | 'detective' | 'hotcold' | 'party' | 'social' | 'travel' | 'league' | 'events' | 'collector';
export interface Achievement {
  id: string;
  icon: string;
  tier: Tier;
  cat: AchCategory;
  /** Secret badges hide their description until you earn them. */
  secret?: boolean;
  check: (p: ProgressData, atlas: AtlasData) => number; // progress 0..1 (1 = unlocked)
}
type Def = Omit<Achievement, 'cat'>;
const group = (cat: AchCategory, list: Def[]): Achievement[] => list.map((a) => ({ ...a, cat }));

const ratio = (a: number, b: number) => (b <= 0 ? 0 : Math.min(1, a / b));

function continentMastered(cont: Continent) {
  return (p: ProgressData, atlas: AtlasData) => {
    const cs = atlas.playable.filter((c) => c.continent === cont);
    return ratio(cs.filter((c) => countryMastery(p.items, c.id).level >= 3).length, cs.length);
  };
}
function skillAll(skill: 'flag' | 'cap' | 'shape') {
  return (p: ProgressData, atlas: AtlasData) => {
    const cs = atlas.playable;
    return ratio(cs.filter((c) => { const s = p.items[itemKey(skill, c.id)]; return s && s.n >= 2 && strength(s) >= 0.6; }).length, cs.length);
  };
}
export const passportCount = (p: ProgressData, atlas: AtlasData) => atlas.playable.filter((c) => countryMastery(p.items, c.id).level >= 3).length;

const counter = (key: string, n: number) => (p: ProgressData) => ratio(p.counters[key] || 0, n);
const record = (key: string, n: number) => (p: ProgressData) => ratio(p.records[key]?.value ?? 0, n);
const nameAllBest = (p: ProgressData) => Math.max(0, ...Object.entries(p.records).filter(([k]) => k.startsWith('all:')).map(([, v]) => v.value));
const levelStars = (p: ProgressData) => Object.values(p.levels ?? {}).reduce((a, r) => a + r.stars, 0);
const masters = (p: ProgressData) => Object.entries(p.levels ?? {}).filter(([id, r]) => id.endsWith(`:${LEVEL_COUNT}`) && r.stars >= 3).length;
const nightQuizzes = (p: ProgressData) => Math.max(p.counters['quiz:night'] || 0, p.quizzes.filter((q) => { const h = new Date(q.ts).getHours(); return h >= 23 || h < 4; }).length);
const earlyQuizzes = (p: ProgressData) => Math.max(p.counters['quiz:early'] || 0, p.quizzes.filter((q) => { const h = new Date(q.ts).getHours(); return h >= 5 && h < 7; }).length);
/** Every world puzzle region without names, with three stars. */
const puzzleShapeStars = (p: ProgressData) => PUZZLE_REGIONS.filter((r) => (p.records[`${puzzleRecordKey(r, false)}:stars`]?.value ?? 0) >= 3).length;
/** The best (lowest) time for a puzzle record, as progress towards a target time. */
const puzzleTime = (key: string, ms: number) => (p: ProgressData) => { const v = p.records[key]?.value; return v ? Math.min(1, ms / v) : 0; };
/** A week in the diamond division in which you also reached its XP target. */
const diamondWeek = (p: ProgressData) => {
  const st = leagueState(p.activity);
  const top = DIVISIONS.length - 1;
  const hit = st.history.some((w) => w.division === top && w.xp >= DIVISIONS[top].target) || (st.division === top && st.weekXp >= st.target);
  return hit ? 1 : st.best >= top ? 0.75 : st.best / top * 0.75;
};
export const TOTAL_LEVEL_STARS = LEVEL_MODES.length * LEVEL_COUNT * 3;

const BASE_CAT: Record<string, AchCategory> = {
  'streak-3': 'streak', 'streak-7': 'streak', 'streak-30': 'streak', 'daily-7': 'streak',
  'european-explorer': 'knowledge', 'asian-explorer': 'knowledge', 'african-explorer': 'knowledge', 'americas-explorer': 'knowledge', 'oceania-explorer': 'knowledge',
  'flag-master': 'knowledge', 'capital-expert': 'knowledge', 'around-the-world': 'knowledge', 'passport-50': 'knowledge', 'journey-complete': 'knowledge',
};

const BASE: Achievement[] = ([
  { id: 'first-quiz', icon: 'Sparkles', tier: 'bronze', check: (p) => ratio(p.counters.quizzes || 0, 1) },
  { id: 'perfect-round', icon: 'Target', tier: 'silver', check: (p) => ratio(p.counters.perfect || 0, 1) },
  { id: 'streak-3', icon: 'Flame', tier: 'bronze', check: (p) => ratio(p.streak.best, 3) },
  { id: 'streak-7', icon: 'Flame', tier: 'silver', check: (p) => ratio(p.streak.best, 7) },
  { id: 'streak-30', icon: 'Flame', tier: 'gold', check: (p) => ratio(p.streak.best, 30) },
  { id: 'european-explorer', icon: 'Compass', tier: 'gold', check: continentMastered('europe') },
  { id: 'asian-explorer', icon: 'Compass', tier: 'gold', check: continentMastered('asia') },
  { id: 'african-explorer', icon: 'Compass', tier: 'gold', check: continentMastered('africa') },
  { id: 'americas-explorer', icon: 'Compass', tier: 'gold', check: (p, a) => (continentMastered('north-america')(p, a) + continentMastered('south-america')(p, a)) / 2 },
  { id: 'oceania-explorer', icon: 'Compass', tier: 'gold', check: continentMastered('oceania') },
  { id: 'flag-master', icon: 'Flag', tier: 'platinum', check: skillAll('flag') },
  { id: 'capital-expert', icon: 'Landmark', tier: 'platinum', check: skillAll('cap') },
  { id: 'border-specialist', icon: 'Route', tier: 'gold', check: (p) => ratio(p.counters['border:done'] || 0, 25) },
  { id: 'around-the-world', icon: 'Globe2', tier: 'gold', check: (p, a) => ratio(a.playable.filter((c) => ['loc', 'cap', 'flag', 'shape', 'nb', 'fact'].some((s) => (p.items[`${s}:${c.id}`]?.n ?? 0) > 0)).length, a.playable.length) },
  { id: 'pinpoint-pro', icon: 'Crosshair', tier: 'silver', check: (p) => ratio(p.counters['pin:perfect'] || 0, 5) },
  { id: 'mystery-solver', icon: 'Search', tier: 'silver', check: (p) => ratio(p.counters['mystery:sharp'] || 0, 10) },
  { id: 'answer-streak-25', icon: 'Zap', tier: 'silver', check: (p) => ratio(p.records['answers:streak']?.value ?? 0, 25) },
  { id: 'name-100', icon: 'Keyboard', tier: 'gold', check: (p) => ratio(Math.max(0, ...Object.entries(p.records).filter(([k]) => k.startsWith('all:')).map(([, v]) => v.value)), 100) },
  { id: 'daily-7', icon: 'CalendarCheck', tier: 'silver', check: (p) => ratio(Object.keys(p.daily).length, 7) },
  { id: 'quizzes-50', icon: 'Trophy', tier: 'silver', check: (p) => ratio(p.counters.quizzes || 0, 50) },
  { id: 'xp-1000', icon: 'Star', tier: 'bronze', check: (p) => ratio(p.xp, 1000) },
  { id: 'xp-10000', icon: 'Star', tier: 'gold', check: (p) => ratio(p.xp, 10000) },
  { id: 'passport-50', icon: 'Stamp', tier: 'gold', check: (p, a) => ratio(passportCount(p, a), 50) },
  { id: 'shape-shifter', icon: 'RotateCw', tier: 'silver', check: (p) => ratio(p.counters['rotated:correct'] || 0, 20) },
  { id: 'journey-complete', icon: 'Map', tier: 'platinum', check: (p) => ratio(JOURNEY.flatMap((c) => c.stages).filter((s) => p.journey[s.id]?.done).length, JOURNEY.flatMap((c) => c.stages).length) },
] as Def[]).map((a) => ({ ...a, cat: BASE_CAT[a.id] ?? 'quiz' }));

/** New badges for every mode, from a first try to (nearly) impossible. */
const MORE: Achievement[] = [
  ...group('quiz', [
    { id: 'quizzes-250', icon: 'Trophy', tier: 'gold', check: counter('quizzes', 250) },
    { id: 'quizzes-1000', icon: 'Trophy', tier: 'diamond', check: counter('quizzes', 1000) },
    { id: 'perfect-25', icon: 'Target', tier: 'gold', check: counter('perfect', 25) },
    { id: 'perfect-100', icon: 'Target', tier: 'platinum', check: counter('perfect', 100) },
    { id: 'answer-streak-50', icon: 'Zap', tier: 'gold', check: record('answers:streak', 50) },
    { id: 'answer-streak-100', icon: 'Zap', tier: 'diamond', check: record('answers:streak', 100) },
    { id: 'all-modes', icon: 'Brain', tier: 'gold', check: (p) => ratio(LEVEL_MODES.filter((m) => (p.counters[`mode:${m}`] || 0) > 0).length, LEVEL_MODES.length) },
    { id: 'name-197', icon: 'Keyboard', tier: 'diamond', check: (p, a) => ratio(nameAllBest(p), a.playable.length) },
    { id: 'night-owl', icon: 'Moon', tier: 'silver', check: (p) => ratio(nightQuizzes(p), 10) },
    { id: 'early-bird', icon: 'Sunrise', tier: 'silver', check: (p) => ratio(earlyQuizzes(p), 10) },
    { id: 'xp-50000', icon: 'Star', tier: 'platinum', check: (p) => ratio(p.xp, 50000) },
    { id: 'xp-250000', icon: 'Atom', tier: 'diamond', check: (p) => ratio(p.xp, 250000) },
  ]),
  ...group('streak', [
    { id: 'freezer', icon: 'Snowflake', tier: 'bronze', check: (p) => ratio(p.streak.frozen?.length ?? 0, 1) },
    { id: 'streak-100', icon: 'Flame', tier: 'platinum', check: (p) => ratio(p.streak.best, 100) },
    { id: 'streak-365', icon: 'Infinity', tier: 'diamond', check: (p) => ratio(p.streak.best, 365) },
    { id: 'daily-30', icon: 'CalendarCheck', tier: 'gold', check: (p) => ratio(Object.keys(p.daily).length, 30) },
    { id: 'daily-100', icon: 'CalendarRange', tier: 'platinum', check: (p) => ratio(Object.keys(p.daily).length, 100) },
    { id: 'daily-365', icon: 'CalendarRange', tier: 'diamond', check: (p) => ratio(Object.keys(p.daily).length, 365) },
  ]),
  ...group('knowledge', [
    { id: 'shape-master', icon: 'Shapes', tier: 'platinum', check: skillAll('shape') },
    { id: 'passport-100', icon: 'Stamp', tier: 'platinum', check: (p, a) => ratio(passportCount(p, a), 100) },
    { id: 'passport-all', icon: 'Gem', tier: 'diamond', check: (p, a) => ratio(passportCount(p, a), a.playable.length) },
  ]),
  ...group('levels', [
    { id: 'stars-100', icon: 'Star', tier: 'gold', check: (p) => ratio(levelStars(p), 100) },
    { id: 'masters-5', icon: 'Crown', tier: 'platinum', check: (p) => ratio(masters(p), 5) },
    { id: 'stars-all', icon: 'Crown', tier: 'diamond', check: (p) => ratio(levelStars(p), TOTAL_LEVEL_STARS) },
  ]),
  ...group('bosses', [
    { id: 'boss-first', icon: 'Swords', tier: 'bronze', check: (p) => ratio(bossesDefeated(p.counters), 1) },
    { id: 'boss-flawless', icon: 'Shield', tier: 'gold', check: (p) => (BOSSES.some((b) => (p.records[bossHeartsKey(b.id)]?.value ?? 0) >= 3) ? 1 : 0) },
    { id: 'boss-all', icon: 'Skull', tier: 'platinum', check: (p) => ratio(bossesDefeated(p.counters), BOSSES.length) },
    { id: 'boss-untouchable', icon: 'ShieldCheck', tier: 'diamond', secret: true, check: (p) => ratio(BOSSES.filter((b) => (p.records[bossHeartsKey(b.id)]?.value ?? 0) >= 3).length, BOSSES.length) },
  ]),
  ...group('puzzle', [
    { id: 'puzzle-first', icon: 'Puzzle', tier: 'bronze', check: counter('puzzle:done', 1) },
    { id: 'puzzle-regions', icon: 'Puzzle', tier: 'silver', check: (p) => ratio(PUZZLE_REGIONS.filter((r) => (p.counters[`puzzle:${r}`] || 0) > 0).length, PUZZLE_REGIONS.length) },
    { id: 'puzzle-speed', icon: 'Timer', tier: 'gold', check: puzzleTime(puzzleRecordKey('europe', false), 180_000) },
    { id: 'puzzle-master', icon: 'Gem', tier: 'platinum', check: (p) => ratio(puzzleShapeStars(p), PUZZLE_REGIONS.length) },
    { id: 'puzzle-lightning', icon: 'Zap', tier: 'diamond', secret: true, check: puzzleTime(puzzleRecordKey('africa', false), 240_000) },
  ]),
  ...group('detective', [
    { id: 'detective-10', icon: 'Fingerprint', tier: 'bronze', check: counter('detective:stops', 10) },
    { id: 'detective-50', icon: 'Search', tier: 'gold', check: counter('detective:stops', 50) },
    { id: 'detective-master', icon: 'Glasses', tier: 'gold', check: record('detective:best', 400) },
    { id: 'detective-perfect', icon: 'Eye', tier: 'diamond', check: record('detective:best', 500) },
  ]),
  ...group('hotcold', [
    { id: 'hotcold-1', icon: 'Thermometer', tier: 'bronze', check: counter('hotcold:solved', 1) },
    { id: 'hotcold-25', icon: 'Thermometer', tier: 'silver', check: counter('hotcold:solved', 25) },
    { id: 'hotcold-quick', icon: 'Flame', tier: 'gold', check: counter('hotcold:quick', 10) },
    { id: 'hotcold-ace', icon: 'Sparkle', tier: 'diamond', secret: true, check: counter('hotcold:ace', 1) },
  ]),
  ...group('party', [
    { id: 'party-1', icon: 'PartyPopper', tier: 'bronze', check: counter('party:played', 1) },
    { id: 'party-25', icon: 'Dices', tier: 'gold', check: counter('party:played', 25) },
  ]),
  ...group('social', [
    { id: 'mp-first', icon: 'Gamepad2', tier: 'bronze', check: counter('mp:played', 1) },
    { id: 'mp-wins-10', icon: 'Medal', tier: 'gold', check: counter('mp:wins', 10) },
    { id: 'mp-podium-50', icon: 'Award', tier: 'platinum', check: counter('mp:podium', 50) },
    { id: 'mp-wins-50', icon: 'Crown', tier: 'diamond', check: counter('mp:wins', 50) },
    { id: 'coop-10', icon: 'Handshake', tier: 'silver', check: counter('mp:coop', 10) },
    { id: 'challenge-sent', icon: 'Swords', tier: 'bronze', check: counter('challenge:sent', 1) },
    { id: 'challenge-won-10', icon: 'Swords', tier: 'gold', check: counter('challenge:won', 10) },
  ]),
  ...group('travel', [
    { id: 'travel-10', icon: 'Plane', tier: 'bronze', check: (p, a) => ratio(travelStats(a, p.travel).been, 10) },
    { id: 'travel-25', icon: 'Luggage', tier: 'silver', check: (p, a) => ratio(travelStats(a, p.travel).been, 25) },
    { id: 'travel-50', icon: 'Ship', tier: 'gold', check: (p, a) => ratio(travelStats(a, p.travel).been, 50) },
    { id: 'travel-continents', icon: 'Earth', tier: 'platinum', check: (p, a) => ratio(travelStats(a, p.travel).continentCount, 6) },
    { id: 'travel-100', icon: 'Satellite', tier: 'diamond', check: (p, a) => ratio(travelStats(a, p.travel).been, 100) },
  ]),
  ...group('league', [
    { id: 'league-silver', icon: 'Medal', tier: 'bronze', check: (p) => ratio(leagueState(p.activity).best, 1) },
    { id: 'league-gold', icon: 'Medal', tier: 'silver', check: (p) => ratio(leagueState(p.activity).best, 2) },
    { id: 'league-diamond', icon: 'Gem', tier: 'platinum', check: (p) => ratio(leagueState(p.activity).best, DIVISIONS.length - 1) },
    { id: 'league-legend', icon: 'Gem', tier: 'diamond', check: diamondWeek },
  ]),
  ...group('events', [
    { id: 'events-1', icon: 'PartyPopper', tier: 'bronze', check: (p) => ratio(eventsDone(p.counters), 1) },
    { id: 'events-5', icon: 'Ticket', tier: 'gold', check: (p) => ratio(eventsDone(p.counters), 5) },
    { id: 'events-10', icon: 'Gift', tier: 'platinum', check: (p) => ratio(eventsDone(p.counters), 10) },
  ]),
];

/** Badges you earned, not counting the collector badges themselves. */
const collector = (n: number) => (p: ProgressData) => ratio(ACHIEVEMENTS.filter((a) => a.cat !== 'collector' && p.achievements[a.id]).length, n);

export const ACHIEVEMENTS: Achievement[] = [
  ...BASE,
  ...MORE,
  ...group('collector', [
    { id: 'badges-25', icon: 'BadgeCheck', tier: 'silver', check: collector(25) },
    { id: 'badges-50', icon: 'BadgeCheck', tier: 'gold', check: collector(50) },
  ]),
];
// The last badge needs every other one; it is added here so it can count the full list.
const OTHERS = ACHIEVEMENTS.length;
ACHIEVEMENTS.push({ id: 'completionist', icon: 'Crown', tier: 'diamond', cat: 'collector', secret: true, check: (p) => ratio(ACHIEVEMENTS.filter((a) => a.id !== 'completionist' && p.achievements[a.id]).length, OTHERS) });

/** Badges that are earned now but not yet unlocked (collector badges count the ones unlocked in the same go). */
export function newlyUnlocked(p: ProgressData, atlas: AtlasData): string[] {
  const out: string[] = [];
  let have = p.achievements;
  for (let round = 0; round < 3; round++) {
    const now = { ...p, achievements: have };
    const ids = ACHIEVEMENTS.filter((a) => !have[a.id] && (round === 0 || a.cat === 'collector') && a.check(now, atlas) >= 1).map((a) => a.id);
    if (!ids.length) break;
    out.push(...ids);
    have = { ...have, ...Object.fromEntries(ids.map((id) => [id, 1])) };
  }
  return out;
}
