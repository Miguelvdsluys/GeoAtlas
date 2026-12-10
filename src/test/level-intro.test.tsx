import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LevelIntro } from '@/components/quiz/LevelIntro';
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
    expect(screen.getByText(/Vlaggen · Level 3/)).toBeTruthy();
    expect(screen.getByText('Nog niet gespeeld')).toBeTruthy();
    const board = screen.getByRole('region', { name: 'Vrienden op dit level' });
    expect(board.textContent).toContain('Sam');
    expect(board.textContent).toContain('90%');
    expect(board.textContent).toMatch(/Kim.*nog niet gespeeld/);
    fireEvent.click(screen.getByText('Start level'));
    expect(onStart).toHaveBeenCalledWith(expect.objectContaining({ mode: 'flags', level: 'flags:3' }));
  });
});
