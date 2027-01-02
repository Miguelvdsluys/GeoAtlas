import type { AtlasData, Continent } from '@/data/types';
import type { ProgressData } from '@/state/progress';
import { countryMastery, itemKey, strength } from './srs';
import { JOURNEY } from './journey';
import { BOSSES, bossHeartsKey, bossesDefeated } from './bosses';
import { PUZZLE_REGIONS, puzzleRecordKey } from './puzzle';
import { leagueState, DIVISIONS } from './league';
import { eventsDone } from './events';
import { travelStats } from './travel';
import { LEVEL_MODES, TOTAL_LEVELS, isMasterLevel, levelsFor } from './levels';
import { ALL_OLD } from '@/data/oldFlags';
import { knownOldFlags } from './oldFlags';
import { TOTAL_GAME_LEVELS, gameLevels, gameStars } from './gameLevels';
import { PIN_POINTS, dagprikRuns, sum } from './dagprik';
import { PHOTO_CORRECT } from './photoPin';
import { isRealMixup, isSolved } from './mixups';
import { TRIP_BEST, TRIP_DAYS } from './worldTrip';
import { conquestWins } from './conquest';
import { REGION_COUNTRIES, REGION_GAMES, hasGame, perfectRegions, regionCountry, regionKey } from './regions';
import { preparedCountries } from './trips';
import { statesSolved } from './history';
import { LOST_STATES } from '@/data/history';
import { flagMinuteBest } from './flagGames';

/** Badge tiers from easy to nearly impossible; 'mythic' badges are the rarest and shine. */
export type Tier = 'bronze' | 'silver' | 'gold' | 'platinum' | 'mythic';
/** Which part of the app a badge belongs to (filter on the achievements page). */
export type AchCategory = 'quiz' | 'streak' | 'knowledge' | 'levels' | 'bosses' | 'puzzle' | 'detective' | 'hotcold' | 'party' | 'social' | 'travel' | 'league' | 'events' | 'trip' | 'conquest' | 'dagprik' | 'mixups' | 'cities' | 'photos' | 'estimate' | 'flags' | 'regions' | 'draw' | 'history' | 'prep' | 'collector';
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
const masters = (p: ProgressData) => Object.entries(p.levels ?? {}).filter(([id, r]) => isMasterLevel(id) && r.stars >= 3).length;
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
/** Different photos of "Waar is deze foto?" you placed correctly at least once. */
const photosPlaced = (n: number) => (p: ProgressData) => ratio(Object.entries(p.items).filter(([k, s]) => k.startsWith('pin:photo:') && s.hist.some((x) => x >= PHOTO_CORRECT)).length, n);
/** How many games of a country in "Provincies en staten" went without a mistake, out of the games it has. */
const regionGames = (id: string, games = REGION_GAMES) => (p: ProgressData) => {
  const list = games.filter((g) => hasGame(regionCountry(id)!, g));
  return ratio(list.filter((g) => (p.records[regionKey(id, g)]?.value ?? 0) >= 100).length, list.length);
};
/** Points per pin of every Dagprik you played. */
const dagpriks = (p: ProgressData) => Object.values(dagprikRuns(p));
const bestDagprik = (p: ProgressData) => Math.max(0, ...dagpriks(p).map(sum));
/** Pairs you used to mix up and have passed since. */
const pairsSolved = (p: ProgressData) => Object.entries(p.mixups ?? {}).filter(([k, m]) => isRealMixup(k, m) && isSolved(m)).length;
/** Home in at most this many days. */
const tripWithin = (days: number) => record(TRIP_BEST, TRIP_DAYS - days);
export const TOTAL_LEVEL_STARS = (TOTAL_LEVELS + TOTAL_GAME_LEVELS) * 3;

