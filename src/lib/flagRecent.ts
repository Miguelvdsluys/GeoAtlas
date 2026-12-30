/** The flags you were asked lately, in any flag game: free play leaves them out, so a new round brings new flags. */
const STORE = 'geoatlas-recent-flags';
const KEEP = 150;
/** Flag games that share this memory. */
const MODES = new Set(['flags', 'flag-type', 'flag-match', 'flag-color', 'flag-map', 'flag-minute']);
export const isFlagMode = (mode: string) => MODES.has(mode);

/** Country ids, the latest first. */
export function recentFlags(): string[] {
  try {
    const l = JSON.parse(localStorage.getItem(STORE) || '[]') as unknown;
    return Array.isArray(l) ? l.filter((x): x is string => typeof x === 'string') : [];
  } catch { return []; }
}
export function rememberFlags(ids: string[]) {
  try {
    localStorage.setItem(STORE, JSON.stringify([...new Set([...ids, ...recentFlags()])].slice(0, KEEP)));
  } catch { /* storage full or unavailable: flags may come back sooner */ }
}
