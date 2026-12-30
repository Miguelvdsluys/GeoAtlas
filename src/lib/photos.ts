import PHOTOS from '@/data/photos.json';
import COUNTRY_PHOTOS from '@/data/country-photos.json';

/**
 * Quiz photos are downloaded once from Wikipedia (scripts/fetch-photos.mjs) and served from the app's own hosting.
 * Until that has run, the index is empty and the photos come straight from Wikipedia.
 */
const index = PHOTOS as Record<string, { f: string; page: string }>;
const ready = Object.keys(index).length > 0;

/** Whether a photo can be shown for this Wikipedia title (always true before the photos were downloaded). */
export const hasPhoto = (title: string) => !ready || title in index;

/** The self-hosted photo for a title: its path under /photos and the Wikipedia page for the credit. */
export const localPhoto = (title: string): { file: string; page: string } | null => {
  const p = index[title];
  return p ? { file: `photos/${p.f}`, page: p.page } : null;
};

export interface CountryPhoto { file: string; page: string; nl: string; en: string }
const byCountry = COUNTRY_PHOTOS as Record<string, { f: string; page: string; nl: string; en: string }>;

/** The hand-picked photo of a country, if it has one. */
export function countryPhotoOf(id: string): CountryPhoto | null {
  const own = byCountry[id];
  return own ? { file: `photos/${own.f}`, page: own.page, nl: own.nl, en: own.en } : null;
}

/**
 * The photo at the top of a country's info panel. Hand-picked ones (scripts/curated/country-photos.mjs) go first, since
 * the lead photo of an article is sometimes a map or a satellite image; otherwise the country's first landmark.
 */
export function countryPhoto(c: { id: string; landmarks: { wiki: string; nl: string; en: string }[] }): CountryPhoto | null {
  const own = countryPhotoOf(c.id);
  if (own) return own;
  const l = c.landmarks[0];
  const p = l && localPhoto(l.wiki);
  return p ? { ...p, nl: l.nl, en: l.en } : null;
}
