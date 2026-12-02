import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { useGameScreen } from '@/hooks/useGameScreen';
afterEach(cleanup);
function Screen({ active }: { active: boolean }) {
  useGameScreen(active);
  return null;
}
it('hides navigation only while games are active and restores it on results/unmount', () => {
  const a = render(<Screen active />);
  const b = render(<Screen active />);
  expect(document.documentElement.dataset.playing).toBe('true');
  a.unmount();
  expect(document.documentElement.dataset.playing).toBe('true');
  b.rerender(<Screen active={false} />);
  expect(document.documentElement.dataset.playing).toBeUndefined();
  b.rerender(<Screen active />);
  b.unmount();
  expect(document.documentElement.dataset.playing).toBeUndefined();
});
