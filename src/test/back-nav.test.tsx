import { describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { useBackHandler, runBackHandlers } from '@/hooks/useBackHandler';
import { navOwner, QUIZ_ROUTES } from '@/components/layout/Shell';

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
