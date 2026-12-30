import type { QuizConfig, QuizModeId } from './types';
import { hashString } from '@/lib/random';
import { DAGPRIK_FROM } from '@/lib/dagprik';

export interface DailyTheme { id: string; modes: QuizModeId[] }

/** Rotating daily themes; each day picks one deterministically. Pinning places is a daily game of its own (lib/dagprik). */
export const DAILY_THEMES: DailyTheme[] = [
  { id: 'mixed', modes: ['flags', 'capitals', 'find-country', 'higher-lower', 'silhouettes', 'physical', 'neighbors', 'mystery'] },
  { id: 'mystery', modes: ['mystery', 'mystery', 'mystery', 'flags', 'capitals'] },
  { id: 'flags', modes: ['flags', 'flags', 'flags', 'flags', 'flags', 'flags', 'flags', 'flags', 'flags', 'flags'] },
  { id: 'capitals', modes: ['capitals', 'capitals', 'capitals', 'capitals', 'capitals', 'capitals', 'capitals', 'capitals', 'capitals', 'capitals'] },
  { id: 'combo', modes: ['silhouettes', 'neighbors', 'ranking', 'border', 'landscape', 'higher-lower', 'find-country'] },
];
/** The theme names before 29 December 2026, for the calendar: there was a sixth theme then. */
const OLD_THEME_IDS = ['mixed', 'mystery', 'pinpoint', 'flags', 'capitals', 'combo'];

export function dailyTheme(day: string): DailyTheme {
  const h = hashString(`theme:${day}`);
  if (day >= DAGPRIK_FROM) return DAILY_THEMES[h % DAILY_THEMES.length];
  const id = OLD_THEME_IDS[h % OLD_THEME_IDS.length];
  return DAILY_THEMES.find((x) => x.id === id) ?? { id, modes: ['pinpoint', 'pinpoint', 'pinpoint', 'pinpoint', 'pinpoint', 'pinpoint'] };
}

export function dailyConfig(day: string): QuizConfig {
  return {
    mode: 'master', variant: 'mixed', region: 'world', difficulty: 'medium', gameMode: 'normal', count: dailyTheme(day).modes.length,
    timeLimit: 0, input: 'choice', seed: `daily:${day}`, daily: day,
  };
}
