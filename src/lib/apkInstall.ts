/**
 * In-app installation of a new APK (only needed when the native layer changed; other updates are live updates).
 * Falls back to the browser download on app versions that do not have the native ApkInstaller plugin yet.
 */
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { openExternal } from './native';
import { APK_URL, PLAY_URL, getDistribution, type LatestRelease } from './update';

interface ApkInstallerPlugin {
  canInstall(): Promise<{ allowed: boolean }>;
  openInstallSettings(): Promise<void>;
  install(o: { url: string; sha256?: string }): Promise<void>;
  addListener(e: 'progress', cb: (p: { percent: number }) => void): Promise<PluginListenerHandle>;
}
const ApkInstaller = registerPlugin<ApkInstallerPlugin>('ApkInstaller');

export type ApkInstallResult = 'installer' | 'needs-permission' | 'browser' | 'store';

/** Downloads and opens the new APK in Android's installer; reports download progress in percent. */
export async function installApk(latest: LatestRelease | null, onProgress?: (pct: number) => void): Promise<ApkInstallResult> {
  if ((await getDistribution()) === 'play') {
    // Installed from Google Play: native updates come through the Play Store.
    await openExternal(PLAY_URL);
    return 'store';
  }
  let allowed: boolean;
  try {
    ({ allowed } = await ApkInstaller.canInstall());
  } catch {
    // Older app without the plugin: download through the browser as before.
    await openExternal(APK_URL);
    return 'browser';
  }
  if (!allowed) {
    await ApkInstaller.openInstallSettings();
    return 'needs-permission';
  }
  const sub = onProgress ? await ApkInstaller.addListener('progress', (p) => onProgress(p.percent)) : null;
  try {
    await ApkInstaller.install({ url: latest?.apkUrl ?? APK_URL, sha256: latest?.apkChecksum });
    return 'installer';
  } finally {
    await sub?.remove();
  }
}
