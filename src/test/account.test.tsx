import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import Account from '@/components/Account';

const auth = vi.hoisted(() => ({
  user: null, status: 'ready', error: null, sync: 'off',
  signIn: vi.fn().mockResolvedValue(undefined),
  signUp: vi.fn().mockResolvedValue(undefined),
  signInGoogle: vi.fn().mockResolvedValue(undefined),
  resetPassword: vi.fn().mockResolvedValue(undefined),
  init: vi.fn(),
}));
vi.mock('@/state/auth', () => ({ cloudEnabled: true, useAuth: () => auth }));
vi.mock('@/lib/native', () => ({ isNative: false, nativeGoogleAvailable: false, platform: 'web', openExternal: () => {} }));
beforeEach(() => { cleanup(); vi.clearAllMocks(); });

describe('account access', () => {
  it('signs in with email and password', async () => {
    render(<Account />);
    fireEvent.change(screen.getByLabelText('E-mailadres'), { target: { value: 'geo@example.com' } });
    fireEvent.change(screen.getByLabelText('Wachtwoord'), { target: { value: 'atlas123' } });
    fireEvent.submit(screen.getByLabelText('E-mailadres').closest('form')!);
    await waitFor(() => expect(auth.signIn).toHaveBeenCalledWith('geo@example.com', 'atlas123'));
  });
  it('creates an account with name, email and password', async () => {
    render(<Account />);
    fireEvent.click(screen.getByText('Registreren'));
    fireEvent.change(screen.getByLabelText('Naam'), { target: { value: 'Atlas' } });
    fireEvent.change(screen.getByLabelText('E-mailadres'), { target: { value: 'geo@example.com' } });
    fireEvent.change(screen.getByLabelText('Wachtwoord'), { target: { value: 'atlas123' } });
    fireEvent.submit(screen.getByLabelText('E-mailadres').closest('form')!);
    await waitFor(() => expect(auth.signUp).toHaveBeenCalledWith('geo@example.com', 'atlas123', 'Atlas'));
  });
  it('links to the privacy policy before you sign up', () => {
    render(<Account />);
    expect(screen.getByRole('link', { name: 'Privacybeleid' })).toHaveAttribute('href', 'https://geoatlas-game.web.app/privacy.html');
  });
  it('starts Google login', async () => {
    render(<Account />);
    fireEvent.click(screen.getByText('Doorgaan met Google'));
    await waitFor(() => expect(auth.signInGoogle).toHaveBeenCalledOnce());
  });
});
