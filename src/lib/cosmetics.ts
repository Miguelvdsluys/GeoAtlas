/**
 * Profile cosmetics: avatars, frames, banners, titles and up to three showcased badges. Everything except the
 * starters is earned by playing; the choice is stored in the progress (`look`) and shared with friends.
 */
import type { AtlasData } from '@/data/types';
import type { ProgressData } from '@/state/progress';
import { ACHIEVEMENTS, passportCount } from './achievements';
import { levelFromXp, RANKS } from './xp';
import { isMasterLevel } from './levels';
import { countryMastery } from './srs';
import { leagueState } from './league';
import { eventsDone } from './events';
import { bossesDefeated } from './bosses';
import { travelIds } from './travel';

export interface Look { avatar?: string; frame?: string; banner?: string; title?: string; badges?: string[] }
export type Kind = 'avatar' | 'frame' | 'banner' | 'title';

/** What it takes to unlock an item. */
export type Req =
  | { k: 'free' }
  | { k: 'level' | 'quizzes' | 'streak' | 'daily' | 'stars' | 'perfect' | 'passport' | 'badges' | 'masters' | 'night' | 'early' | 'mpPlayed' | 'mpWins' | 'league' | 'events' | 'bosses' | 'visited' | 'detective' | 'party' | 'puzzles' | 'coop'; n: number }
  | { k: 'ach'; id: string };

export interface Cosmetic { id: string; kind: Kind; req: Req; rarity: Rarity }
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';

/** Avatar icon (lucide name, see components/Icon) and its two background colours. */
export const AVATAR_STYLE: Record<string, { icon: string; from: string; to: string }> = {
  phoenix: { icon: 'Flame', from: '#ff9f43', to: '#9b145e' },
  dragon: { icon: 'Swords', from: '#8dfbe1', to: '#483082' },
  supernova: { icon: 'Sparkles', from: '#a274ff', to: '#080c32' },
  globe: { icon: 'Globe2', from: '#1f8a70', to: '#14405e' },
  compass: { icon: 'Compass', from: '#3b82a6', to: '#1e3a5f' },
  map: { icon: 'Map', from: '#c2955a', to: '#7a5530' },
  pin: { icon: 'MapPin', from: '#e0685a', to: '#8f2f3c' },
  plane: { icon: 'Plane', from: '#5aa9e6', to: '#28589c' },
  sailboat: { icon: 'Sailboat', from: '#2fb3c4', to: '#145a7a' },
  mountain: { icon: 'Mountain', from: '#7c8ea3', to: '#34465c' },
  tent: { icon: 'Tent', from: '#7cab5d', to: '#2f5d36' },
  palm: { icon: 'Palmtree', from: '#f2b05c', to: '#2f8f83' },
  castle: { icon: 'Castle', from: '#9b8bd1', to: '#46357f' },
  telescope: { icon: 'Telescope', from: '#4a5d9c', to: '#151e3f' },
  bird: { icon: 'Bird', from: '#f39a6b', to: '#b2473e' },
  rocket: { icon: 'Rocket', from: '#ef6f6c', to: '#5b2a86' },
  gamepad: { icon: 'Gamepad2', from: '#ff7a59', to: '#3d348b' },
  crown: { icon: 'Crown', from: '#f4d06f', to: '#b07a1f' },
  swords: { icon: 'Swords', from: '#ef6f6c', to: '#2a1e57' },
  puzzle: { icon: 'Puzzle', from: '#7cab5d', to: '#1f5f99' },
  dice: { icon: 'Dices', from: '#ffd166', to: '#ef476f' },
  ghost: { icon: 'Ghost', from: '#4a5d9c', to: '#0b1030' },
  sunrise: { icon: 'Sunrise', from: '#ffd27a', to: '#e0685a' },
  thermo: { icon: 'Thermometer', from: '#ff6b6b', to: '#2a5bd7' },
  fingerprint: { icon: 'Fingerprint', from: '#5b5b5b', to: '#141414' },
  handshake: { icon: 'Handshake', from: '#5ee7a0', to: '#1f6f8b' },
  ship: { icon: 'Ship', from: '#4fb3ff', to: '#123f5a' },
  satellite: { icon: 'Satellite', from: '#7a5cff', to: '#0b1030' },
  brain: { icon: 'Brain', from: '#f37bd0', to: '#5b2a86' },
  skull: { icon: 'Skull', from: '#ff2d55', to: '#1a0a12' },
  shield: { icon: 'ShieldCheck', from: '#e0f7ff', to: '#3a6ea5' },
  gem: { icon: 'Gem', from: '#7fd3ff', to: '#b48cff' },
  atom: { icon: 'Atom', from: '#00e5ff', to: '#3d348b' },
  eye: { icon: 'Eye', from: '#c9a227', to: '#141414' },
  infinity: { icon: 'Infinity', from: '#ff5f9e', to: '#4fb3ff' },
};

