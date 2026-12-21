/**
 * Native (Capacitor) integration. Every call is a no-op in the browser, so the web/PWA build is unaffected.
 */
import { Capacitor } from '@capacitor/core';

export const isNative = Capacitor.isNativePlatform();
export const platform = Capacitor.getPlatform(); // 'web' | 'android' | 'ios'

let started = false;
export async function initNative(navigateBack: () => boolean) {
  if (!isNative || started) return;
  started = true;
  document.documentElement.classList.add('native', `native-${platform}`);
  const [{ App }, { SplashScreen }] = await Promise.all([import('@capacitor/app'), import('@capacitor/splash-screen')]);
  // Android hardware back button: go back in the app, exit on the start screen.
  App.addListener('backButton', () => { if (!navigateBack()) void App.exitApp(); });
  void SplashScreen.hide({ fadeOutDuration: 250 });
}

export async function setStatusBar(dark: boolean) {
  if (!isNative) return;
  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    await StatusBar.setStyle({ style: Style.Dark }); // light text on our navy header in both themes
    if (platform === 'android') await StatusBar.setBackgroundColor({ color: dark ? '#07131f' : '#0b1b2b' });
  } catch { /* plugin unavailable */ }
}

export async function haptic(kind: 'success' | 'error' | 'light') {
  if (!isNative) return;
  try {
    const { Haptics, ImpactStyle, NotificationType } = await import('@capacitor/haptics');
    if (kind === 'light') await Haptics.impact({ style: ImpactStyle.Light });
    else await Haptics.notification({ type: kind === 'success' ? NotificationType.Success : NotificationType.Error });
  } catch { /* ignore */ }
}

/** Open an external URL in the system browser (in-app browser on native). */
export async function openExternal(url: string) {
  if (!isNative) { window.open(url, '_blank', 'noopener'); return; }
  const { Browser } = await import('@capacitor/browser');
  await Browser.open({ url });
}

/** True when the native Google sign-in plugin is part of this build (requires google-services.json). */
export const nativeGoogleAvailable = isNative && Capacitor.isPluginAvailable('FirebaseAuthentication');
