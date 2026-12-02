/**
 * Live updates for the Android app: new web bundles (screens, quizzes, data) are downloaded in the background
 * and applied on the next start — no APK needed. Only changes to the native layer still require a new APK.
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
  const { bundleIds } = await lu.getBundles();
  if (!bundleIds.includes(bundleId)) {
    await lu.downloadBundle({ url: latest!.bundleUrl!, bundleId, ...(latest!.bundleChecksum ? { checksum: latest!.bundleChecksum } : {}) });
  }
  await lu.setNextBundle({ bundleId });
  console.info(`[GeoAtlas] live update ready ${bundleId}`);
  return 'ready';
}

/** Restart the web view on the prepared bundle right away. */
export async function applyNow(): Promise<void> {
  const h = await liveUpdate();
  await h?.lu.reload();
}
