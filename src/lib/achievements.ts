import type { AtlasData, Continent } from '@/data/types';
import type { ProgressData } from '@/state/progress';
import { countryMastery, itemKey, strength } from './srs';
import { JOURNEY } from './journey';
import { bossesDefeated } from './bosses';

export type Tier = 'bronze' | 'silver' | 'gold' | 'platinum' | 'mythic';
export interface Achievement {
  id: string;
  icon: string;
  tier: Tier;
  check: (p: ProgressData, atlas: AtlasData) => number; // progress 0..1 (1 = unlocked)
}

const ratio = (a: number, b: number) => (b <= 0 ? 0 : Math.min(1, a / b));

function continentMastered(cont: Continent) {
  return (p: ProgressData, atlas: AtlasData) => {
    const cs = atlas.playable.filter((c) => c.continent === cont);
    return ratio(cs.filter((c) => countryMastery(p.items, c.id).level >= 3).length, cs.length);
  };
}
function skillAll(skill: 'flag' | 'cap') {
  return (p: ProgressData, atlas: AtlasData) => {
    const cs = atlas.playable;
    return ratio(cs.filter((c) => { const s = p.items[itemKey(skill, c.id)]; return s && s.n >= 2 && strength(s) >= 0.6; }).length, cs.length);
  };
}
export const passportCount = (p: ProgressData, atlas: AtlasData) => atlas.playable.filter((c) => countryMastery(p.items, c.id).level >= 3).length;

const catalog: Achievement[] = [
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
  { id: 'master-of-masters', icon: 'Crown', tier: 'mythic', check: (p) => ratio(Object.entries(p.levels ?? {}).filter(([id, r]) => id.endsWith(':10') && r.stars >= 3).length, 10) },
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
];

const rarity: Tier[] = ['bronze', 'silver', 'gold', 'platinum', 'mythic'];
export const ACHIEVEMENTS = rarity.flatMap(tier => catalog.filter(a => a.tier === tier));

export function newlyUnlocked(p: ProgressData, atlas: AtlasData): string[] {
  return ACHIEVEMENTS.filter((a) => !p.achievements[a.id] && a.check(p, atlas) >= 1).map((a) => a.id);
}
