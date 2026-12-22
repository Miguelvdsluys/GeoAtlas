import type { AtlasData } from '@/data/types';
import { priority, type ItemStat } from '@/lib/srs';
import type { QuizModeId } from './types';

/**
 * Repeating exactly what you learnt or missed: every subject you practise is an item such as `cap:PER` (the capital of
 * Peru). These are the skills that can be asked again for one country, with the quiz type that asks them.
 */
const REVIEW_MODE: Record<string, QuizModeId> = { loc: 'find-country', cap: 'capitals', flag: 'flags', shape: 'silhouettes', nb: 'neighbors' };

export function reviewTarget(key: string): { mode: QuizModeId; country: string } | null {
  const [skill, country, more] = key.split(':');
  const mode = REVIEW_MODE[skill];
  return mode && country && !more ? { mode, country } : null;
}

/** Items whose moment to repeat has come (spaced repetition), the most urgent first. */
export function dueKeys(atlas: AtlasData, items: Record<string, ItemStat>, now = Date.now()): string[] {
  return Object.entries(items)
    .filter(([k, s]) => s.n > 0 && s.due > 0 && s.due <= now && atlas.byId.get(reviewTarget(k)?.country ?? '')?.sovereign)
    .sort(([a, x], [b, y]) => priority(y, now) - priority(x, now) || a.localeCompare(b))
    .map(([k]) => k);
}

/** Questions in one review round. */
export const REVIEW_ROUND = 15;
export const REVIEW_CONFIG = { mode: 'master', variant: 'default', region: 'world', difficulty: 'medium', gameMode: 'review' } as const;
