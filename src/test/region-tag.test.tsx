import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { RegionTag } from '@/components/quiz/RegionTag';

afterEach(cleanup);

describe('RegionTag', () => {
  it('shows the region of a quiz about one continent', () => {
    render(<RegionTag cfg={{ region: 'africa' }} />);
    expect(screen.getByTestId('quiz-region').textContent).toBe('Afrika');
  });
  it('adds the pool size of a level', () => {
    render(<RegionTag cfg={{ region: 'europe', poolSize: 20 }} />);
    expect(screen.getByTestId('quiz-region').textContent).toBe('Europa · 20 bekendste');
  });
  it('shows nothing for a plain world quiz or a practice set', () => {
    render(<><RegionTag cfg={{ region: 'world' }} /><RegionTag cfg={{ region: 'asia', focusIds: ['JPN'] }} /></>);
    expect(screen.queryByTestId('quiz-region')).toBeNull();
  });
});
