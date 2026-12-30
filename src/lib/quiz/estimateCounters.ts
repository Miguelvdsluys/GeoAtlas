import { estimateError } from '@/lib/estimate';
import type { AnswerResult, Question, QuizConfig } from './types';

/**
 * What a quiz adds to the badges of "Schat het maar". Whole rounds only count with new questions: a level or a
 * challenge asks the same ones every time, so you could learn them by heart.
 */
export function estimateCounters(cfg: QuizConfig, answers: { q: Question; r: AnswerResult }[]): Record<string, number> {
  if (cfg.mode !== 'estimate' || cfg.gameMode === 'practice') return {};
  const rounds = answers.flatMap(({ q, r }) => (q.kind === 'estimate' ? [{ q, r }] : []));
  const out: Record<string, number> = {
    'est:close': rounds.filter(({ r }) => r.score === 1).length,
    // within two percent, or the exact year
    'est:exact': rounds.filter(({ q, r }) => r.points !== undefined && (q.scale === 'linear' ? r.points === q.answer : estimateError({ ...q, margin: 0.02 }, r.points) <= 1)).length,
  };
  const fresh = !cfg.seed && !cfg.level && !cfg.challenge && !cfg.focusIds?.length && cfg.gameMode !== 'mistakes' && cfg.region !== 'custom' && rounds.length >= Math.max(10, cfg.count);
  if (!fresh) return out;
  out['est:flawless'] = rounds.every(({ r }) => r.correct) ? 1 : 0;
  out['est:expert'] = cfg.difficulty === 'expert' && rounds.reduce((n, { r }) => n + r.score, 0) / rounds.length >= 0.85 ? 1 : 0;
  return out;
}
