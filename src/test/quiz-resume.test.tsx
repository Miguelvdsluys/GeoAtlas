import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AtlasContextProvider } from '@/data/atlas';
import { loadTestAtlas } from './fixtures';
import { levelById, levelConfig } from '@/lib/levels';
import { emptyProgress, useProgress } from '@/state/progress';
import { mulberry32, seeded } from '@/lib/random';
import { RESUME_STORE, loadResume, resumeInfo, resumeKey } from '@/lib/quiz/resume';
import type { QuizConfig } from '@/lib/quiz/types';

vi.mock('@/state/auth', () => ({ useAuth: (select: (s: unknown) => unknown) => select({ user: null }) }));

beforeEach(() => {
  cleanup();
  localStorage.removeItem(RESUME_STORE);
  useProgress.getState().replace(emptyProgress());
});

describe('resume helpers', () => {
  it('a seeded rng continues the same sequence from its state', () => {
    const a = seeded('daily:2026-12-20');
    a(); a(); a();
    const b = mulberry32(a.state!());
    expect([b(), b(), b()]).toEqual([a(), a(), a()]);
  });

  it('only fixed-length quizzes can be continued', () => {
    const base: QuizConfig = { mode: 'flags', variant: 'flag-to-country', region: 'world', difficulty: 'medium', gameMode: 'normal', count: 10, timeLimit: 0, input: 'choice' };
    expect(resumeKey({ ...base, daily: '2026-12-20' })).toBe('daily:2026-12-20');
    expect(resumeKey({ ...base, gameMode: 'survival' })).toBeNull();
    expect(resumeKey({ ...base, seed: 'c:1' })).toBe(resumeKey({ ...base, seed: 'c:2' }));
  });
});

async function play(cfg: QuizConfig, answers: number) {
  const { QuizRunner } = await import('@/components/quiz/QuizRunner');
  const onExit = vi.fn();
  const view = render(<MemoryRouter><AtlasContextProvider value={loadTestAtlas()}><QuizRunner cfg={cfg} onExit={onExit} /></AtlasContextProvider></MemoryRouter>);
  const titles: string[] = [];
  for (let i = 0; i < answers; i++) {
    // the previous question may still be fading out: use the newest one
    const option = await waitFor(() => {
      const b = document.querySelector<HTMLButtonElement>('.quiz-option:not(:disabled)');
      expect(b).toBeTruthy();
      return b!;
    });
    titles.push(option.closest('.quiz-question')?.textContent ?? '');
    fireEvent.click(option);
    fireEvent.click(await screen.findByTestId('quiz-next'));
  }
  return { view, onExit, titles };
}

describe('leaving a quiz halfway', () => {
  it('keeps the level and continues at the next question, without a score in between', async () => {
    const cfg = levelConfig(levelById('flags:2')!);
    const first = await play(cfg, 2);
    fireEvent.click(screen.getByRole('button', { name: 'Quiz stoppen' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Later verder' }));
    expect(first.onExit).toHaveBeenCalled();
    first.view.unmount();

    expect(useProgress.getState().levels?.[cfg.level!]).toBeUndefined();
    expect(resumeInfo(cfg)).toEqual({ answered: 2, total: 10 });

    await play(cfg, 0);
    expect(await screen.findByText('Je gaat verder bij vraag 3')).toBeTruthy();
  });

  it('a seeded quiz left by switching screens continues with the same questions', async () => {
    const cfg: QuizConfig = { mode: 'flags', variant: 'flag-to-country', region: 'europe', difficulty: 'beginner', gameMode: 'untimed', count: 6, timeLimit: 0, input: 'choice', seed: 'resume-test' };
    const straight = await play(cfg, 4);
    straight.view.unmount();
    localStorage.removeItem(RESUME_STORE);
    useProgress.getState().replace(emptyProgress());

    const part1 = await play(cfg, 2);
    part1.view.unmount(); // e.g. another tab or the app was closed: no score yet
    expect(useProgress.getState().quizzes).toHaveLength(0);
    expect(loadResume(resumeKey(cfg))?.done).toHaveLength(2);
    const part2 = await play(cfg, 2);
    expect([...part1.titles, ...part2.titles]).toEqual(straight.titles);
  });
});
