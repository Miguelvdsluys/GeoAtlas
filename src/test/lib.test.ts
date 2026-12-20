import { describe, it, expect } from 'vitest';
import { normalize, levenshtein, bestMatch, isAccepted, suggest, tolerance } from '@/lib/fuzzy';
import { review, strength, levelOf, countryMastery, newItem, quality, priority } from '@/lib/srs';
import { levelFromXp, xpForLevel, answerXp, pinpointScore, rankOf, quizBonusXp } from '@/lib/xp';
import { distanceKm, shortestBorderPath, validateRoute, bearing, compass, subsolarPoint, distanceToGeometry, formatOffset } from '@/lib/geo';
import { mulberry32, shuffle, dayKey, addDays, daysBetween, seeded } from '@/lib/random';
import { loadTestAtlas } from './fixtures';

const atlas = loadTestAtlas();
const spell = (c: (typeof atlas.playable)[number]) => [c.name.nl, c.name.en, c.official.nl, c.official.en, ...c.alt];

describe('fuzzy answer matching', () => {
  it('normalises case, accents and punctuation', () => {
    expect(normalize('  Côte d’Ivoire ')).toBe(normalize('cote divoire'));
    expect(normalize('São Tomé')).toBe('saotome');
  });
  it('computes edit distance with an upper bound', () => {
    expect(levenshtein('kitten', 'sitting')).toBe(3);
    expect(levenshtein('abc', 'abcdefgh', 2)).toBeGreaterThan(2);
  });
  it('scales typo tolerance with length', () => {
    expect(tolerance(3)).toBe(0);
    expect(tolerance(6)).toBe(1);
    expect(tolerance(12)).toBe(3);
  });
  it('accepts Dutch, English, alternative names and small typos', () => {
    const nld = (q: string) => bestMatch(q, atlas.playable, spell)?.item.id;
    expect(nld('Nederland')).toBe('NLD');
    expect(nld('netherlands')).toBe('NLD');
    expect(nld('Holland')).toBe('NLD');
    expect(nld('Duitsland')).toBe('DEU');
    expect(nld('Duitsladn')).toBe('DEU');
    expect(nld('Ivoorkust')).toBe('CIV');
    expect(nld('Verenigde Staten')).toBe('USA');
    expect(nld('xyzzy')).toBeUndefined();
  });
  it('does not confuse short names', () => {
    expect(bestMatch('Mali', atlas.playable, spell)?.item.id).toBe('MLI');
    expect(bestMatch('Oman', atlas.playable, spell)?.item.id).toBe('OMN');
  });
  it('accepts capital exonyms and alternatives', () => {
    const nl = atlas.byId.get('NLD')!;
    const accepted = nl.capitals.flatMap((c) => [c.nl, c.en, ...c.alt]);
    expect(isAccepted('amsterdam', accepted)).toBe(true);
    expect(isAccepted('Den Haag', accepted)).toBe(true);
    const fr = atlas.byId.get('FRA')!.capitals.flatMap((c) => [c.nl, c.en, ...c.alt]);
    expect(isAccepted('Parijs', fr)).toBe(true);
    expect(isAccepted('Paris', fr)).toBe(true);
    expect(isAccepted('Lyon', fr)).toBe(false);
  });
  it('suggests by prefix', () => {
    const s = suggest('neder', atlas.playable, spell).map((c) => c.id);
    expect(s[0]).toBe('NLD');
  });
  it('keeps every country in the list while its name is typed (from 3 letters)', () => {
    // e.g. "Pakistan", "El S" (El Salvador), "Verenigde St" (VS), "Saint K" (Saint Kitts en Nevis)
    const plain = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
    const missing: string[] = [];
    for (const c of atlas.playable) for (const n of [c.name.nl, c.name.en]) {
      for (let i = 3; i <= n.length; i++) {
        const typed = n.slice(0, i);
        // only when the typed text fits at most 6 countries (not "Republic of", which starts dozens of official names)
        if (atlas.playable.filter((o) => spell(o).some((x) => plain(x).startsWith(plain(typed)))).length > 6) continue;
        if (!suggest(typed, atlas.playable, spell).includes(c)) missing.push(`${c.id} "${typed}"`);
      }
    }
    expect(missing).toEqual([]);
  });
});

