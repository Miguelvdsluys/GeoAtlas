import { MODE_META, type GameMode, type InputMode, type QuizConfig, type QuizModeId, type RegionId } from './types';
import type { Difficulty } from '@/lib/xp';

type Mode = Exclude<QuizModeId, 'learn'>;

export function configFromParams(p: URLSearchParams): QuizConfig | null {
  const mode = p.get('mode') as Mode | null;
  if (!mode || !MODE_META[mode]) return null;
  return {
    mode, variant: p.get('variant') ?? MODE_META[mode].variants[0], region: (p.get('region') as RegionId) ?? 'world',
    customIds: p.get('ids')?.split(',').filter(Boolean), difficulty: (p.get('difficulty') as Difficulty) ?? 'medium',
    gameMode: (p.get('game') as GameMode) ?? 'normal', count: Number(p.get('count')) || MODE_META[mode].defaultCount || 10,
    timeLimit: Number(p.get('time')) || (mode === 'all-countries' ? 600 : 90), input: (p.get('input') as InputMode) ?? 'auto',
    focusIds: p.get('focus')?.split(',').filter(Boolean), journey: p.get('journey') ?? undefined, level: p.get('level') ?? undefined,
    seed: p.get('level') ? `level:${p.get('level')}` : undefined,
    poolSize: Number(p.get('pool')) || undefined,
  };
}
export function quizUrl(cfg: Partial<QuizConfig> & { mode: QuizModeId }, start = true): string {
  const p = new URLSearchParams();
  p.set('mode', cfg.mode);
  if (cfg.variant) p.set('variant', cfg.variant);
  if (cfg.input) p.set('input', cfg.input);
  if (cfg.region) p.set('region', cfg.region);
  if (cfg.difficulty) p.set('difficulty', cfg.difficulty);
  if (cfg.gameMode) p.set('game', cfg.gameMode);
  if (cfg.count) p.set('count', String(cfg.count));
  if (cfg.focusIds?.length) p.set('focus', cfg.focusIds.join(','));
  if (cfg.customIds?.length) p.set('ids', cfg.customIds.join(','));
  if (cfg.journey) p.set('journey', cfg.journey);
  if (cfg.level) p.set('level', cfg.level);
  if (cfg.poolSize) p.set('pool', String(cfg.poolSize));
  if (cfg.timeLimit) p.set('time', String(cfg.timeLimit));
  if (start) p.set('start', '1');
  return `/quizzes?${p.toString()}`;
}