const C = (kind: Kind, id: string, rarity: Rarity, req: Req): Cosmetic => ({ id, kind, req, rarity });
const free: Req = { k: 'free' };

export const COSMETICS: Cosmetic[] = [
  C('avatar', 'phoenix', 'legendary', { k: 'ach', id: 'streak-100' }),
  C('avatar', 'dragon', 'legendary', { k: 'ach', id: 'boss-crown' }),
  C('avatar', 'supernova', 'legendary', { k: 'ach', id: 'xp-100000' }),
  C('frame', 'thermal', 'rare', { k: 'ach', id: 'heat-seeker' }),
  C('frame', 'inferno', 'epic', { k: 'ach', id: 'thermal-tracker' }),
  C('frame', 'absolute-zero', 'legendary', { k: 'ach', id: 'absolute-zero' }),
  C('frame', 'phoenix', 'legendary', { k: 'ach', id: 'streak-100' }),
  C('frame', 'eclipse', 'legendary', { k: 'ach', id: 'quizzes-1000' }),
  C('frame', 'storm', 'legendary', { k: 'ach', id: 'answer-streak-100' }),
  C('frame', 'sovereign', 'legendary', { k: 'ach', id: 'passport-complete' }),
  C('frame', 'celestial', 'legendary', { k: 'ach', id: 'master-of-masters' }),
  C('banner', 'nebula', 'legendary', { k: 'ach', id: 'xp-100000' }),
  C('banner', 'frozen-cosmos', 'legendary', { k: 'ach', id: 'absolute-zero' }),
  C('banner', 'royal-atlas', 'legendary', { k: 'ach', id: 'passport-complete' }),
  C('title', 'heat-seeker', 'rare', { k: 'ach', id: 'heat-seeker' }),
  C('title', 'absolute-zero', 'legendary', { k: 'ach', id: 'absolute-zero' }),
  C('title', 'phoenix', 'legendary', { k: 'ach', id: 'streak-100' }),
  C('title', 'sovereign', 'legendary', { k: 'ach', id: 'passport-complete' }),
  C('title', 'celestial', 'legendary', { k: 'ach', id: 'master-of-masters' }),
  C('title', 'arena-legend', 'legendary', { k: 'ach', id: 'arena-50' }),
  // avatars (flags of countries you mastered are added in avatarsFor)
  C('avatar', 'globe', 'common', free),
  C('avatar', 'compass', 'common', free),
  C('avatar', 'map', 'common', free),
  C('avatar', 'pin', 'common', { k: 'quizzes', n: 5 }),
  C('avatar', 'plane', 'common', { k: 'level', n: 5 }),
  C('avatar', 'sailboat', 'rare', { k: 'quizzes', n: 25 }),
  C('avatar', 'tent', 'rare', { k: 'streak', n: 7 }),
  C('avatar', 'mountain', 'rare', { k: 'level', n: 10 }),
  C('avatar', 'palm', 'rare', { k: 'ach', id: 'oceania-explorer' }),
  C('avatar', 'castle', 'epic', { k: 'ach', id: 'european-explorer' }),
  C('avatar', 'telescope', 'epic', { k: 'ach', id: 'mystery-solver' }),
  C('avatar', 'bird', 'epic', { k: 'daily', n: 30 }),
  C('avatar', 'rocket', 'epic', { k: 'level', n: 20 }),
  C('avatar', 'gamepad', 'rare', { k: 'mpPlayed', n: 10 }),
  C('avatar', 'crown', 'legendary', { k: 'level', n: 30 }),
  C('avatar', 'swords', 'epic', { k: 'bosses', n: 4 }),
  C('avatar', 'puzzle', 'rare', { k: 'puzzles', n: 6 }),
  C('avatar', 'dice', 'common', { k: 'ach', id: 'party-1' }),
  C('avatar', 'ghost', 'rare', { k: 'ach', id: 'night-owl' }),
  C('avatar', 'sunrise', 'rare', { k: 'ach', id: 'early-bird' }),
  C('avatar', 'thermo', 'rare', { k: 'ach', id: 'hotcold-25' }),
  C('avatar', 'fingerprint', 'rare', { k: 'ach', id: 'detective-10' }),
  C('avatar', 'handshake', 'rare', { k: 'ach', id: 'coop-10' }),
  C('avatar', 'ship', 'rare', { k: 'ach', id: 'travel-25' }),
  C('avatar', 'brain', 'epic', { k: 'ach', id: 'all-modes' }),
  C('avatar', 'satellite', 'epic', { k: 'ach', id: 'travel-continents' }),
  C('avatar', 'skull', 'epic', { k: 'ach', id: 'boss-crown' }),
  C('avatar', 'gem', 'legendary', { k: 'ach', id: 'passport-100' }),
  C('avatar', 'atom', 'legendary', { k: 'ach', id: 'xp-50000' }),
  C('avatar', 'eye', 'legendary', { k: 'ach', id: 'detective-perfect' }),
  C('avatar', 'shield', 'mythic', { k: 'ach', id: 'boss-untouchable' }),
  C('avatar', 'infinity', 'mythic', { k: 'ach', id: 'streak-365' }),
  // frames
  C('frame', 'none', 'common', free),
  C('frame', 'line', 'common', free),
  C('frame', 'bronze', 'common', { k: 'level', n: 3 }),
  C('frame', 'silver', 'rare', { k: 'level', n: 10 }),
  C('frame', 'gold', 'epic', { k: 'level', n: 20 }),
  C('frame', 'platinum', 'legendary', { k: 'level', n: 30 }),
  C('frame', 'stars', 'rare', { k: 'stars', n: 30 }),
  C('frame', 'daily', 'rare', { k: 'daily', n: 30 }),
  C('frame', 'flame', 'epic', { k: 'streak', n: 30 }),
  C('frame', 'compass', 'epic', { k: 'passport', n: 50 }),
  C('frame', 'laurel', 'epic', { k: 'perfect', n: 25 }),
  C('frame', 'trophy', 'epic', { k: 'mpWins', n: 5 }),
  C('frame', 'rainbow', 'legendary', { k: 'badges', n: 15 }),
  C('frame', 'aurora', 'legendary', { k: 'masters', n: 5 }),
  C('frame', 'league', 'epic', { k: 'league', n: 3 }),
  C('frame', 'diamond', 'legendary', { k: 'league', n: 5 }),
  C('frame', 'frost', 'rare', { k: 'ach', id: 'freezer' }),
  C('frame', 'thermo', 'rare', { k: 'ach', id: 'hotcold-25' }),
  C('frame', 'jigsaw', 'rare', { k: 'ach', id: 'puzzle-regions' }),
  C('frame', 'confetti', 'rare', { k: 'party', n: 10 }),
  C('frame', 'noir', 'epic', { k: 'ach', id: 'detective-master' }),
  C('frame', 'holo', 'epic', { k: 'ach', id: 'all-modes' }),
  C('frame', 'electric', 'epic', { k: 'ach', id: 'answer-streak-50' }),
  C('frame', 'ember', 'legendary', { k: 'ach', id: 'streak-100' }),
  C('frame', 'bossfire', 'legendary', { k: 'ach', id: 'boss-crown' }),
  C('frame', 'orbit', 'legendary', { k: 'ach', id: 'travel-50' }),
  C('frame', 'galaxy', 'legendary', { k: 'ach', id: 'stars-100' }),
  C('frame', 'eternal', 'mythic', { k: 'ach', id: 'streak-365' }),
  C('frame', 'cosmos', 'mythic', { k: 'ach', id: 'passport-complete' }),
  C('frame', 'crown', 'mythic', { k: 'ach', id: 'arena-50' }),
  C('frame', 'legend', 'mythic', { k: 'ach', id: 'league-legend' }),
  C('frame', 'prism', 'mythic', { k: 'ach', id: 'completionist' }),
  // banners
  C('banner', 'ocean', 'common', free),
  C('banner', 'dawn', 'common', { k: 'level', n: 5 }),
  C('banner', 'forest', 'common', { k: 'stars', n: 10 }),
  C('banner', 'desert', 'rare', { k: 'daily', n: 7 }),
  C('banner', 'glacier', 'rare', { k: 'streak', n: 14 }),
  C('banner', 'volcano', 'rare', { k: 'perfect', n: 5 }),
  C('banner', 'night', 'epic', { k: 'night', n: 5 }),
  C('banner', 'sunrise', 'epic', { k: 'early', n: 5 }),
  C('banner', 'aurora', 'epic', { k: 'level', n: 25 }),
  C('banner', 'arena', 'epic', { k: 'mpPlayed', n: 25 }),
  C('banner', 'gold', 'legendary', { k: 'stars', n: 150 }),
  C('banner', 'topo', 'legendary', { k: 'passport', n: 100 }),
  C('banner', 'festival', 'epic', { k: 'events', n: 3 }),
  C('banner', 'confetti', 'common', { k: 'ach', id: 'party-1' }),
  C('banner', 'noir', 'rare', { k: 'ach', id: 'detective-10' }),
  C('banner', 'heatwave', 'rare', { k: 'ach', id: 'hotcold-1' }),
  C('banner', 'jigsaw', 'rare', { k: 'ach', id: 'puzzle-regions' }),
  C('banner', 'worldtour', 'epic', { k: 'ach', id: 'travel-25' }),
  C('banner', 'lava', 'epic', { k: 'ach', id: 'boss-flawless' }),
  C('banner', 'stadium', 'epic', { k: 'ach', id: 'mp-wins-10' }),
  C('banner', 'deepsea', 'epic', { k: 'bosses', n: 5 }),
  C('banner', 'northern', 'legendary', { k: 'ach', id: 'streak-100' }),
  C('banner', 'galaxy', 'legendary', { k: 'ach', id: 'masters-5' }),
  C('banner', 'eclipse', 'mythic', { k: 'ach', id: 'answer-streak-100' }),
  C('banner', 'cosmos', 'mythic', { k: 'ach', id: 'passport-complete' }),
  C('banner', 'throne', 'mythic', { k: 'ach', id: 'completionist' }),
  // titles: one per rank, then titles from badges and habits
  ...RANKS.map((r, i) => C('title', `rank-${r.id}`, (['common', 'common', 'rare', 'rare', 'epic', 'legendary'] as Rarity[])[i], r.min <= 1 ? free : { k: 'level', n: r.min })),
  C('title', 'newcomer', 'common', free),
  C('title', 'quizzer', 'common', { k: 'quizzes', n: 10 }),
  C('title', 'regular', 'rare', { k: 'daily', n: 7 }),
  C('title', 'early-bird', 'rare', { k: 'early', n: 5 }),
  C('title', 'night-owl', 'rare', { k: 'night', n: 5 }),
  C('title', 'perfectionist', 'rare', { k: 'ach', id: 'perfect-round' }),
  C('title', 'sharpshooter', 'rare', { k: 'ach', id: 'pinpoint-pro' }),
  C('title', 'detective', 'rare', { k: 'ach', id: 'mystery-solver' }),
  C('title', 'border-guard', 'epic', { k: 'ach', id: 'border-specialist' }),
  C('title', 'globetrotter', 'epic', { k: 'ach', id: 'around-the-world' }),
  C('title', 'unstoppable', 'epic', { k: 'ach', id: 'streak-30' }),
  C('title', 'walking-atlas', 'epic', { k: 'ach', id: 'name-100' }),
  C('title', 'level-climber', 'epic', { k: 'masters', n: 1 }),
  C('title', 'challenger', 'rare', { k: 'mpPlayed', n: 5 }),
  C('title', 'champion', 'epic', { k: 'mpWins', n: 10 }),
  C('title', 'climber', 'rare', { k: 'league', n: 2 }),
  C('title', 'party', 'rare', { k: 'events', n: 1 }),
  C('title', 'diamond', 'legendary', { k: 'league', n: 5 }),
  C('title', 'flag-master', 'legendary', { k: 'ach', id: 'flag-master' }),
  C('title', 'capital-hero', 'legendary', { k: 'ach', id: 'capital-expert' }),
  C('title', 'world-wonder', 'legendary', { k: 'ach', id: 'journey-complete' }),
  C('title', 'boss-slayer', 'rare', { k: 'bosses', n: 1 }),
  C('title', 'world-conqueror', 'legendary', { k: 'bosses', n: 7 }),
  C('title', 'real-traveller', 'rare', { k: 'visited', n: 10 }),
  C('title', 'sleuth', 'rare', { k: 'detective', n: 10 }),
  C('title', 'party-host', 'common', { k: 'party', n: 3 }),
  C('title', 'puzzler', 'rare', { k: 'puzzles', n: 10 }),
  C('title', 'team-player', 'rare', { k: 'coop', n: 5 }),
  C('title', 'ice-cold', 'common', { k: 'ach', id: 'freezer' }),
  C('title', 'warmth-finder', 'rare', { k: 'ach', id: 'hotcold-25' }),
  C('title', 'quiz-machine', 'epic', { k: 'ach', id: 'quizzes-250' }),
  C('title', 'flawless', 'epic', { k: 'ach', id: 'perfect-25' }),
  C('title', 'all-rounder', 'epic', { k: 'ach', id: 'all-modes' }),
  C('title', 'star-picker', 'epic', { k: 'ach', id: 'stars-100' }),
  C('title', 'giant-slayer', 'epic', { k: 'ach', id: 'boss-flawless' }),
  C('title', 'inspector', 'epic', { k: 'ach', id: 'detective-master' }),
  C('title', 'party-animal', 'epic', { k: 'ach', id: 'party-25' }),
  C('title', 'duelist', 'epic', { k: 'ach', id: 'challenge-won-10' }),
  C('title', 'jetsetter', 'epic', { k: 'ach', id: 'travel-50' }),
  C('title', 'festival-goer', 'epic', { k: 'ach', id: 'events-5' }),
  C('title', 'collector', 'epic', { k: 'ach', id: 'badges-25' }),
  C('title', 'centurion', 'legendary', { k: 'ach', id: 'streak-100' }),
  C('title', 'shadow-reader', 'legendary', { k: 'ach', id: 'shape-master' }),
  C('title', 'puzzle-king', 'legendary', { k: 'ach', id: 'puzzle-master' }),
  C('title', 'master-sleuth', 'legendary', { k: 'ach', id: 'detective-perfect' }),
  C('title', 'six-continents', 'legendary', { k: 'ach', id: 'travel-continents' }),
  C('title', 'xp-titan', 'legendary', { k: 'ach', id: 'xp-50000' }),
  C('title', 'treasure-keeper', 'legendary', { k: 'ach', id: 'badges-50' }),
  C('title', 'eternal', 'mythic', { k: 'ach', id: 'streak-365' }),
  C('title', 'living-legend', 'mythic', { k: 'ach', id: 'quizzes-1000' }),
  C('title', 'encyclopedia', 'mythic', { k: 'ach', id: 'name-197' }),
  C('title', 'world-master', 'mythic', { k: 'ach', id: 'passport-complete' }),
  C('title', 'grandmaster', 'mythic', { k: 'ach', id: 'stars-all' }),
  C('title', 'untouchable', 'mythic', { k: 'ach', id: 'boss-untouchable' }),
  C('title', 'turbo-puzzler', 'mythic', { k: 'ach', id: 'puzzle-lightning' }),
  C('title', 'mind-reader', 'mythic', { k: 'ach', id: 'hotcold-ace' }),
  C('title', 'invincible', 'mythic', { k: 'ach', id: 'arena-50' }),
  C('title', 'nomad', 'mythic', { k: 'ach', id: 'travel-100' }),
  C('title', 'diamond-legend', 'mythic', { k: 'ach', id: 'league-legend' }),
  C('title', 'lightning', 'mythic', { k: 'ach', id: 'answer-streak-100' }),
  C('title', 'cosmic', 'mythic', { k: 'ach', id: 'xp-250000' }),
  C('title', 'completionist', 'mythic', { k: 'ach', id: 'completionist' }),
];