const BASE_CAT: Record<string, AchCategory> = {
  'arena-debut': 'social', 'duel-first': 'social', 'coop-10': 'social', 'duel-10': 'social', 'arena-250': 'social', 'duel-100': 'social', 'arena-50': 'social',
  'heat-50': 'hotcold', 'heat-250': 'hotcold', 'heat-seeker': 'hotcold', 'thermal-tracker': 'hotcold', 'absolute-zero': 'hotcold', 'daily-hunter': 'hotcold',
  'first-stamps': 'knowledge', 'passport-complete': 'knowledge', 'streak-365': 'streak', 'streak-100': 'streak', 'daily-100': 'streak',
  'stars-300': 'levels', 'master-of-masters': 'levels', 'boss-crown': 'bosses',
  'streak-3': 'streak', 'streak-7': 'streak', 'streak-30': 'streak', 'daily-7': 'streak',
  'european-explorer': 'knowledge', 'asian-explorer': 'knowledge', 'african-explorer': 'knowledge', 'americas-explorer': 'knowledge', 'oceania-explorer': 'knowledge',
  'flag-master': 'knowledge', 'capital-expert': 'knowledge', 'around-the-world': 'knowledge', 'passport-50': 'knowledge', 'journey-complete': 'knowledge',
};

const BASE: Achievement[] = ([
  { id: 'arena-debut', icon: 'Swords', tier: 'bronze', check: (p) => ratio(p.counters['mp:played'] || 0, 1) },
  { id: 'first-stamps', icon: 'Stamp', tier: 'bronze', check: (p, a) => ratio(passportCount(p, a) || 0, 5) },
  { id: 'spark', icon: 'Zap', tier: 'bronze', check: (p) => ratio(p.records['answers:streak']?.value || 0, 10) },
  { id: 'duel-first', icon: 'Thermometer', tier: 'silver', check: (p) => ratio(p.counters['mp:duelWins'] || 0, 1) },
  { id: 'coop-10', icon: 'Globe2', tier: 'silver', check: (p) => ratio(p.counters['mp:coop'] || 0, 10) },
  { id: 'heat-50', icon: 'Flame', tier: 'silver', check: (p) => ratio(p.counters['hc:solved'] || 0, 50) },
  { id: 'perfect-10', icon: 'Target', tier: 'gold', check: (p) => ratio(p.counters['perfect'] || 0, 10) },
  { id: 'duel-10', icon: 'Swords', tier: 'gold', check: (p) => ratio(p.counters['mp:duelWins'] || 0, 10) },
  { id: 'pin-25', icon: 'Crosshair', tier: 'gold', check: (p) => ratio(p.counters['pin:perfect'] || 0, 25) },
  { id: 'heat-250', icon: 'Thermometer', tier: 'platinum', check: (p) => ratio(p.counters['hc:solved'] || 0, 250) },
  { id: 'arena-250', icon: 'Trophy', tier: 'platinum', check: (p) => ratio(p.counters['mp:played'] || 0, 250) },
  { id: 'xp-50000', icon: 'Rocket', tier: 'platinum', check: (p) => ratio(p.xp || 0, 50000) },
  { id: 'duel-100', icon: 'Snowflake', tier: 'mythic', check: (p) => ratio(p.counters['mp:duelWins'] || 0, 100) },
  { id: 'perfect-500', icon: 'Crown', tier: 'mythic', check: (p) => ratio(p.counters['perfect'] || 0, 500) },
  { id: 'streak-365', icon: 'Flame', tier: 'mythic', check: (p) => ratio(p.streak.best || 0, 365) },
  { id: 'heat-seeker', icon: 'Thermometer', tier: 'bronze', check: (p) => ratio(p.counters['hc:solved'] || 0, 10) },
  { id: 'thermal-tracker', icon: 'Flame', tier: 'gold', check: (p) => ratio(p.counters['hc:sharp'] || 0, 25) },
  { id: 'absolute-zero', icon: 'Snowflake', tier: 'mythic', check: (p) => ratio(p.counters['hc:expert-round'] || 0, 10) },
  { id: 'daily-hunter', icon: 'Search', tier: 'gold', check: (p) => ratio(p.counters['hotcold:solved'] || 0, 30) },
  { id: 'streak-100', icon: 'Flame', tier: 'mythic', check: (p) => ratio(p.streak.best, 100) },
  { id: 'quizzes-250', icon: 'Trophy', tier: 'gold', check: (p) => ratio(p.counters.quizzes || 0, 250) },
  { id: 'quizzes-1000', icon: 'Crown', tier: 'mythic', check: (p) => ratio(p.counters.quizzes || 0, 1000) },
  { id: 'perfect-100', icon: 'Target', tier: 'platinum', check: (p) => ratio(p.counters.perfect || 0, 100) },
  { id: 'answer-streak-100', icon: 'Zap', tier: 'mythic', check: (p) => ratio(p.records['answers:streak']?.value ?? 0, 100) },
  { id: 'daily-100', icon: 'CalendarCheck', tier: 'platinum', check: (p) => ratio(Object.keys(p.daily).length, 100) },
  { id: 'xp-100000', icon: 'Rocket', tier: 'mythic', check: (p) => ratio(p.xp, 100000) },
  { id: 'passport-complete', icon: 'Globe2', tier: 'mythic', check: (p, a) => ratio(passportCount(p, a), a.playable.length) },
  { id: 'stars-300', icon: 'Star', tier: 'platinum', check: (p) => ratio(Object.values(p.levels ?? {}).reduce((n, r) => n + r.stars, 0), 300) },
  { id: 'master-of-masters', icon: 'Crown', tier: 'mythic', check: (p) => ratio(Object.entries(p.levels ?? {}).filter(([id, r]) => isMasterLevel(id) && r.stars >= 3).length, 10) },
  { id: 'arena-50', icon: 'Swords', tier: 'platinum', check: (p) => ratio(p.counters['mp:wins'] || 0, 50) },
  { id: 'boss-crown', icon: 'Swords', tier: 'mythic', check: (p) => ratio(bossesDefeated(p.counters), 7) },
  { id: 'pinpoint-100', icon: 'Crosshair', tier: 'platinum', check: (p) => ratio(p.counters['pin:perfect'] || 0, 100) },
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
    { id: 'perfect-25', icon: 'Target', tier: 'gold', check: counter('perfect', 25) },
    { id: 'answer-streak-50', icon: 'Zap', tier: 'gold', check: record('answers:streak', 50) },
    { id: 'all-modes', icon: 'Brain', tier: 'gold', check: (p) => ratio(LEVEL_MODES.filter((m) => (p.counters[`mode:${m}`] || 0) > 0).length, LEVEL_MODES.length) },
    { id: 'name-197', icon: 'Keyboard', tier: 'mythic', check: (p, a) => ratio(nameAllBest(p), a.playable.length) },
    { id: 'night-owl', icon: 'Moon', tier: 'silver', check: (p) => ratio(nightQuizzes(p), 10) },
    { id: 'early-bird', icon: 'Sunrise', tier: 'silver', check: (p) => ratio(earlyQuizzes(p), 10) },
    { id: 'xp-250000', icon: 'Atom', tier: 'mythic', check: (p) => ratio(p.xp, 250000) },
  ]),
  ...group('streak', [
    { id: 'freezer', icon: 'Snowflake', tier: 'bronze', check: (p) => ratio(p.streak.frozen?.length ?? 0, 1) },
    { id: 'daily-30', icon: 'CalendarCheck', tier: 'gold', check: (p) => ratio(Object.keys(p.daily).length, 30) },
    { id: 'daily-365', icon: 'CalendarRange', tier: 'mythic', check: (p) => ratio(Object.keys(p.daily).length, 365) },
  ]),
  ...group('knowledge', [
    { id: 'shape-master', icon: 'Shapes', tier: 'platinum', check: skillAll('shape') },
    { id: 'passport-100', icon: 'Stamp', tier: 'platinum', check: (p, a) => ratio(passportCount(p, a), 100) },
  ]),
  ...group('levels', [
    { id: 'stars-100', icon: 'Star', tier: 'gold', check: (p) => ratio(levelStars(p), 100) },
    { id: 'masters-5', icon: 'Crown', tier: 'platinum', check: (p) => ratio(masters(p), 5) },
    { id: 'stars-all', icon: 'Crown', tier: 'mythic', check: (p) => ratio(levelStars(p), TOTAL_LEVEL_STARS) },
  ]),
  ...group('bosses', [
    { id: 'boss-first', icon: 'Swords', tier: 'bronze', check: (p) => ratio(bossesDefeated(p.counters), 1) },
    { id: 'boss-flawless', icon: 'Shield', tier: 'gold', check: (p) => (BOSSES.some((b) => (p.records[bossHeartsKey(b.id)]?.value ?? 0) >= 3) ? 1 : 0) },
    { id: 'boss-untouchable', icon: 'ShieldCheck', tier: 'mythic', secret: true, check: (p) => ratio(BOSSES.filter((b) => (p.records[bossHeartsKey(b.id)]?.value ?? 0) >= 3).length, BOSSES.length) },
  ]),
  ...group('puzzle', [
    { id: 'puzzle-first', icon: 'Puzzle', tier: 'bronze', check: counter('puzzle:done', 1) },
    { id: 'puzzle-regions', icon: 'Puzzle', tier: 'silver', check: (p) => ratio(PUZZLE_REGIONS.filter((r) => (p.counters[`puzzle:${r}`] || 0) > 0).length, PUZZLE_REGIONS.length) },
    { id: 'puzzle-speed', icon: 'Timer', tier: 'gold', check: puzzleTime(puzzleRecordKey('europe', false), 180_000) },
    { id: 'puzzle-master', icon: 'Gem', tier: 'platinum', check: (p) => ratio(puzzleShapeStars(p), PUZZLE_REGIONS.length) },
    { id: 'puzzle-lightning', icon: 'Zap', tier: 'mythic', secret: true, check: puzzleTime(puzzleRecordKey('africa', false), 240_000) },
    { id: 'hop-first', icon: 'Route', tier: 'bronze', check: counter('hop:solved', 1) },
    { id: 'hop-25', icon: 'Route', tier: 'silver', check: counter('hop:solved', 25) },
    { id: 'hop-perfect-10', icon: 'Crosshair', tier: 'gold', check: counter('hop:perfect', 10) },
    { id: 'line-walker', icon: 'Globe2', tier: 'silver', check: counter('lines:perfect', 1) },
    { id: 'line-all', icon: 'Earth', tier: 'gold', check: (p) => ratio(['equator', 'prime', 'cancer', 'capricorn', 'arctic'].filter((l) => (p.records[`lines:${l}`]?.value ?? 0) >= 100).length, 5) },
    { id: 'clock-perfect', icon: 'Sunrise', tier: 'silver', check: counter('clock:perfect', 1) },
  ]),
  ...group('detective', [
    { id: 'detective-10', icon: 'Fingerprint', tier: 'bronze', check: counter('detective:stops', 10) },
    { id: 'detective-50', icon: 'Search', tier: 'gold', check: counter('detective:stops', 50) },
    { id: 'detective-master', icon: 'Glasses', tier: 'gold', check: record('detective:best', 400) },
    { id: 'detective-perfect', icon: 'Eye', tier: 'mythic', check: record('detective:best', 500) },
  ]),
  ...group('hotcold', [
    { id: 'hotcold-1', icon: 'Thermometer', tier: 'bronze', check: counter('hotcold:solved', 1) },
    { id: 'hotcold-25', icon: 'Thermometer', tier: 'silver', check: counter('hotcold:solved', 25) },
    { id: 'hotcold-quick', icon: 'Flame', tier: 'gold', check: counter('hotcold:quick', 10) },
    { id: 'hotcold-ace', icon: 'Sparkle', tier: 'mythic', secret: true, check: counter('hotcold:ace', 1) },
  ]),
  ...group('party', [
    { id: 'party-1', icon: 'PartyPopper', tier: 'bronze', check: counter('party:played', 1) },
    { id: 'party-25', icon: 'Dices', tier: 'gold', check: counter('party:played', 25) },
  ]),
  ...group('social', [
    { id: 'mp-wins-10', icon: 'Medal', tier: 'gold', check: counter('mp:wins', 10) },
    { id: 'mp-podium-50', icon: 'Award', tier: 'platinum', check: counter('mp:podium', 50) },
    { id: 'challenge-sent', icon: 'Swords', tier: 'bronze', check: counter('challenge:sent', 1) },
    { id: 'challenge-won-10', icon: 'Swords', tier: 'gold', check: counter('challenge:won', 10) },
    { id: 'ghost-first', icon: 'Ghost', tier: 'bronze', check: counter('ghost:won', 1) },
    { id: 'ghost-25', icon: 'Ghost', tier: 'gold', check: counter('ghost:won', 25) },
  ]),
  ...group('travel', [
    { id: 'travel-10', icon: 'Plane', tier: 'bronze', check: (p, a) => ratio(travelStats(a, p.travel).been, 10) },
    { id: 'travel-25', icon: 'Luggage', tier: 'silver', check: (p, a) => ratio(travelStats(a, p.travel).been, 25) },
    { id: 'travel-50', icon: 'Ship', tier: 'gold', check: (p, a) => ratio(travelStats(a, p.travel).been, 50) },
    { id: 'travel-continents', icon: 'Earth', tier: 'platinum', check: (p, a) => ratio(travelStats(a, p.travel).continentCount, 6) },
    { id: 'travel-100', icon: 'Satellite', tier: 'mythic', check: (p, a) => ratio(travelStats(a, p.travel).been, 100) },
  ]),
  ...group('league', [
    { id: 'league-silver', icon: 'Medal', tier: 'bronze', check: (p) => ratio(leagueState(p.activity).best, 1) },
    { id: 'league-gold', icon: 'Medal', tier: 'silver', check: (p) => ratio(leagueState(p.activity).best, 2) },
    { id: 'league-diamond', icon: 'Gem', tier: 'platinum', check: (p) => ratio(leagueState(p.activity).best, DIVISIONS.length - 1) },
    { id: 'league-legend', icon: 'Gem', tier: 'mythic', check: diamondWeek },
  ]),
  ...group('events', [
    { id: 'events-1', icon: 'PartyPopper', tier: 'bronze', check: (p) => ratio(eventsDone(p.counters), 1) },
    { id: 'events-5', icon: 'Ticket', tier: 'gold', check: (p) => ratio(eventsDone(p.counters), 5) },
    { id: 'events-10', icon: 'Gift', tier: 'platinum', check: (p) => ratio(eventsDone(p.counters), 10) },
  ]),
  // Not for a first try: these games have no "play once" badge on purpose.
  ...group('trip', [
    { id: 'trip-won-5', icon: 'Luggage', tier: 'silver', check: counter('trip80:won', 5) },
    { id: 'trip-flawless-3', icon: 'Compass', tier: 'gold', check: counter('trip80:flawless', 3) },
    { id: 'trip-40-days', icon: 'Ship', tier: 'platinum', check: tripWithin(40) },
    // simulated: even without a single mistake most routes take longer than this
    { id: 'trip-35-days', icon: 'Rocket', tier: 'mythic', check: tripWithin(35) },
  ]),
  ...group('conquest', [
    { id: 'conquest-50', icon: 'Flag', tier: 'silver', check: counter('conquest:taken', 50) },
    { id: 'conquest-stolen-25', icon: 'Swords', tier: 'gold', check: counter('conquest:stolen', 25) },
    { id: 'conquest-win', icon: 'Trophy', tier: 'gold', check: (p) => ratio(conquestWins(p.counters), 1) },
    { id: 'conquest-250', icon: 'Castle', tier: 'platinum', check: counter('conquest:taken', 250) },
    { id: 'conquest-win-5', icon: 'Crown', tier: 'mythic', check: (p) => ratio(conquestWins(p.counters), 5) },
  ]),
  ...group('dagprik', [
    { id: 'dagprik-bullseye-10', icon: 'MapPin', tier: 'silver', check: (p) => ratio(dagpriks(p).reduce((n, pins) => n + pins.filter((x, i) => x >= PIN_POINTS[i]).length, 0), 10) },
    { id: 'dagprik-850', icon: 'Target', tier: 'gold', check: (p) => ratio(bestDagprik(p), 850) },
    { id: 'dagprik-last-3', icon: 'Telescope', tier: 'platinum', check: (p) => ratio(dagpriks(p).filter((pins) => pins[PIN_POINTS.length - 1] >= PIN_POINTS[PIN_POINTS.length - 1]).length, 3) },
    { id: 'dagprik-950', icon: 'Crosshair', tier: 'mythic', check: (p) => ratio(bestDagprik(p), 950) },
  ]),
  ...group('cities', [
    { id: 'cities-guessed-50', icon: 'MapPinned', tier: 'silver', check: counter('cities:guessed', 50) },
    { id: 'cities-sharp-30', icon: 'Ruler', tier: 'gold', check: counter('cities:sharp', 30) },
    { id: 'cities-guessed-400', icon: 'Building2', tier: 'platinum', check: counter('cities:guessed', 400) },
    { id: 'cities-levels-3', icon: 'MapPinned', tier: 'mythic', check: (p) => ratio(levelsFor('cities').filter((d) => (p.levels?.[d.id]?.stars ?? 0) >= 3).length, 25) },
  ]),
  ...group('mixups', [
    { id: 'mixups-10', icon: 'Lightbulb', tier: 'silver', check: (p) => ratio(pairsSolved(p), 10) },
    { id: 'mixups-perfect-25', icon: 'Eye', tier: 'gold', check: counter('mixups:perfect', 25) },
    { id: 'mixups-50', icon: 'Brain', tier: 'platinum', check: (p) => ratio(pairsSolved(p), 50) },
  ]),
  ...group('flags', [
    { id: 'flag-artist', icon: 'Flag', tier: 'silver', check: counter('flagdraw:perfect', 10) },
    { id: 'flag-painter-50', icon: 'Flag', tier: 'gold', check: counter('flagdraw:perfect', 50) },
    { id: 'flag-match-50', icon: 'Shuffle', tier: 'silver', check: counter('flagmatch:perfect', 50) },
    { id: 'flag-color-150', icon: 'Palette', tier: 'silver', check: counter('flagcolor:correct', 150) },
    { id: 'flag-map-250', icon: 'Map', tier: 'gold', check: counter('flagmap:correct', 250) },
    { id: 'flag-minute-20', icon: 'Timer', tier: 'platinum', check: (p) => ratio(flagMinuteBest(p), 20) },
    { id: 'flag-type-500', icon: 'Keyboard', tier: 'platinum', check: counter('flagtype:correct', 500) },
    { id: 'flag-type-master', icon: 'Flag', tier: 'mythic', check: (p) => ratio(p.levels?.['flag-type:10']?.stars ?? 0, 3) },
    { id: 'old-flags-25', icon: 'History', tier: 'silver', check: (p) => ratio(knownOldFlags(p.records), 25) },
    { id: 'old-flags-flawless', icon: 'History', tier: 'gold', check: counter('oldflags:flawless', 1) },
    { id: 'old-flags-all', icon: 'History', tier: 'platinum', check: (p) => ratio(knownOldFlags(p.records), ALL_OLD.length) },
    { id: 'old-flags-levels', icon: 'History', tier: 'mythic', check: (p) => ratio(gameStars(p.levels ?? {}, 'old-flags').stars, gameLevels('old-flags').length * 3) },
    { id: 'flag-minute-30', icon: 'Timer', tier: 'mythic', check: (p) => ratio(flagMinuteBest(p), 30) },
  ]),
  ...group('regions', [
    { id: 'regions-home', icon: 'Map', tier: 'silver', check: regionGames('NLD') },
    { id: 'regions-find-5', icon: 'MapPinned', tier: 'gold', check: (p) => ratio(perfectRegions(p.records, 'find'), 5) },
    { id: 'regions-usa', icon: 'MapPinned', tier: 'platinum', check: regionGames('USA', ['name']) },
    { id: 'regions-find-all', icon: 'Map', tier: 'mythic', check: (p) => ratio(perfectRegions(p.records, 'find'), REGION_COUNTRIES.length) },
  ]),
  ...group('draw', [
    { id: 'draw-great-10', icon: 'PencilLine', tier: 'silver', check: counter('draw:great', 10) },
    { id: 'draw-medium-80', icon: 'PencilLine', tier: 'gold', check: record('draw:best:medium', 80) },
    { id: 'draw-great-100', icon: 'PencilLine', tier: 'platinum', check: counter('draw:great', 100) },
    { id: 'draw-hard-85', icon: 'PencilLine', tier: 'mythic', check: record('draw:best:hard', 85) },
  ]),
  ...group('prep', [
    { id: 'prep-right-30', icon: 'TentTree', tier: 'silver', check: counter('prep:right', 30) },
    { id: 'prep-flawless-5', icon: 'TentTree', tier: 'gold', check: (p) => ratio(preparedCountries(p.records, 100), 5) },
    { id: 'prep-pass-20', icon: 'TentTree', tier: 'platinum', check: (p) => ratio(preparedCountries(p.records), 20) },
    { id: 'prep-flawless-50', icon: 'TentTree', tier: 'mythic', check: (p) => ratio(preparedCountries(p.records, 100), 50) },
  ]),
  ...group('history', [
    { id: 'history-names-50', icon: 'Hourglass', tier: 'silver', check: counter('history:names', 50) },
    { id: 'history-states-12', icon: 'Hourglass', tier: 'gold', check: (p) => ratio(statesSolved(p.records), 12) },
    { id: 'history-flawless-5', icon: 'Hourglass', tier: 'platinum', check: counter('history:flawless', 5) },
    { id: 'history-states-all', icon: 'Hourglass', tier: 'mythic', check: (p) => ratio(statesSolved(p.records), LOST_STATES.length) },
  ]),
  ...group('photos', [
    { id: 'photo-bullseye-25', icon: 'Camera', tier: 'silver', check: counter('photo:bullseye', 25) },
    { id: 'photo-places-150', icon: 'Binoculars', tier: 'gold', check: photosPlaced(150) },
    { id: 'photo-bullseye-250', icon: 'Aperture', tier: 'platinum', check: counter('photo:bullseye', 250) },
    { id: 'photo-places-450', icon: 'Images', tier: 'mythic', check: photosPlaced(450) },
  ]),
  ...group('estimate', [
    { id: 'estimate-close-50', icon: 'Ruler', tier: 'silver', check: counter('est:close', 50) },
    { id: 'estimate-exact-25', icon: 'Scale', tier: 'gold', check: counter('est:exact', 25) },
    { id: 'estimate-flawless-5', icon: 'Gauge', tier: 'platinum', check: counter('est:flawless', 5) },
    { id: 'estimate-expert', icon: 'SlidersHorizontal', tier: 'mythic', check: counter('est:expert', 1) },
  ]),
];

/** Badges you earned, not counting the collector badges themselves. */
const collector = (n: number) => (p: ProgressData) => ratio(ACHIEVEMENTS.filter((a) => a.cat !== 'collector' && p.achievements[a.id]).length, n);

/** All badges, from the most common tier to the rarest. */
const RARITY: Tier[] = ['bronze', 'silver', 'gold', 'platinum', 'mythic'];
export const ACHIEVEMENTS: Achievement[] = RARITY.flatMap((tier) => [
  ...BASE,
  ...MORE,
  ...group('collector', [
    { id: 'badges-25', icon: 'BadgeCheck', tier: 'silver', check: collector(25) },
    { id: 'badges-50', icon: 'BadgeCheck', tier: 'gold', check: collector(50) },
  ]),
].filter((a) => a.tier === tier));
// The last badge needs every other one; it is added here so it can count the full list.
const OTHERS = ACHIEVEMENTS.length;
ACHIEVEMENTS.push({ id: 'completionist', icon: 'Crown', tier: 'mythic', cat: 'collector', secret: true, check: (p) => ratio(ACHIEVEMENTS.filter((a) => a.id !== 'completionist' && p.achievements[a.id]).length, OTHERS) });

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
