import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Simulate the Android app with build 20 and native fingerprint "abc".
vi.mock('@/lib/native', () => ({ isNative: true, platform: 'android', openExternal: vi.fn() }));
vi.stubEnv('VITE_APP_VERSION_CODE', '20');
vi.stubEnv('VITE_NATIVE_HASH', 'abc');

const lu = vi.hoisted(() => ({
  bundles: [] as string[], blocked: [] as string[], next: null as string | null, current: null as string | null, versionCode: '20',
  ready: vi.fn(async () => {}),
  getBundles: vi.fn(async () => ({ bundleIds: lu.bundles })),
  getBlockedBundles: vi.fn(async () => ({ bundleIds: lu.blocked })),
  downloadBundle: vi.fn(async ({ bundleId }: { bundleId: string }) => { lu.bundles.push(bundleId); }),
  setNextBundle: vi.fn(async ({ bundleId }: { bundleId: string }) => { lu.next = bundleId; }),
  getVersionCode: vi.fn(async () => ({ versionCode: lu.versionCode })),
  getCurrentBundle: vi.fn(async () => ({ bundleId: lu.current })),
  reset: vi.fn(async () => {}), reload: vi.fn(async () => {}),
}));
// Behave like a real Capacitor plugin proxy: every unknown property is a "native method", including `then`.
// Returning the proxy from a Promise/async function would therefore fail, exactly as on a phone.
vi.mock('@capawesome/capacitor-live-update', () => ({
  LiveUpdate: new Proxy(lu, {
    get(target, prop) {
      if (prop in target) return target[prop as keyof typeof target];
      return () => Promise.reject(new Error(`"LiveUpdate.${String(prop)}()" is not implemented on android`));
    },
  }),
}));

const release = (code: number, nativeHash = 'abc') => ({ versionCode: code, versionName: `1.0.${code}`, nativeHash, bundleUrl: `https://x/bundle-${code}.zip`, bundleChecksum: 'f'.repeat(64) });

describe('live update flow (simulated Android app, build 20)', () => {
  beforeEach(() => { lu.bundles = []; lu.blocked = []; lu.next = null; lu.current = null; lu.versionCode = '20'; vi.clearAllMocks(); });

  it('downloads a newer bundle with checksum and schedules it for the next start', async () => {
    const { prepareUpdate } = await import('@/lib/liveUpdate');
    expect(await prepareUpdate(release(21))).toBe('ready');
    expect(lu.downloadBundle).toHaveBeenCalledWith({ url: 'https://x/bundle-21.zip', bundleId: 'b21', checksum: 'f'.repeat(64) });
    expect(lu.next).toBe('b21');
  });
  it('does not download the same bundle twice', async () => {
    const { prepareUpdate } = await import('@/lib/liveUpdate');
    await prepareUpdate(release(21));
    await prepareUpdate(release(21));
    expect(lu.downloadBundle).toHaveBeenCalledTimes(1);
  });
  it('does nothing when already up to date', async () => {
    const { prepareUpdate } = await import('@/lib/liveUpdate');
    expect(await prepareUpdate(release(20))).toBe('none');
    expect(lu.downloadBundle).not.toHaveBeenCalled();
  });
  it('asks for a new APK when the native layer changed', async () => {
    const { prepareUpdate } = await import('@/lib/liveUpdate');
    expect(await prepareUpdate(release(21, 'other'))).toBe('needs-apk');
    expect(lu.downloadBundle).not.toHaveBeenCalled();
  });
  it('ignores a release built from older code (no native fingerprint)', async () => {
    const { prepareUpdate } = await import('@/lib/liveUpdate');
    expect(await prepareUpdate({ versionCode: 30, versionName: '1.0.30' })).toBe('none');
    expect(lu.downloadBundle).not.toHaveBeenCalled();
  });
  it('marks the bundle as working on start-up (prevents rollback)', async () => {
    const { liveUpdateReady } = await import('@/lib/liveUpdate');
    await liveUpdateReady();
    expect(lu.ready).toHaveBeenCalled();
    expect(lu.reset).not.toHaveBeenCalled();
  });
  it('drops a downloaded bundle that is older than a newly installed APK', async () => {
    const { liveUpdateReady } = await import('@/lib/liveUpdate');
    lu.current = 'b20';
    lu.versionCode = '25'; // APK 25 installed over a live-updated 20
    await liveUpdateReady();
    expect(lu.reset).toHaveBeenCalled();
    expect(lu.reload).toHaveBeenCalled();
  });
  it('keeps working offline: a failed download is reported, not swallowed silently', async () => {
    const { prepareUpdate } = await import('@/lib/liveUpdate');
    lu.downloadBundle.mockRejectedValueOnce(new Error('offline'));
    await expect(prepareUpdate(release(22))).rejects.toThrow('offline');
    expect(lu.next).toBeNull();
  });
  it('does not try a version again that was rolled back on this phone', async () => {
    const { prepareUpdate } = await import('@/lib/liveUpdate');
    lu.blocked = ['b21'];
    expect(await prepareUpdate(release(21))).toBe('none');
    expect(lu.downloadBundle).not.toHaveBeenCalled();
    expect(lu.next).toBeNull();
  });
});

