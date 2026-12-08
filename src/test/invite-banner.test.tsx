import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { InviteBanner } from '@/components/multiplayer/InviteBanner';

const social = vi.hoisted(() => ({
  deleteMatchInvite: vi.fn().mockResolvedValue(undefined),
  watchMatchInvites: vi.fn((_uid: string, cb: (i: unknown[]) => void) => {
    cb([{ id: 'ABC234~me', from: 'f1', to: 'me', fromName: 'Sanne', code: 'ABC234', mode: 'flags', createdAt: Date.now() }]);
    return () => {};
  }),
}));
vi.mock('@/state/social', () => social);
vi.mock('@/state/auth', () => ({ useAuth: (sel: (s: unknown) => unknown) => sel({ user: { uid: 'me' } }) }));

function Where() { const l = useLocation(); return <div data-testid="where">{l.pathname + l.search}</div>; }

describe('friend match invites', () => {
  it('shows an invite from a friend and opens the match when accepted', async () => {
    render(<MemoryRouter><InviteBanner /><Routes><Route path="*" element={<Where />} /></Routes></MemoryRouter>);
    expect(await screen.findByText(/Sanne daagt je uit voor Vlaggenrace/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Meedoen' }));
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/multiplayer?join=ABC234&go=1'));
    await waitFor(() => expect(social.deleteMatchInvite).toHaveBeenCalledWith('ABC234~me'));
    await waitFor(() => expect(screen.queryByText(/Sanne daagt je uit/)).toBeNull());
  });
});
