/** Deterministic PRNG (mulberry32). */
export type RNG = (() => number) & { /** internal state: `mulberry32(rng.state())` continues the same sequence */ state?: () => number };
export function mulberry32(seed: number): RNG {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Object.assign(next, { state: () => a });
}
export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export const seeded = (key: string) => mulberry32(hashString(key));
export const randomRng = (): RNG => mulberry32((Math.random() * 2 ** 32) >>> 0);

export function shuffle<T>(arr: readonly T[], rng: RNG = Math.random): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export function sample<T>(arr: readonly T[], n: number, rng: RNG = Math.random): T[] { return shuffle(arr, rng).slice(0, n); }
export function pick<T>(arr: readonly T[], rng: RNG = Math.random): T { return arr[Math.floor(rng() * arr.length)]; }
/** Weighted pick; weights must be >= 0. */
export function weightedPick<T>(arr: readonly T[], weight: (t: T) => number, rng: RNG = Math.random): T {
  const ws = arr.map(weight);
  const total = ws.reduce((a, b) => a + b, 0);
  if (total <= 0) return pick(arr, rng);
  let r = rng() * total;
  for (let i = 0; i < arr.length; i++) { r -= ws[i]; if (r <= 0) return arr[i]; }
  return arr[arr.length - 1];
}

/** Local calendar date key, e.g. 2026-11-29 */
export function dayKey(d: Date = new Date()): string {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}
export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + n));
}
export function daysBetween(a: string, b: string): number {
  const [y1, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}
