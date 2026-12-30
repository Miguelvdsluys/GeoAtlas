import { MODE_META, type GameMode, type InputMode, type QuizConfig, type QuizModeId, type RegionId } from './types';
import type { Difficulty } from '@/lib/xp';

type Mode = Exclude<QuizModeId, 'learn'>;
/** 'learn' (a mix of the basic skills) can also be started from a link, e.g. practising one country. */
const LEARN_META = { variants: ['mixed'], defaultCount: 10 };

export function configFromParams(p: URLSearchParams): QuizConfig | null {
  const raw = p.get('mode') as QuizModeId | null;
  if (!raw || (raw !== 'learn' && !MODE_META[raw])) return null;
  const mode = raw as Mode;
  const meta = raw === 'learn' ? LEARN_META : MODE_META[mode];
  return {
    mode: raw as Mode, variant: p.get('variant') ?? meta.variants[0], region: (p.get('region') as RegionId) ?? 'world',
    customIds: p.get('ids')?.split(',').filter(Boolean), difficulty: (p.get('difficulty') as Difficulty) ?? 'medium',
    gameMode: (p.get('game') as GameMode) ?? 'normal', count: Number(p.get('count')) || meta.defaultCount || 10,
    timeLimit: Number(p.get('time')) || (mode === 'all-countries' ? 600 : 90), input: (p.get('input') as InputMode) ?? 'auto',
    focusIds: p.get('focus')?.split(',').filter(Boolean), journey: p.get('journey') ?? undefined, level: p.get('level') ?? undefined,
    seed: p.get('level') ? `level:${p.get('level')}` : p.get('event') ? `event:${p.get('event')}` : p.get('seed') ?? undefined,
    event: p.get('event') ?? undefined,
    challenge: p.get('challenge') ?? undefined,
    boss: p.get('boss') ?? undefined,
    ghost: p.get('level') ? p.get('ghost') ?? undefined : undefined,
    poolSize: Number(p.get('pool')) || undefined,
    // three letters per country, without separators: a challenge may hold at most 600 characters
    ...(p.get('avoid') ? { avoid: p.get('avoid')!.match(/[A-Z]{3}/g) ?? [] } : {}),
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
  if (cfg.avoid?.length) p.set('avoid', cfg.avoid.join(''));
  if (cfg.journey) p.set('journey', cfg.journey);
  if (cfg.level) p.set('level', cfg.level);
  else if (cfg.event) p.set('event', cfg.event);
  else if (cfg.seed && !cfg.daily) p.set('seed', cfg.seed);
  if (cfg.poolSize) p.set('pool', String(cfg.poolSize));
  if (cfg.boss) p.set('boss', cfg.boss);
  if (cfg.ghost && cfg.level) p.set('ghost', cfg.ghost);
  if (cfg.timeLimit) p.set('time', String(cfg.timeLimit));
  if (start) p.set('start', '1');
  return `/quizzes?${p.toString()}`;
}

