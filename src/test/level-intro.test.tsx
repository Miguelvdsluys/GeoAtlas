import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LevelIntro } from '@/components/quiz/LevelIntro';
import Quizzes from '@/pages/Quizzes';
import { AtlasContextProvider } from '@/data/atlas';
import { loadTestAtlas } from './fixtures';
import { levelById } from '@/lib/levels';
import { emptyProgress, useProgress } from '@/state/progress';

vi.mock('@/state/auth', () => ({ useAuth: (select: (s: unknown) => unknown) => select({ user: { uid: 'me' } }) }));
vi.mock('@/state/social', () => ({
  useSocialData: () => ({
    profile: { name: 'Atlas', active: true },
    requests: [
      { id: 'me~sam', from: 'me', to: 'sam', status: 'accepted' },
      { id: 'kim~me', from: 'kim', to: 'me', status: 'accepted' },
    ],
    people: {
      sam: { profile: { name: 'Sam', active: true }, levels: { 'flags:3': 90 } },
      kim: { profile: { name: 'Kim', active: true }, levels: {} },
    },
    error: null,
    loading: false,
  }),
}));

beforeEach(() => {
  cleanup();
  useProgress.getState().replace(emptyProgress());
});

describe('level intro', () => {
  it('explains the quiz and ranks friends who played the level', () => {
    const onStart = vi.fn();
    const def = levelById('flags:3')!;
    render(<MemoryRouter><LevelIntro def={def} onStart={onStart} onBack={() => {}} /></MemoryRouter>);
    expect(screen.getByText(/Vlaggenquiz · Level 4/)).toBeTruthy();
    expect(screen.getByText('Nog niet gespeeld')).toBeTruthy();
    const board = screen.getByRole('region', { name: 'Vrienden op dit level' });
    expect(board.textContent).toContain('Sam');
    expect(board.textContent).toContain('90%');
    expect(board.textContent).toMatch(/Kim.*nog niet gespeeld/);
    fireEvent.click(screen.getByText('Start level'));
    expect(onStart).toHaveBeenCalledWith(expect.objectContaining({ mode: 'flags', level: 'flags:3' }));
  });

  it('steps back from a level menu to the level overview of that quiz type, not to all quiz types', () => {
    render(<AtlasContextProvider value={loadTestAtlas()}><MemoryRouter initialEntries={['/quizzes']}><Quizzes /></MemoryRouter></AtlasContextProvider>);
    fireEvent.click(screen.getByText('Vlaggenquiz'));
    fireEvent.click(screen.getByRole('button', { name: /^Level 1:/ }));
    expect(screen.getByText(/Vlaggenquiz · Level 1/)).toBeTruthy();
    // the phone's back button sends Escape to the open dialog
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByText(/Vlaggenquiz · Level 1/)).toBeNull();
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Level 2:/ })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('level quiz', () => {
  it('does not skip a question when Next is tapped twice', async () => {
    const { QuizRunner } = await import('@/components/quiz/QuizRunner');
    const { levelConfig } = await import('@/lib/levels');
    const cfg = levelConfig(levelById('flags:2')!);
    render(<MemoryRouter><AtlasContextProvider value={loadTestAtlas()}><QuizRunner cfg={cfg} onExit={() => {}} /></AtlasContextProvider></MemoryRouter>);
    for (let i = 0; i < cfg.count; i++) {
      const opts = await screen.findAllByRole('button', { name: /.+/ });
      const choice = opts.find((b) => b.getAttribute('data-option') != null || b.className.includes('quiz-option'));
      fireEvent.click(choice ?? opts[opts.length - 1]);
      const nextBtn = await screen.findByTestId('quiz-next');
      fireEvent.click(nextBtn); fireEvent.click(nextBtn);
    }
    // all ten questions were asked and answered: the result shows x/10
    expect(await screen.findByText(/^\d+\/10$/)).toBeTruthy();
  });
});
