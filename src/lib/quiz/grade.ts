/** Score of a run: the average over the questions, where some (the pins of the Dagprik) weigh more or less than others. */
export function runAccuracy(done: { q: { weight?: number }; r: { score: number } }[]): number {
  const total = done.reduce((a, d) => a + (d.q.weight ?? 1), 0);
  return total ? done.reduce((a, d) => a + d.r.score * (d.q.weight ?? 1), 0) / total : 0;
}

export type ResultGrade = 'perfect' | 'excellent' | 'good' | 'ok' | 'practice';

/**
 * The headline of the result screen. The score can be just under 100% with every answer right
 * (a pin a few km off, an extra clue), so "nearly flawless" is only for a quiz with a real mistake.
 */
export function resultGrade(accuracy: number, correct: number, total: number): ResultGrade {
  if (accuracy >= 0.95) return correct === total ? 'perfect' : 'excellent';
  return accuracy >= 0.75 ? 'good' : accuracy >= 0.5 ? 'ok' : 'practice';
}
