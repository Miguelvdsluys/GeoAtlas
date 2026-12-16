import type { AnswerResult, Question, QuizConfig } from './types';

/** Precision rewards require fresh worldwide questions, without a restricted pool or practice hints. */
export function hotColdCounters(cfg: QuizConfig, answers: { q: Question; r: AnswerResult }[]): Record<string, number> {
  if (cfg.mode !== 'hot-cold' || cfg.gameMode === 'practice') return {};
  const rounds = answers.filter(({ q }) => q.kind === 'hot-cold');
  const counters: Record<string, number> = { 'hc:solved': rounds.filter(({ r }) => r.correct).length };
  const fresh = cfg.region === 'world' && !cfg.seed && !cfg.level && !cfg.daily && !cfg.challenge && cfg.gameMode !== 'mistakes' && !cfg.focusIds?.length && !cfg.poolSize;
  if (!fresh) return counters;
  const sharp = ({ r }: typeof rounds[number]) => r.correct && r.hints === 0 && (r.points ?? Infinity) >= 1 && (r.points ?? Infinity) <= 3;
  counters['hc:sharp'] = rounds.filter(sharp).length;
  counters['hc:expert-round'] = cfg.difficulty === 'expert' && rounds.length >= Math.max(5, cfg.count) && rounds.every(sharp) ? 1 : 0;
  return counters;
}
