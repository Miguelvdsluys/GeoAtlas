/**
 * Live updates for the Android app: new web bundles (screens, quizzes, data) are downloaded in the background
 * and applied by themselves: when the app is put away on a page where nothing can be lost, else on the next start. Only changes to the native layer still require a new APK.
 * Built on @capawesome/capacitor-live-update with bundles self-hosted as GitHub release assets.
 */
import { canSelfUpdate, canLiveUpdate, CURRENT_VERSION_CODE, isNewer, NATIVE_HASH, type LatestRelease } from './update';

type Plugin = typeof import('@capawesome/capacitor-live-update')['LiveUpdate'];
// NB: never resolve a Promise with a Capacitor plugin proxy itself: Promise resolution looks up `.then` on it, which
// the proxy treats as a native method call ("LiveUpdate.then() is not implemented"). Wrap it in an object instead.
let plugin: Promise<{ lu: Plugin } | null> | null = null;
function liveUpdate(): Promise<{ lu: Plugin } | null> {
  if (!plugin) {
    plugin = canSelfUpdate
      ? import('@capawesome/capacitor-live-update').then((m) => ({ lu: m.LiveUpdate })).catch(() => null)
      : Promise.resolve(null);
  }
  return plugin;
}

/**
 * Call once the app has rendered: tells the plugin the bundle works (otherwise it rolls back after 10 s),
 * and drops a downloaded bundle that is older than a freshly installed APK.
 */
export async function liveUpdateReady(): Promise<void> {
  const h = await liveUpdate();
  if (!h) return;
  const lu = h.lu;
  try {
    await lu.ready();
    console.info(`[GeoAtlas] running version ${CURRENT_VERSION_CODE}`);
    const [{ versionCode }, { bundleId }] = await Promise.all([lu.getVersionCode(), lu.getCurrentBundle()]);
    if (bundleId && CURRENT_VERSION_CODE > 0 && Number(versionCode) > CURRENT_VERSION_CODE) {
      await lu.reset();
      await lu.reload();
    }
  } catch { /* plugin not available in this build */ }
}

/** A downloaded update is waiting to be applied. */
let prepared = false;

export type UpdateOutcome = 'none' | 'ready' | 'needs-apk';

/** Download a newer bundle if possible and schedule it for the next start. */
export async function prepareUpdate(latest: LatestRelease | null): Promise<UpdateOutcome> {
  if (!isNewer(latest)) return 'none';
  // A release without native fingerprint was built from older code (e.g. a delayed CI run of an old commit):
  // never offer it to an app that already supports live updates.
  if (NATIVE_HASH && !latest!.nativeHash) { console.info('[GeoAtlas] ignoring release from older code'); return 'none'; }
  const h = await liveUpdate();
  const lu = h?.lu;
  if (!lu || !canLiveUpdate(latest)) { console.info('[GeoAtlas] update needs a new APK'); return 'needs-apk'; }
  const bundleId = `b${latest!.versionCode}`;
  // This version failed to start here before and was rolled back: wait for the next one instead of trying again.
  if ((await lu.getBlockedBundles()).bundleIds.includes(bundleId)) { console.info(`[GeoAtlas] skipping blocked bundle ${bundleId}`); return 'none'; }
  const { bundleIds } = await lu.getBundles();
  if (!bundleIds.includes(bundleId)) {
    await lu.downloadBundle({ url: latest!.bundleUrl!, bundleId, ...(latest!.bundleChecksum ? { checksum: latest!.bundleChecksum } : {}) });
  }
  await lu.setNextBundle({ bundleId });
  prepared = true;
  console.info(`[GeoAtlas] live update ready ${bundleId}`);
  return 'ready';
}

/** Restart the web view on the prepared bundle right away. */
export async function applyNow(): Promise<void> {
  const h = await liveUpdate();
  await h?.lu.reload();
}

/** Pages that only show things: restarting there while the app is out of sight loses no game, form or file import. */
const QUIET_PAGES = ['/', '/quizzes', '/discover', '/achievements', '/league'];
const RETURN_KEY = 'geoatlas-update-return';
/** Leaves time to save progress to the cloud first, and skips a quick peek at another app. */
const HIDDEN_MS = 3000;

function canRestartUnnoticed(): boolean {
  return document.visibilityState === 'hidden' && QUIET_PAGES.includes(location.pathname) && !location.search
    && !document.querySelector('[role="dialog"]');
}

/** Applies a downloaded update while the app is in the background, so nobody has to tap or notice anything. */
export function applyWhenHidden(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const onChange = () => {
    clearTimeout(timer);
    if (document.visibilityState !== 'hidden' || !prepared) return;
    timer = setTimeout(() => {
      if (!canRestartUnnoticed()) return;
      try { sessionStorage.setItem(RETURN_KEY, location.pathname); } catch { /* starts on the dashboard */ }
      void applyNow();
    }, HIDDEN_MS);
  };
  document.addEventListener('visibilitychange', onChange);
  return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', onChange); };
}

/** After a background update the web view starts at "/": go back to the page that was open. Call before rendering. */
export function restorePage(): void {
  try {
    const path = sessionStorage.getItem(RETURN_KEY);
    if (!path) return;
    sessionStorage.removeItem(RETURN_KEY);
    if (location.pathname === '/' && QUIET_PAGES.includes(path)) history.replaceState(null, '', path);
  } catch { /* storage unavailable */ }
}
