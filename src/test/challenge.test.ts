import { describe, it, expect } from 'vitest';
import { challengeable, challengeConfig, challengeOutcome, challengeQuiz, challengeUrl, type Challenge } from '@/lib/challenge';
import type { QuizConfig } from '@/lib/quiz/types';

const cfg: QuizConfig = { mode: 'flags', variant: 'flag-to-country', region: 'europe', difficulty: 'medium', gameMode: 'normal', count: 10, timeLimit: 90, input: 'choice' };
const base: Challenge = { id: 'x1', from: 'alice', to: 'bob', fromName: 'Alice', toName: 'Bob', quiz: '', fromCorrect: 7, fromTotal: 10, fromScore: 70, fromMs: 40000, createdAt: 0 };

describe('friend challenges', () => {
  it('only allows quizzes with a fixed set of questions', () => {
    expect(challengeable(cfg)).toBe(true);
    expect(challengeable({ ...cfg, gameMode: 'survival' })).toBe(false);
    expect(challengeable({ ...cfg, difficulty: 'adaptive' })).toBe(false);
    expect(challengeable({ ...cfg, region: 'weak' })).toBe(false);
    expect(challengeable({ ...cfg, daily: '2026-12-16' })).toBe(false);
    expect(challengeable({ ...cfg, mode: 'blitz' })).toBe(false);
  });
  it('stores the settings with the seed and rebuilds the same quiz', () => {
    const quiz = challengeQuiz(cfg, 'c:abc');
    expect(quiz).not.toContain('start=');
    const back = challengeConfig({ id: 'x1', quiz })!;
    expect(back).toMatchObject({ mode: 'flags', variant: 'flag-to-country', region: 'europe', difficulty: 'medium', count: 10, seed: 'c:abc', challenge: 'x1' });
    expect(challengeUrl({ id: 'x1', quiz })).toContain('challenge=x1');
  });
  it('compares correct answers, then score, then time', () => {
    expect(challengeOutcome(base, 'alice')).toBe('waiting');
    expect(challengeOutcome({ ...base, toCorrect: 8, toTotal: 10, toScore: 80, toMs: 90000 }, 'bob')).toBe('won');
    expect(challengeOutcome({ ...base, toCorrect: 8, toTotal: 10, toScore: 80, toMs: 90000 }, 'alice')).toBe('lost');
    expect(challengeOutcome({ ...base, toCorrect: 7, toTotal: 10, toScore: 70, toMs: 30000 }, 'bob')).toBe('won');
    expect(challengeOutcome({ ...base, toCorrect: 7, toTotal: 10, toScore: 70, toMs: 40000 }, 'alice')).toBe('draw');
  });
});
