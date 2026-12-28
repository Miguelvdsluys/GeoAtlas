import type { QuizConfig, QuizModeId } from './types';
import { hashString } from '@/lib/random';
import { PINS, hasDagprik } from '@/lib/dagprik';

export interface DailyTheme { id: string; modes: QuizModeId[] }

/** Rotating daily themes (days before the Dagprik); each day picks one deterministically. */
export const DAILY_THEMES: DailyTheme[] = [
  { id: 'mixed', modes: ['flags', 'capitals', 'find-country', 'higher-lower', 'silhouettes', 'physical', 'pinpoint', 'mystery'] },
  { id: 'mystery', modes: ['mystery', 'mystery', 'mystery', 'flags', 'capitals'] },
  { id: 'pinpoint', modes: ['pinpoint', 'pinpoint', 'pinpoint', 'pinpoint', 'pinpoint', 'pinpoint'] },
  { id: 'flags', modes: ['flags', 'flags', 'flags', 'flags', 'flags', 'flags', 'flags', 'flags', 'flags', 'flags'] },
  { id: 'capitals', modes: ['capitals', 'capitals', 'capitals', 'capitals', 'capitals', 'capitals', 'capitals', 'capitals', 'capitals', 'capitals'] },
  { id: 'combo', modes: ['silhouettes', 'neighbors', 'ranking', 'border', 'landscape', 'higher-lower', 'find-country'] },
];

/** Since the Dagprik: five questions on the day's theme, then the five pins (lib/dagprik). */
export const DAGPRIK_THEMES: DailyTheme[] = [
  { id: 'mixed', modes: ['flags', 'capitals', 'higher-lower', 'physical', 'mystery'] },
  { id: 'mystery', modes: ['mystery', 'mystery', 'mystery', 'flags', 'capitals'] },
  { id: 'flags', modes: ['flags', 'flags', 'flags', 'flags', 'flags'] },
  { id: 'capitals', modes: ['capitals', 'capitals', 'capitals', 'capitals', 'capitals'] },
  { id: 'combo', modes: ['silhouettes', 'neighbors', 'ranking', 'border', 'landscape'] },
];

/** Number of questions in the daily challenge of a day, pins included. */
export const dailyCount = (day: string) => dailyTheme(day).modes.length + (hasDagprik(day) ? PINS : 0);

export function dailyTheme(day: string): DailyTheme {
  if (hasDagprik(day)) return DAGPRIK_THEMES[hashString(`theme:${day}`) % DAGPRIK_THEMES.length];
  return DAILY_THEMES[hashString(`theme:${day}`) % DAILY_THEMES.length];
}

export function dailyConfig(day: string): QuizConfig {
  return {
    mode: 'master', variant: 'mixed', region: 'world', difficulty: 'medium', gameMode: 'normal', count: dailyCount(day),
    timeLimit: 0, input: 'choice', seed: `daily:${day}`, daily: day,
  };
}
