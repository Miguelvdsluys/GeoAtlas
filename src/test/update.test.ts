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
