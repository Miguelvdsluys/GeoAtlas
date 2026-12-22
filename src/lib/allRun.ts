/**
 * Best run of "Alle landen" per region and time limit: most countries named, then the fastest. Kept as one record
 * (records keep the highest value and merge across devices that way), and shared with friends in the levels document.
 */
const SPAN = 10_000_000; // more than the longest run (20 min = 1 200 000 ms)

export const allRunKey = (region: string, limit: number) => `allrun:${region}:${limit}`;
/** Key in the shared levels document (never a level id, and ignored by older app versions). */
export const allShareKey = (region: string, limit: number) => `all:${region}:${limit}`;

export function encodeAllRun(named: number, ms: number): number {
  return Math.max(0, Math.round(named)) * SPAN + (SPAN - 1 - Math.min(SPAN - 1, Math.max(0, Math.round(ms))));
}
export function decodeAllRun(v: number | undefined): { named: number; ms: number } | null {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) return null;
  return { named: Math.floor(v / SPAN), ms: SPAN - 1 - (v % SPAN) };
}
