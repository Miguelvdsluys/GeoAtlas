import type { QuizConfig } from './quiz/types';
import { configFromParams, quizUrl } from './quiz/url';

/**
 * Friend challenges ("Uitdagen"): you play a quiz, a friend later plays exactly the same questions (same seed and
 * settings) and both scores are compared. Unlike live multiplayer you don't need to be online at the same time.
 */
export interface ChallengeScore { correct: number; total: number; score: number; ms: number }
export interface Challenge {
  id: string;
  from: string;
  to: string;
  fromName: string;
  toName: string;
  /** quiz settings as a query string (see lib/quiz/url), including the seed */
  quiz: string;
  fromCorrect: number; fromTotal: number; fromScore: number; fromMs: number;
  toCorrect?: number; toTotal?: number; toScore?: number; toMs?: number;
  createdAt: number;
  playedAt?: number;
}
export type ChallengeOutcome = 'won' | 'lost' | 'draw' | 'waiting';

export const CHALLENGE_TTL = 14 * 86_400_000;
const NO_CHALLENGE_MODES = new Set(['learn', 'all-countries', 'blitz', 'flag-minute']);

/** Only quizzes with a fixed set of questions that does not depend on your own progress can be replayed fairly. */
export function challengeable(cfg: QuizConfig): boolean {
  return !cfg.daily && !cfg.dagprik && !cfg.journey && !cfg.challenge && !cfg.event && !cfg.boss && !cfg.conquest && !NO_CHALLENGE_MODES.has(cfg.mode)
    && ['normal', 'untimed', 'record'].includes(cfg.gameMode)
    && cfg.difficulty !== 'adaptive' && cfg.region !== 'weak' && !cfg.focusIds?.length && cfg.count > 0 && cfg.count <= 50
    // the stored quiz may be at most 600 characters (firestore.rules): a long list of own countries does not fit
    && (cfg.customIds?.length ?? 0) <= 70;
}

export const newSeed = () => `c:${Math.random().toString(36).slice(2, 10)}`;

/** The quiz settings to store with a challenge (without the start flag). */
export function challengeQuiz(cfg: QuizConfig, seed: string): string {
  const url = quizUrl({ ...cfg, seed }, false);
  return url.slice(url.indexOf('?') + 1);
}

/** The quiz a friend plays to answer the challenge. */
export function challengeConfig(c: Pick<Challenge, 'id' | 'quiz'>): QuizConfig | null {
  const cfg = configFromParams(new URLSearchParams(c.quiz));
  return cfg ? { ...cfg, challenge: c.id } : null;
}
export const challengeUrl = (c: Pick<Challenge, 'id' | 'quiz'>) => `/quizzes?${c.quiz}&challenge=${encodeURIComponent(c.id)}&start=1`;

/** Compares two results: more correct answers wins, then the higher score, then the faster time. */
export function compareScores(a: ChallengeScore, b: ChallengeScore): number {
  return a.correct - b.correct || a.score - b.score || b.ms - a.ms;
}

/** Outcome from the point of view of `uid`. */
export function challengeOutcome(c: Challenge, uid: string): ChallengeOutcome {
  if (c.toScore === undefined || c.toCorrect === undefined) return 'waiting';
  const from: ChallengeScore = { correct: c.fromCorrect, total: c.fromTotal, score: c.fromScore, ms: c.fromMs };
  const to: ChallengeScore = { correct: c.toCorrect, total: c.toTotal ?? c.fromTotal, score: c.toScore, ms: c.toMs ?? 0 };
  const d = compareScores(from, to);
  if (d === 0) return 'draw';
  return (d > 0) === (uid === c.from) ? 'won' : 'lost';
}

/** Score as stored: whole numbers, accuracy as a percentage. */
export function toStored(s: ChallengeScore): ChallengeScore {
  return { correct: Math.max(0, Math.round(s.correct)), total: Math.max(1, Math.round(s.total)), score: Math.max(0, Math.min(100, Math.round(s.score * 100))), ms: Math.max(0, Math.round(s.ms)) };
}
