import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Settings from '@/pages/Settings';
import { AtlasContextProvider } from '@/data/atlas';
import { loadTestAtlas } from './fixtures';
const auth = vi.hoisted(() => ({ user: { name: 'Atlas', email: 'geo@example.com' }, sync: 'error', error: 'permission-denied' as string | null, init: () => {} }));
vi.mock('@/state/auth', () => ({ cloudEnabled: true, useAuth: () => auth }));
vi.mock('@/lib/native', () => ({ isNative: false, nativeGoogleAvailable: false, platform: 'web', openExternal: () => {} }));
const atlas = loadTestAtlas();
beforeEach(() => { cleanup(); auth.sync = 'error'; auth.error = 'permission-denied'; });
describe('sync failure details for signed-in users', () => {
  it('shows the Firestore permission error and guidance', () => {
    render(<MemoryRouter><AtlasContextProvider value={atlas}><Settings /></AtlasContextProvider></MemoryRouter>);
    expect(screen.getByRole('alert')).toHaveTextContent('Firebase weigert toegang');
    expect(screen.getByRole('alert')).toHaveTextContent('permission-denied');
  });
  it('keeps unknown error codes visible for diagnosis', () => {
    auth.error = 'unexpected-error';
    render(<MemoryRouter><AtlasContextProvider value={atlas}><Settings /></AtlasContextProvider></MemoryRouter>);
    expect(screen.getByRole('alert')).toHaveTextContent('Je voortgang staat nog op dit apparaat');
    expect(screen.getByRole('alert')).toHaveTextContent('unexpected-error');
  });
  it('does not show an old error after synchronization succeeds', () => {
    auth.sync = 'synced';
    render(<MemoryRouter><AtlasContextProvider value={atlas}><Settings /></AtlasContextProvider></MemoryRouter>);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
