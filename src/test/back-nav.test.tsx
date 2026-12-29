import { beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import { Modal, PageHeader } from '@/components/ui';
import { useBackHandler, runBackHandlers } from '@/hooks/useBackHandler';
import { navOwner, parentRoute, QUIZ_ROUTES } from '@/lib/navRoutes';

describe('phone back button inside a page', () => {
  it('closes the innermost open screen first, and nothing when none is open', () => {
    const log: string[] = [];
    function Inner({ on }: { on: boolean }) { useBackHandler(on && (() => { log.push('inner'); })); return null; }
    function Outer({ inner }: { inner: boolean }) { useBackHandler(() => { log.push('outer'); }); return <Inner on={inner} />; }
    const { rerender } = render(<Outer inner />);
    expect(runBackHandlers()).toBe(true);
    expect(log).toEqual(['inner']);
    rerender(<Outer inner={false} />);
    runBackHandlers();
    expect(log).toEqual(['inner', 'outer']);
    cleanup();
    expect(runBackHandlers()).toBe(false);
  });
  it('passes the press on when a screen returns false', () => {
    const log: string[] = [];
    function Inner() { useBackHandler(() => { log.push('inner'); return false; }); return null; }
    function Outer() { useBackHandler(() => { log.push('outer'); }); return <Inner />; }
    render(<Outer />);
    expect(runBackHandlers()).toBe(true);
    expect(log).toEqual(['inner', 'outer']);
    cleanup();
  });
});

describe('bottom navigation', () => {
  it('keeps the games under Quizzen', () => {
    for (const r of ['/hop', '/flag-draw', '/lines', '/world-trip', '/ghost', '/clock', '/antipode', '/puzzle', '/conquest']) expect(navOwner(r)).toBe('/quizzes');
    expect(QUIZ_ROUTES).not.toContain('/travels');
    expect(navOwner('/friends')).toBe('/friends');
  });
});

describe('"Terug" on the screen', () => {
  const Where = () => { const l = useLocation(); return <output>{l.pathname + l.search}</output>; };
  const App = () => (
    <BrowserRouter>
      <Where />
      <Routes>
        <Route path="/learn" element={<><PageHeader title="Leren" /><Link to="/lines">open</Link></>} />
        <Route path="*" element={<PageHeader title="Spel" />} />
      </Routes>
    </BrowserRouter>
  );
  beforeEach(() => { cleanup(); });
  const at = () => screen.getByRole('status').textContent;

  it('goes to the page you came from', async () => {
    window.history.replaceState(null, '', '/learn');
    render(<App />);
    expect(screen.queryByTestId('back')).toBeNull(); // a page of the bottom bar needs no back button
    fireEvent.click(screen.getByText('open'));
    expect(at()).toBe('/lines');
    fireEvent.click(screen.getByTestId('back'));
    await screen.findByText('Leren');
    expect(at()).toBe('/learn');
  });
  it('goes to the page above when the app opened on this one', () => {
    window.history.replaceState(null, '', '/lines');
    render(<App />);
    fireEvent.click(screen.getByTestId('back'));
    expect(at()).toBe('/quizzes');
  });
  it('knows the page above every kind of link', () => {
    expect(parentRoute('/quizzes', '?mode=flags&start=1')).toBe('/quizzes');
    expect(parentRoute('/mixups', '?pair=A~B')).toBe('/mixups');
    expect(parentRoute('/mixups')).toBe('/quizzes');
    expect(parentRoute('/atlas', '?c=NLD')).toBe('/');
  });
  it('closes a dialog before the screen under it, one per press', () => {
    const log: string[] = [];
    function Late() { useBackHandler(() => { log.push('screen'); }); return null; }
    render(<><Modal open onClose={() => log.push('dialog')} title="x">x</Modal><Late /></>);
    act(() => { runBackHandlers(); });
    expect(log).toEqual(['dialog']);
  });
});
