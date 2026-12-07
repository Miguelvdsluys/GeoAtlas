import { describe, it, expect } from 'vitest';
import { parseRelease, isNewer } from '@/lib/update';

describe('in-app update check', () => {
  it('reads the build number from the release notes or title', () => {
    expect(parseRelease({ name: 'GeoAtlas Android 1.0.12', body: 'Nieuwste testversie\n\nversionCode: 12' })).toEqual({ versionCode: 12, versionName: '1.0.12' });
    expect(parseRelease({ name: 'GeoAtlas Android 1.0.7', body: 'oude release zonder regel' })).toEqual({ versionCode: 7, versionName: '1.0.7' });
    expect(parseRelease({ name: 'iets anders', body: '' })).toBeNull();
  });
  it('only reports newer builds', () => {
    expect(isNewer({ versionCode: 9, versionName: '1.0.9' }, 8)).toBe(true);
    expect(isNewer({ versionCode: 8, versionName: '1.0.8' }, 8)).toBe(false);
    expect(isNewer({ versionCode: 9, versionName: '1.0.9' }, 0)).toBe(false); // local/dev build: never nag
    expect(isNewer(null, 3)).toBe(false);
  });
});

describe('live updates', async () => {
  const { canLiveUpdate } = await import('@/lib/update');
  const release = {
    name: 'GeoAtlas Android 1.0.20',
    body: 'Nieuwste testversie\n\nversionCode: 20\nnativeHash: 8de4f66c785a0dd8\nbundleChecksum: ' + 'a'.repeat(64) + '\napkChecksum: ' + 'b'.repeat(64) + '\n',
    assets: [{ name: 'GeoAtlas.apk', browser_download_url: 'https://x/GeoAtlas.apk' }, { name: 'bundle.zip', browser_download_url: 'https://x/bundle.zip' }],
  };
  it('reads bundle url, checksum and native fingerprint from the release', () => {
    expect(parseRelease(release)).toEqual({ versionCode: 20, versionName: '1.0.20', nativeHash: '8de4f66c785a0dd8', bundleUrl: 'https://x/bundle.zip', bundleChecksum: 'a'.repeat(64), apkUrl: 'https://x/GeoAtlas.apk', apkChecksum: 'b'.repeat(64) });
  });
  it('only live-updates apps with the same native layer', () => {
    const l = parseRelease(release);
    expect(canLiveUpdate(l, '8de4f66c785a0dd8')).toBe(true);
    expect(canLiveUpdate(l, 'ffffffffffffffff')).toBe(false); // native change -> new APK
    expect(canLiveUpdate(l, '')).toBe(false); // local build without fingerprint
    expect(canLiveUpdate(parseRelease({ name: 'GeoAtlas Android 1.0.9', body: 'versionCode: 9' }), '8de4f66c785a0dd8')).toBe(false); // old release without bundle
  });
});

describe('distribution', () => {
  it('reports the browser build as web, so it never sends anyone to an APK or the Play Store', async () => {
    const { getDistribution } = await import('@/lib/update');
    expect(await getDistribution()).toBe('web');
  });
});
