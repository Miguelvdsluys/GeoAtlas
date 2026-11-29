/**
 * In-app update check for the sideloaded Android app.
 * Compares the build number baked in at build time with the latest GitHub release.
 */
import { isNative, platform } from './native';

export const REPO = 'Miguelvdsluys/GeoAtlas';
export const APK_URL = `https://github.com/${REPO}/releases/latest/download/GeoAtlas.apk`;
export const CURRENT_VERSION_CODE = Number(import.meta.env.VITE_APP_VERSION_CODE) || 0;
export const CURRENT_VERSION_NAME: string = import.meta.env.VITE_APP_VERSION_NAME || 'dev';

export interface LatestRelease { versionCode: number; versionName: string }

/** Extract the build number from a release (body line "versionCode: N", else the "1.0.N" in the title). */
export function parseRelease(r: { name?: string | null; body?: string | null }): LatestRelease | null {
  const fromBody = r.body?.match(/versionCode:\s*(\d+)/);
  const fromName = r.name?.match(/(\d+)\.(\d+)\.(\d+)/);
  const code = fromBody ? Number(fromBody[1]) : fromName ? Number(fromName[3]) : NaN;
  if (!Number.isFinite(code)) return null;
  return { versionCode: code, versionName: fromName ? fromName[0] : `1.0.${code}` };
}

export function isNewer(latest: LatestRelease | null, current = CURRENT_VERSION_CODE): boolean {
  return !!latest && current > 0 && latest.versionCode > current;
}

/** Only the Android app installed from the APK can update itself this way. */
export const canSelfUpdate = isNative && platform === 'android';

const CACHE_KEY = 'geoatlas-update-check';
const CACHE_MS = 3 * 60 * 60 * 1000;

export async function fetchLatest(force = false): Promise<LatestRelease | null> {
  if (!force) {
    try {
      const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null') as { ts: number; latest: LatestRelease | null } | null;
      if (c && Date.now() - c.ts < CACHE_MS) return c.latest;
    } catch { /* ignore */ }
  }
  const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const latest = parseRelease(await res.json());
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), latest })); } catch { /* ignore */ }
  return latest;
}
