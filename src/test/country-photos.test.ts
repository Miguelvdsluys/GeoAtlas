import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import COUNTRY_PHOTOS from '@/data/country-photos.json';
import PHOTOS from '@/data/photos.json';
import { countryPhoto } from '@/lib/photos';
import { loadTestAtlas } from './fixtures';

const atlas = loadTestAtlas();

describe('country photos', () => {
  it('gives every country and territory a photo with a caption', () => {
    const countries = [...atlas.byId.values()].filter((c) => c.status !== 'special');
    expect(countries.length).toBeGreaterThan(230);
    expect(countries.filter((c) => !countryPhoto(c)).map((c) => c.id)).toEqual([]);
    for (const c of countries) {
      const p = countryPhoto(c)!;
      expect(p.nl, c.id).not.toBe('');
      expect(p.en, c.id).not.toBe('');
      expect(p.page, c.id).toMatch(/^https:\/\/(commons\.wikimedia|en\.wikipedia)\.org\/wiki\//);
      expect(existsSync(`public/${p.file}`), `${c.id} ${p.file}`).toBe(true);
    }
  });
  it('only lists photos for countries that exist, each photo once', () => {
    const entries = Object.entries(COUNTRY_PHOTOS);
    expect(entries.filter(([id]) => !atlas.byId.has(id))).toEqual([]);
    expect(new Set(entries.map(([, p]) => p.page)).size).toBe(entries.length);
    expect(Object.values(PHOTOS as Record<string, { f: string }>).filter((p) => !existsSync(`public/photos/${p.f}`))).toEqual([]);
  });
});
