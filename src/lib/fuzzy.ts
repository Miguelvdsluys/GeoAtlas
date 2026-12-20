/** Normalise free-text answers: case, accents, punctuation, common prefixes. */
export function normalize(s: string): string {
  return s
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’'`´]/g, '')
    .replace(/&/g, ' en ')
    .replace(/\b(the|de|het|la|le|les|el|al|republic of|republiek|rep|st|saint|sint|sankt)\b\.?/g, (m) => ({ st: 'saint', sint: 'saint', sankt: 'saint' } as Record<string, string>)[m.replace('.', '')] ?? '')
    .replace(/[^a-z0-9]+/g, '')
    .trim();
}

export function levenshtein(a: string, b: string, max = Infinity): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** Allowed typos grows with word length: 0 for <=3, 1 for <=6, 2 for <=10, else 3. */
export function tolerance(len: number): number {
  if (len <= 3) return 0;
  if (len <= 6) return 1;
  if (len <= 10) return 2;
  return 3;
}

export interface MatchResult<T> { item: T; exact: boolean; distance: number }

/**
 * Find the best candidate for a typed answer. Each candidate exposes several accepted spellings.
 * Returns null if nothing is within the typo tolerance.
 */
export function bestMatch<T>(input: string, items: readonly T[], spellings: (t: T) => string[]): MatchResult<T> | null {
  const q = normalize(input);
  if (!q) return null;
  let best: MatchResult<T> | null = null;
  for (const item of items) {
    for (const s of spellings(item)) {
      const n = normalize(s);
      if (!n) continue;
      if (n === q) return { item, exact: true, distance: 0 };
      const tol = tolerance(n.length);
      if (tol === 0) continue;
      const d = levenshtein(q, n, tol);
      if (d <= tol && (!best || d < best.distance)) best = { item, exact: false, distance: d };
    }
  }
  return best;
}

/** True if `input` is an accepted spelling of one of `accepted`. */
export function isAccepted(input: string, accepted: string[]): boolean {
  return bestMatch(input, [0], () => accepted) !== null;
}

/**
 * Light normalisation for autocomplete: only case, accents and punctuation. Unlike `normalize` it keeps words like
 * "de", "el", "rep" or "st", so a half-typed name ("El S", "Verenigde St", "Saint K") still matches.
 */
function loose(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
}

/**
 * Suggestions for autocomplete: exact names first (so "Congo" or "Guinee" is not taken for "Congo (DRC)" or
 * "Equatoriaal-Guinea" when you press Enter), then names that start with the input (shortest first), then names
 * that contain it. Both the full and the light normalisation are tried, so a country never drops out of the list
 * while you are still typing its name.
 */
export function suggest<T>(input: string, items: readonly T[], spellings: (t: T) => string[], limit = 6): T[] {
  const qs = [...new Set([normalize(input), loose(input)])].filter(Boolean);
  if (!qs.length) return [];
  const exact: T[] = [], starts: { it: T; q: number; len: number }[] = [], contains: T[] = [];
  for (const it of items) {
    const ss = [...new Set(spellings(it).flatMap((s) => [normalize(s), loose(s)]))].filter(Boolean);
    if (qs.some((q) => ss.includes(q))) exact.push(it);
    else {
      // The longest query form that matches counts: "Saint K" is "k" after normalize, but "saintk" is what you meant.
      let best: { q: number; len: number } | null = null;
      for (const q of qs) for (const s of ss) {
        if (s.startsWith(q) && (!best || q.length > best.q || (q.length === best.q && s.length < best.len))) best = { q: q.length, len: s.length };
      }
      if (best) starts.push({ it, ...best });
      else if (qs.some((q) => q.length >= 3 && ss.some((s) => s.includes(q)))) contains.push(it);
    }
  }
  starts.sort((a, b) => b.q - a.q || a.len - b.len);
  return [...exact, ...starts.map((s) => s.it), ...contains].slice(0, limit);
}
