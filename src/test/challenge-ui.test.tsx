import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ChallengePicker from '@/components/challenge/ChallengePicker';

const mock = vi.hoisted(() => ({ send: vi.fn().mockResolvedValue(undefined) }));
vi.mock('@/state/auth', () => ({ useAuth: (select: (s: unknown) => unknown) => select({ user: { uid: 'me' } }) }));
vi.mock('@/state/social', () => ({
  useSocialData: () => ({
    profile: { name: 'Atlas', active: true },
    requests: [{ id: 'me~bob', from: 'me', to: 'bob', status: 'accepted' }, { id: 'eve~me', from: 'eve', to: 'me', status: 'pending' }],
    people: { bob: { profile: { name: 'Bob', active: true } }, eve: { profile: { name: 'Eve', active: true } } },
    loading: false, error: null,
  }),
  sendChallenge: mock.send,
}));
beforeEach(() => { cleanup(); vi.clearAllMocks(); });

describe('challenge picker', () => {
  it('lists only accepted friends and sends the quiz with your score', async () => {
    render(<MemoryRouter><ChallengePicker quiz="mode=flags&seed=c:abc" result={{ correct: 8, total: 10, score: 0.8, ms: 30000 }} /></MemoryRouter>);
    expect(screen.queryByRole('button', { name: /Eve/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Bob/ }));
    await waitFor(() => expect(mock.send).toHaveBeenCalledWith('bob', { from: 'Atlas', to: 'Bob' }, 'mode=flags&seed=c:abc', { correct: 8, total: 10, score: 0.8, ms: 30000 }));
    expect(await screen.findByText(/Uitdaging verstuurd/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Bob/ })).toBeDisabled();
  });
});
