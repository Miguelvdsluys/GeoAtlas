import { afterEach, expect, it, vi } from 'vitest';

const pwa = vi.hoisted(() => ({ update: vi.fn(), options: null as null | { onNeedRefresh: () => void } }));
vi.mock('virtual:pwa-register', () => ({ registerSW: (o: { onNeedRefresh: () => void }) => { pwa.options = o; return pwa.update; } }));
vi.mock('@/lib/native', () => ({ isNative: false }));
import { initPwa } from '@/lib/pwa';

const visibility = (v: string) => vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(v as DocumentVisibilityState);
afterEach(() => { vi.restoreAllMocks(); pwa.update.mockClear(); });

it('reloads into a new version when the site was just opened, but never during a quiz', () => {
  Object.defineProperty(navigator, 'serviceWorker', { value: {}, configurable: true });
  initPwa();
  visibility('visible');
  const now = vi.spyOn(performance, 'now').mockReturnValue(2_000);
  pwa.options!.onNeedRefresh();
  expect(pwa.update).toHaveBeenCalledTimes(1);

  now.mockReturnValue(600_000);
  pwa.options!.onNeedRefresh();
  expect(pwa.update).toHaveBeenCalledTimes(1);
  visibility('hidden');
  document.dispatchEvent(new Event('visibilitychange'));
  expect(pwa.update).toHaveBeenCalledTimes(2);
});
