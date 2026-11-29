import type { QuizConfig, QuizModeId } from './types';
import { hashString } from '@/lib/random';

export interface DailyTheme { id: string; modes: QuizModeId[] }

/** Rotating daily themes; each day picks one deterministically. */
export const DAILY_THEMES: DailyTheme[] = [
  { id: 'mixed', modes: ['flags', 'capitals', 'find-country', 'higher-lower', 'silhouettes', 'physical', 'pinpoint', 'mystery'] },
  { id: 'mystery', modes: ['mystery', 'mystery', 'mystery', 'flags', 'capitals'] },
  { id: 'pinpoint', modes: ['pinpoint', 'pinpoint', 'pinpoint', 'pinpoint', 'pinpoint', 'pinpoint'] },
  { id: 'flags', modes: ['flags', 'flags', 'flags', 'flags', 'flags', 'flags', 'flags', 'flags', 'flags', 'flags'] },
  { id: 'capitals', modes: ['capitals', 'capitals', 'capitals', 'capitals', 'capitals', 'capitals', 'capitals', 'capitals', 'capitals', 'capitals'] },
  { id: 'combo', modes: ['silhouettes', 'neighbors', 'ranking', 'border', 'landscape', 'higher-lower', 'find-country'] },
];

export function dailyTheme(day: string): DailyTheme {
  return DAILY_THEMES[hashString(`theme:${day}`) % DAILY_THEMES.length];
}

export function dailyConfig(day: string): QuizConfig {
  return {
    mode: 'master', variant: 'mixed', region: 'world', difficulty: 'medium', gameMode: 'normal', count: dailyTheme(day).modes.length,
    timeLimit: 0, input: 'choice', seed: `daily:${day}`, daily: day,
  };
}
