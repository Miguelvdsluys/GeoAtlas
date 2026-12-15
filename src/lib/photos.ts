import PHOTOS from '@/data/photos.json';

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
