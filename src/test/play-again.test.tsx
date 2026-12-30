import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AtlasContextProvider } from '@/data/atlas';
import { loadTestAtlas } from './fixtures';
import { QuizRunner } from '@/components/quiz/QuizRunner';
import { AllCountries } from '@/components/quiz/AllCountries';
import { levelById, levelConfig } from '@/lib/levels';
import { emptyProgress, useProgress } from '@/state/progress';
import type { QuizConfig } from '@/lib/quiz/types';

vi.mock('@/state/auth', () => ({ useAuth: (select: (s: unknown) => unknown) => select({ user: null }) }));
vi.mock('@/lib/sound', () => ({ sfx: { correct: () => {}, wrong: () => {}, finish: () => {}, unlock: () => {} } }));
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

const atlas = loadTestAtlas();
const wrap = (ui: JSX.Element) => render(<AtlasContextProvider value={atlas}><MemoryRouter>{ui}</MemoryRouter></AtlasContextProvider>);
const flags: QuizConfig = { mode: 'flags', variant: 'flag-to-country', region: 'world', difficulty: 'medium', gameMode: 'normal', count: 2, timeLimit: 0, input: 'choice' };

/** Answers one question and stops, so the results are on screen. */
async function finishQuiz(cfg: QuizConfig) {
  const onRestart = vi.fn();
  wrap(<QuizRunner cfg={cfg} onExit={() => {}} onRestart={onRestart} />);
  for (let i = 0; i < cfg.count; i++) {
    fireEvent.click(await waitFor(() => { const b = document.querySelector<HTMLButtonElement>('.quiz-option:not(:disabled)'); expect(b).toBeTruthy(); return b!; }));
    fireEvent.click(await screen.findByTestId('quiz-next'));
  }
  await screen.findByTestId('share-result');
  return onRestart;
}

beforeEach(() => { cleanup(); localStorage.clear(); useProgress.getState().replace(emptyProgress()); });

describe('play again on the results', () => {
  it('starts the same quiz with new questions, once on the screen', async () => {
    const onRestart = await finishQuiz(flags);
    expect(screen.getAllByText('Opnieuw spelen')).toHaveLength(1);
    fireEvent.click(screen.getByTestId('play-again'));
    expect(onRestart).toHaveBeenCalledWith(expect.objectContaining({ mode: 'flags', count: 2, seed: undefined }));
  });

  it('replays the same level', async () => {
    const cfg = { ...levelConfig(levelById('flags:1')!), count: 2 };
    const onRestart = await finishQuiz(cfg);
    fireEvent.click(screen.getByTestId('play-again'));
    expect(onRestart).toHaveBeenCalledWith(expect.objectContaining({ level: 'flags:1', seed: cfg.seed }));
  });

  it('a challenge of a friend is played on as an ordinary quiz', async () => {
    const onRestart = await finishQuiz({ ...flags, challenge: 'x1', seed: 'c:abc' });
    fireEvent.click(screen.getByTestId('play-again'));
    expect(onRestart).toHaveBeenCalledWith(expect.objectContaining({ challenge: undefined, seed: undefined }));
  });

  it('"Alle landen" has the button too', () => {
    const cfg: QuizConfig = { ...flags, mode: 'all-countries', variant: 'default', region: 'europe', count: 0, timeLimit: 300, input: 'type' };
    const onRestart = vi.fn();
    wrap(<AllCountries cfg={cfg} onExit={() => {}} onRestart={onRestart} />);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Frankrijk' } });
    fireEvent.click(screen.getByRole('button', { name: 'Quiz stoppen' }));
    fireEvent.click(screen.getByTestId('play-again'));
    expect(onRestart).toHaveBeenCalledWith(cfg);
  });
});