export const DEFAULT_LOOK: Required<Look> = { avatar: 'globe', frame: 'line', banner: 'ocean', title: 'rank-traveller', badges: [] };
export const MAX_BADGES = 3;

/** The numbers every requirement is measured against, computed once per render. */
export interface LookCtx {
  level: number; quizzes: number; streak: number; daily: number; stars: number; perfect: number; passport: number;
  badges: number; masters: number; night: number; early: number; mpPlayed: number; mpWins: number; league: number; events: number;
  bosses: number; visited: number; detective: number; party: number; puzzles: number; coop: number; achievements: Record<string, number>;
}
export function lookCtx(p: ProgressData, atlas: AtlasData): LookCtx {
  const hours = p.quizzes.map((q) => new Date(q.ts).getHours());
  const levels = Object.entries(p.levels ?? {});
  return {
    level: levelFromXp(p.xp).level,
    quizzes: p.counters.quizzes || 0,
    streak: p.streak.best || 0,
    daily: Object.keys(p.daily).length,
    stars: levels.reduce((a, [, r]) => a + r.stars, 0),
    perfect: p.counters.perfect || 0,
    passport: passportCount(p, atlas),
    badges: Object.keys(p.achievements).length,
    masters: levels.filter(([id, r]) => isMasterLevel(id) && r.stars >= 3).length,
    night: Math.max(p.counters['quiz:night'] || 0, hours.filter((h) => h >= 23 || h < 4).length),
    early: Math.max(p.counters['quiz:early'] || 0, hours.filter((h) => h >= 5 && h < 7).length),
    mpPlayed: p.counters['mp:played'] || 0,
    mpWins: p.counters['mp:wins'] || 0,
    league: leagueState(p.activity).best + 1,
    events: eventsDone(p.counters),
    bosses: bossesDefeated(p.counters),
    visited: travelIds(p.travel, 'been').length,
    detective: p.counters['detective:stops'] || 0,
    party: p.counters['party:played'] || 0,
    puzzles: p.counters['puzzle:done'] || 0,
    coop: p.counters['mp:coop'] || 0,
    achievements: p.achievements,
  };
}

