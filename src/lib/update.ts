/**
 * In-app update check for the sideloaded Android app.
 * Compares the build number baked in at build time with the latest release.
 * The repository is private, so the feed and live-update bundle are mirrored to Firebase Hosting (/update/) by the
 * hosting workflow; latest.json there has the same shape as GitHub's "latest release" API answer.
 */
import { registerPlugin } from '@capacitor/core';
import { isNative, platform } from './native';

export const REPO = 'Miguelvdsluys/GeoAtlas';
export const UPDATE_BASE = 'https://geoatlas-game.web.app/update';
/** APK download (GitHub release; only reachable while the repository is public). */
export const APK_URL = `https://github.com/${REPO}/releases/latest/download/GeoAtlas.apk`;
export const APP_ID = 'com.geoatlas.game';
export const PLAY_URL = `https://play.google.com/store/apps/details?id=${APP_ID}`;
/** Release feed (mirror on Firebase Hosting). Overridable at build time for the automated live-update test. */
export const FEED_URL: string = import.meta.env.VITE_UPDATE_FEED || `${UPDATE_BASE}/latest.json`;
export const CURRENT_VERSION_CODE = Number(import.meta.env.VITE_APP_VERSION_CODE) || 0;
export const CURRENT_VERSION_NAME: string = import.meta.env.VITE_APP_VERSION_NAME || 'dev';

export interface LatestRelease {
  versionCode: number;
  versionName: string;
  /** Fingerprint of the native layer the web bundle was built against */
  nativeHash?: string;
  /** Downloadable web bundle (live update) and its SHA-256 */
  bundleUrl?: string;
  bundleChecksum?: string;
  /** The APK of this release and its SHA-256 (in-app install when the native layer changed) */
  apkUrl?: string;
  apkChecksum?: string;
}

/** Fingerprint of the native layer this build runs on (set by CI). */
export const NATIVE_HASH: string = import.meta.env.VITE_NATIVE_HASH || '';

/** Extract the build number from a release (body line "versionCode: N", else the "1.0.N" in the title). */
export function parseRelease(r: { name?: string | null; body?: string | null; assets?: { name: string; browser_download_url: string }[] }): LatestRelease | null {
  const fromBody = r.body?.match(/versionCode:\s*(\d+)/);
  const fromName = r.name?.match(/(\d+)\.(\d+)\.(\d+)/);
  const code = fromBody ? Number(fromBody[1]) : fromName ? Number(fromName[3]) : NaN;
  if (!Number.isFinite(code)) return null;
  const nativeHash = r.body?.match(/nativeHash:\s*([0-9a-f]+)/)?.[1];
  const bundleChecksum = r.body?.match(/bundleChecksum:\s*([0-9a-f]{64})/)?.[1];
  const bundleUrl = r.assets?.find((a) => a.name === 'bundle.zip')?.browser_download_url;
  const apkChecksum = r.body?.match(/apkChecksum:\s*([0-9a-f]{64})/)?.[1];
  const apkUrl = r.assets?.find((a) => a.name === 'GeoAtlas.apk')?.browser_download_url;
  return {
    versionCode: code, versionName: fromName ? fromName[0] : `1.0.${code}`,
    ...(nativeHash ? { nativeHash } : {}), ...(bundleUrl ? { bundleUrl } : {}), ...(bundleChecksum ? { bundleChecksum } : {}),
    ...(apkUrl ? { apkUrl } : {}), ...(apkChecksum ? { apkChecksum } : {}),
  };
}

/** A newer build can be installed as a live update (no APK) when it targets the same native layer. */
export function canLiveUpdate(latest: LatestRelease | null, nativeHash = NATIVE_HASH): boolean {
  return !!latest && !!latest.bundleUrl && !!nativeHash && latest.nativeHash === nativeHash;
}

export function isNewer(latest: LatestRelease | null, current = CURRENT_VERSION_CODE): boolean {
  return !!latest && current > 0 && latest.versionCode > current;
}

/** Only the Android app installed from the APK can update itself this way. */
export const canSelfUpdate = isNative && platform === 'android';

const CACHE_KEY = 'geoatlas-update-check';
const CACHE_MS = 10 * 60 * 1000; // look again at most every 10 minutes

export async function fetchLatest(force = false): Promise<LatestRelease | null> {
  if (!force) {
    try {
      const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null') as { ts: number; latest: LatestRelease | null } | null;
      if (c && Date.now() - c.ts < CACHE_MS) return c.latest;
    } catch { /* ignore */ }
  }
  const res = await fetch(FEED_URL, { cache: 'no-store', headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const latest = parseRelease(await res.json());
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), latest })); } catch { /* ignore */ }
  return latest;
}

export type Distribution = 'play' | 'sideload' | 'web';
const DistributionPlugin = registerPlugin<{ get(): Promise<{ store: string }> }>('Distribution');
let distributionPromise: Promise<Distribution> | null = null;
/** How this app was distributed: the Google Play build updates its native layer through Play, never with an APK. */
export function getDistribution(): Promise<Distribution> {
  if (!isNative) return Promise.resolve('web');
  distributionPromise ??= DistributionPlugin.get()
    .then((r) => (r.store === 'play' ? 'play' : 'sideload') as Distribution)
    .catch(() => 'sideload' as Distribution); // apps from before the plugin existed are all sideloaded
  return distributionPromise;
}
