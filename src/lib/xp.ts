export type Difficulty = 'beginner' | 'medium' | 'advanced' | 'expert' | 'adaptive';
export const DIFF_MULT: Record<Difficulty, number> = { beginner: 1, medium: 1.25, advanced: 1.5, expert: 2, adaptive: 1.4 };

/** XP for a single answer. score in 0..1. */
export function answerXp(score: number, difficulty: Difficulty, ms: number, streak: number, hints = 0): number {
  if (score <= 0) return 0;
  let xp = 10 * score * DIFF_MULT[difficulty];
  if (score >= 0.999 && hints === 0) {
    if (ms < 4000) xp += 3;
    else if (ms < 8000) xp += 1;
    xp += Math.min(streak, 10) * 0.5;
  }
  if (hints) xp *= 0.5;
  return Math.round(xp);
}

export function quizBonusXp(accuracy: number, count: number): number {
  if (count < 5) return 0;
  let b = Math.round(count * accuracy * 1.5);
  if (accuracy >= 0.999) b += 25;
  return b;
}

/** Cumulative XP needed to reach level L (L >= 1). */
export const xpForLevel = (L: number) => 50 * L * (L - 1);

export function levelFromXp(xp: number) {
  let L = 1;
  while (xpForLevel(L + 1) <= xp) L++;
  const base = xpForLevel(L), next = xpForLevel(L + 1);
  return { level: L, into: xp - base, span: next - base, progress: (xp - base) / (next - base) };
}

export const RANKS = [
  { id: 'traveller', min: 1 },
  { id: 'explorer', min: 5 },
  { id: 'cartographer', min: 10 },
  { id: 'specialist', min: 15 },
  { id: 'expert', min: 22 },
  { id: 'master', min: 30 },
] as const;
export type RankId = (typeof RANKS)[number]['id'];
export function rankOf(level: number): { id: RankId; index: number } {
  let idx = 0;
  RANKS.forEach((r, i) => { if (level >= r.min) idx = i; });
  return { id: RANKS[idx].id, index: idx };
}

/** Pinpoint score 0..1 from a distance error, scaled by difficulty. */
export function pinpointScore(km: number, difficulty: Difficulty): number {
  const scale = { beginner: 900, medium: 650, advanced: 450, expert: 300, adaptive: 550 }[difficulty];
  if (km <= 25) return 1;
  return Math.max(0, Math.round(Math.exp(-km / scale) * 100) / 100);
}
