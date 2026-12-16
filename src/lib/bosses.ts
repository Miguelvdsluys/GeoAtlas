/**
 * Boss fights: every continent ends with a boss that has a health bar. Each correct answer hits the boss (a quick
 * answer is a critical hit for double damage), each wrong answer costs one of your three hearts. As the boss loses
 * health the questions get harder. Beat a boss to unlock the next one; the last one is the whole world.
 */
import type { QuizConfig, RegionId } from './quiz/types';
import type { Difficulty } from './xp';

export interface Boss {
  id: string;
  region: RegionId;
  icon: string;
  /** Two colours for the boss portrait. */
  from: string;
  to: string;
  hp: number;
}

export const BOSSES: Boss[] = [
  { id: 'alpine-giant', region: 'europe', icon: 'Mountain', from: '#7c8ea3', to: '#2b3a4f', hp: 10 },
  { id: 'jungle-serpent', region: 'south-america', icon: 'Leaf', from: '#4caf6e', to: '#1d5135', hp: 10 },
  { id: 'sand-king', region: 'africa', icon: 'Sun', from: '#f0b84d', to: '#9a5a1c', hp: 12 },
  { id: 'monsoon-dragon', region: 'asia', icon: 'Flame', from: '#ef6f6c', to: '#6d1f3a', hp: 12 },
  { id: 'storm-eagle', region: 'north-america', icon: 'Bird', from: '#5aa9e6', to: '#1e3a6f', hp: 12 },
  { id: 'reef-kraken', region: 'oceania', icon: 'Waves', from: '#2fb3c4', to: '#123f5a', hp: 10 },
  { id: 'map-eater', region: 'world', icon: 'Globe2', from: '#9b8bd1', to: '#2a1e57', hp: 16 },
];

export const BOSS_LIVES = 3;
/** Answers faster than this are critical hits. */
export const CRIT_MS = 5000;
/** A fight never takes more questions than this. */
export const BOSS_MAX_QUESTIONS = 40;

export const bossById = (id: string | undefined) => BOSSES.find((b) => b.id === id) ?? null;
export const bossWinsKey = (id: string) => `boss:${id}`;
export const bossHeartsKey = (id: string) => `boss:${id}:hearts`;

export function bossDefeated(counters: Record<string, number>, id: string): boolean {
  return (counters[bossWinsKey(id)] ?? 0) > 0;
}
export const bossesDefeated = (counters: Record<string, number>) => BOSSES.filter((b) => bossDefeated(counters, b.id)).length;

/** The first boss is always open; every next one opens once the previous one is beaten. */
export function bossUnlocked(counters: Record<string, number>, id: string): boolean {
  const i = BOSSES.findIndex((b) => b.id === id);
  return i === 0 || (i > 0 && bossDefeated(counters, BOSSES[i - 1].id));
}

/** Damage of an answer: nothing when wrong, 1 for a correct answer, 2 for a quick (critical) one. */
export function bossDamage(correct: boolean, ms: number): number {
  return correct ? (ms <= CRIT_MS ? 2 : 1) : 0;
}

/** Phase of the fight: 1 at full health, 2 below two thirds, 3 below one third. */
export function bossPhase(hp: number, max: number): 1 | 2 | 3 {
  return hp > (max * 2) / 3 ? 1 : hp > max / 3 ? 2 : 3;
}
export const PHASE_DIFFICULTY: Record<1 | 2 | 3, Difficulty> = { 1: 'medium', 2: 'advanced', 3: 'expert' };

export function bossConfig(b: Boss): QuizConfig {
  return {
    mode: 'master', variant: 'default', region: b.region, difficulty: PHASE_DIFFICULTY[1], gameMode: 'normal',
    count: BOSS_MAX_QUESTIONS, timeLimit: 0, input: 'auto', customIds: [], boss: b.id,
  };
}

/** Extra XP for beating a boss: a lot the first time, a little after that. */
export const bossWinXp = (firstWin: boolean, hearts: number) => (firstWin ? 150 : 40) + hearts * 10;