/** Progress towards an item, 0..1 (1 = unlocked). */
export function reqProgress(req: Req, ctx: LookCtx): number {
  if (req.k === 'free') return 1;
  if (req.k === 'ach') return ctx.achievements[req.id] ? 1 : 0;
  return Math.min(1, ctx[req.k] / req.n);
}

export const unlocked = (c: Cosmetic, ctx: LookCtx) => reqProgress(c.req, ctx) >= 1;

/** Flags of every country you mastered (a stamp in your passport) can be used as avatar. */
export function flagAvatars(p: ProgressData, atlas: AtlasData): string[] {
  return atlas.playable.filter((c) => c.cca2 && countryMastery(p.items, c.id).level >= 3).map((c) => `flag-${c.cca2!.toLowerCase()}`);
}

const known = (kind: Kind, id: string | undefined) => !!id && COSMETICS.some((c) => c.kind === kind && c.id === id);
const badgeIds = new Set(ACHIEVEMENTS.map((a) => a.id));

/** The look as shown: unknown or no longer valid choices fall back to the defaults. */
export function resolveLook(look: Look | undefined): Required<Look> {
  const l = look ?? {};
  return {
    avatar: known('avatar', l.avatar) || /^flag-[a-z]{2}$/.test(l.avatar ?? '') ? l.avatar! : DEFAULT_LOOK.avatar,
    frame: known('frame', l.frame) ? l.frame! : DEFAULT_LOOK.frame,
    banner: known('banner', l.banner) ? l.banner! : DEFAULT_LOOK.banner,
    title: known('title', l.title) ? l.title! : DEFAULT_LOOK.title,
    badges: (l.badges ?? []).filter((b) => badgeIds.has(b)).slice(0, MAX_BADGES),
  };
}

/** The look shared with friends: only items you really unlocked (others fall back to the defaults). */
export function sharedLook(p: ProgressData, atlas: AtlasData): Required<Look> {
  const ctx = lookCtx(p, atlas);
  const l = resolveLook(p.look);
  const ok = (kind: Kind, id: string) => COSMETICS.some((c) => c.kind === kind && c.id === id && unlocked(c, ctx));
  return {
    avatar: l.avatar.startsWith('flag-') ? (flagAvatars(p, atlas).includes(l.avatar) ? l.avatar : DEFAULT_LOOK.avatar) : ok('avatar', l.avatar) ? l.avatar : DEFAULT_LOOK.avatar,
    frame: ok('frame', l.frame) ? l.frame : DEFAULT_LOOK.frame,
    banner: ok('banner', l.banner) ? l.banner : DEFAULT_LOOK.banner,
    title: ok('title', l.title) ? l.title : DEFAULT_LOOK.title,
    badges: l.badges.filter((b) => p.achievements[b]),
  };
}

/** How many items you unlocked, out of all items (flags not counted). */
export function collection(ctx: LookCtx): { have: number; total: number } {
  return { have: COSMETICS.filter((c) => unlocked(c, ctx)).length, total: COSMETICS.length };
}
