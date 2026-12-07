/**
 * Website (PWA) updates: registers the service worker, checks for a new version whenever the site is opened or
 * comes back to the foreground, and reloads into it as soon as it is installed, so visitors never keep an old
 * version. Not used in the native app, which updates through live updates.
 */
import { registerSW } from 'virtual:pwa-register';
import { isNative } from './native';

export function initPwa() {
  if (isNative || import.meta.env.MODE === 'app' || !('serviceWorker' in navigator)) return;
  registerSW({
    immediate: true,
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      const check = () => { if (navigator.onLine) void reg.update().catch(() => undefined); };
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
      setInterval(check, 30 * 60 * 1000);
    },
  });
}
