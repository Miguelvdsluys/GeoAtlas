import { describe, expect, it } from 'vitest';
import { NAV } from '@/components/layout/Shell';

describe('weekly competition navigation', () => {
  it('has no menu tile of its own (reachable from the dashboard card only)', () => {
    expect(NAV.some((n) => n.to === '/league')).toBe(false);
  });
});
