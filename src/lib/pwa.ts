/**
 * Website (PWA) updates: registers the service worker, checks for a new version whenever the site is opened or
 * comes back to the foreground, and reloads into it right after opening the site or else once the tab goes to the
 * background, so visitors never keep an old version and a quiz is never interrupted. Not used in the native app, which updates through live updates.
 */
import { registerSW } from 'virtual:pwa-register';
import { isNative } from './native';

export function initPwa() {
  if (isNative || import.meta.env.MODE === 'app' || !('serviceWorker' in navigator)) return;
  const update = registerSW({
    immediate: true,
    // A new version is installed and waiting: without this it would wait until every GeoAtlas tab is closed.
    onNeedRefresh() {
      const justOpened = performance.now() < 15_000;
      if (justOpened || document.visibilityState === 'hidden') { void update(); return; }
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void update(); });
    },
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      const check = () => { if (navigator.onLine) void reg.update().catch(() => undefined); };
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
      setInterval(check, 30 * 60 * 1000);
    },
  });
}