describe('spaced repetition & mastery', () => {
  it('maps answers to SM-2 quality', () => {
    expect(quality({ score: 1, ms: 2000, hints: 0 })).toBe(5);
    expect(quality({ score: 1, ms: 9000, hints: 0 })).toBe(4);
    expect(quality({ score: 1, ms: 2000, hints: 1 })).toBe(3);
    expect(quality({ score: 0, ms: 2000, hints: 0 })).toBe(1);
  });
  it('one correct answer is not enough for green', () => {
    const s = review(undefined, { score: 1, ms: 2000, hints: 0 });
    expect(levelOf(strength(s), s.n)).toBe(2);
  });
  it('several consistent correct answers reach dark green', () => {
    let s = newItem();
    for (let i = 0; i < 6; i++) s = review(s, { score: 1, ms: 2000, hints: 0 }, Date.now());
    expect(levelOf(strength(s), s.n)).toBe(4);
  });
  it('a wrong answer is red and scheduled again soon', () => {
    const now = Date.now();
    const s = review(undefined, { score: 0, ms: 4000, hints: 0 }, now);
    expect(levelOf(strength(s, now), s.n)).toBe(1);
    expect(s.due - now).toBeLessThan(15 * 60 * 1000);
    expect(s.w).toBe(1);
  });
  it('intervals grow after successive successes', () => {
    let s = newItem();
    const ivs: number[] = [];
    for (let i = 0; i < 4; i++) { s = review(s, { score: 1, ms: 3000, hints: 0 }); ivs.push(s.iv); }
    expect(ivs[0]).toBe(1);
    expect(ivs[1]).toBe(3);
    expect(ivs[3]).toBeGreaterThan(ivs[2]);
  });
  it('strength decays when long overdue', () => {
    let s = newItem();
    for (let i = 0; i < 3; i++) s = review(s, { score: 1, ms: 3000, hints: 0 });
    const later = s.due + 60 * 86400000;
    expect(strength(s, later)).toBeLessThan(strength(s, s.due - 1));
  });
  it('aggregates country mastery over skills and prioritises weak items', () => {
    const items = { 'loc:NLD': review(undefined, { score: 1, ms: 1000, hints: 0 }), 'cap:NLD': review(undefined, { score: 0, ms: 1000, hints: 0 }) };
    const m = countryMastery(items, 'NLD');
    expect(m.attempts).toBe(2);
    expect(m.value).toBeGreaterThan(0);
    expect(priority(items['cap:NLD'])).toBeGreaterThan(priority(items['loc:NLD']));
    expect(countryMastery(items, 'BEL').level).toBe(0);
  });
});

describe('XP, levels and scoring', () => {
  it('computes levels from XP', () => {
    expect(xpForLevel(1)).toBe(0);
    expect(levelFromXp(0).level).toBe(1);
    expect(levelFromXp(100).level).toBe(2);
    expect(levelFromXp(299).level).toBe(2);
    expect(levelFromXp(300).level).toBe(3);
    expect(rankOf(1).id).toBe('traveller');
    expect(rankOf(30).id).toBe('master');
  });
  it('rewards difficulty, speed and streaks', () => {
    expect(answerXp(0, 'medium', 1000, 0)).toBe(0);
    expect(answerXp(1, 'expert', 1000, 0)).toBeGreaterThan(answerXp(1, 'beginner', 1000, 0));
    expect(answerXp(1, 'medium', 2000, 5)).toBeGreaterThan(answerXp(1, 'medium', 20000, 0));
    expect(answerXp(1, 'medium', 2000, 0, 1)).toBeLessThan(answerXp(1, 'medium', 2000, 0, 0));
    expect(quizBonusXp(1, 10)).toBeGreaterThan(quizBonusXp(0.5, 10));
  });
  it('pinpoint score decreases with distance', () => {
    expect(pinpointScore(10, 'medium')).toBe(1);
    expect(pinpointScore(300, 'medium')).toBeGreaterThan(pinpointScore(900, 'medium'));
    expect(pinpointScore(300, 'expert')).toBeLessThan(pinpointScore(300, 'beginner'));
    expect(pinpointScore(20000, 'medium')).toBe(0);
  });
});

describe('geography helpers', () => {
  it('measures great-circle distances', () => {
    const d = distanceKm([4.9, 52.37], [2.35, 48.86]); // Amsterdam – Paris
    expect(d).toBeGreaterThan(420);
    expect(d).toBeLessThan(440);
  });
  it('computes bearings', () => {
    expect(compass(bearing([0, 0], [0, 10]))).toBe('N');
    expect(compass(bearing([0, 0], [10, 0]))).toBe('E');
  });
  it('finds the shortest land route', () => {
    const b = (id: string) => atlas.byId.get(id)?.borders ?? [];
    const p = shortestBorderPath('NLD', 'ESP', b)!;
    expect(p[0]).toBe('NLD');
    expect(p[p.length - 1]).toBe('ESP');
    expect(p.length).toBe(4);
    expect(shortestBorderPath('NLD', 'AUS', b)).toBeNull();
    expect(validateRoute(['NLD', 'BEL', 'FRA', 'ESP'], 'NLD', 'ESP', b).valid).toBe(true);
    expect(validateRoute(['NLD', 'FRA', 'ESP'], 'NLD', 'ESP', b)).toEqual({ valid: false, brokenAt: 1 });
  });
  it('measures distance to polygons (zero inside)', () => {
    const nl = atlas.shapeById.get('NLD')!.geometry;
    expect(distanceToGeometry([5.3, 52.1], nl)).toBe(0);
    expect(distanceToGeometry([2.35, 48.86], nl)).toBeGreaterThan(200);
  });
  it('places the sun near the equator at the equinox and formats offsets', () => {
    const [, lat] = subsolarPoint(new Date(Date.UTC(2025, 2, 20, 12)));
    expect(Math.abs(lat)).toBeLessThan(1);
    expect(formatOffset(60)).toBe('UTC+01:00');
    expect(formatOffset(-330)).toBe('UTC−05:30');
  });
});

describe('randomness & dates', () => {
  it('seeded RNG is deterministic', () => {
    expect(mulberry32(42)()).toBe(mulberry32(42)());
    expect(shuffle([1, 2, 3, 4, 5], seeded('a'))).toEqual(shuffle([1, 2, 3, 4, 5], seeded('a')));
  });
  it('handles calendar days', () => {
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(daysBetween('2026-01-01', '2026-01-31')).toBe(30);
    expect(dayKey(new Date(2026, 10, 29))).toBe('2026-11-29');
  });
});