describe('applying an update by itself while the app is in the background', () => {
  let visibility = 'visible';
  let stop = () => {};
  const show = (v: 'visible' | 'hidden') => { visibility = v; document.dispatchEvent(new Event('visibilitychange')); };
  beforeEach(() => {
    vi.resetModules(); // forget an update prepared by another test
    vi.clearAllMocks();
    vi.useFakeTimers();
    lu.bundles = []; lu.blocked = [];
    visibility = 'visible';
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility as DocumentVisibilityState);
    history.replaceState(null, '', '/');
    sessionStorage.clear();
  });
  afterEach(() => { stop(); vi.useRealTimers(); vi.restoreAllMocks(); document.body.innerHTML = ''; });
  const setup = async (update = true) => {
    const m = await import('@/lib/liveUpdate');
    lu.getBlockedBundles.mockImplementation(async () => ({ bundleIds: lu.blocked }));
    lu.getBundles.mockImplementation(async () => ({ bundleIds: lu.bundles }));
    if (update) await m.prepareUpdate(release(21));
    stop = m.applyWhenHidden();
    return m;
  };

  it('restarts a few seconds after the app is put away and returns to the same page', async () => {
    const m = await setup();
    history.replaceState(null, '', '/league');
    show('hidden');
    expect(lu.reload).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(3000);
    expect(lu.reload).toHaveBeenCalledTimes(1);
    history.replaceState(null, '', '/'); // the web view starts again at the root
    m.restorePage();
    expect(location.pathname).toBe('/league');
  });
  it('does nothing without a downloaded update', async () => {
    await setup(false);
    show('hidden');
    await vi.advanceTimersByTimeAsync(10000);
    expect(lu.reload).not.toHaveBeenCalled();
  });
  it('does not restart when the app is back within seconds', async () => {
    await setup();
    show('hidden');
    await vi.advanceTimersByTimeAsync(1000);
    show('visible');
    await vi.advanceTimersByTimeAsync(10000);
    expect(lu.reload).not.toHaveBeenCalled();
  });
  it.each(['/quizzes?start=1&mode=flags', '/multiplayer', '/travels', '/account', '/daily'])('never interrupts %s', async (url) => {
    await setup();
    history.replaceState(null, '', url);
    show('hidden');
    await vi.advanceTimersByTimeAsync(10000);
    expect(lu.reload).not.toHaveBeenCalled();
  });
  it('leaves an open dialog alone', async () => {
    await setup();
    document.body.innerHTML = '<div role="dialog"></div>';
    show('hidden');
    await vi.advanceTimersByTimeAsync(10000);
    expect(lu.reload).not.toHaveBeenCalled();
  });
});
