import { describe, it, expect } from 'vitest';
import { COSMETICS, DEFAULT_LOOK, lookCtx, reqProgress, resolveLook, sharedLook, unlocked } from '@/lib/cosmetics';
import { AVATAR_STYLE } from '@/lib/cosmetics';
import { emptyProgress, mergeProgress } from '@/state/progress';
import { nl } from '@/i18n/nl';
import { en } from '@/i18n/en';
import { loadTestAtlas } from './fixtures';

const atlas = loadTestAtlas();

describe('profile cosmetics', () => {
  it('has a name in both languages for every item, and a style for every avatar', () => {
    for (const c of COSMETICS) {
      const key = `look.${c.kind}.${c.id}`;
      expect(nl).toHaveProperty([key]);
      expect(en).toHaveProperty([key]);
      if (c.kind === 'avatar') expect(AVATAR_STYLE[c.id]).toBeDefined();
    }
    expect(new Set(COSMETICS.map((c) => `${c.kind}:${c.id}`)).size).toBe(COSMETICS.length);
  });

  it('starts with the default look unlocked and the rest locked', () => {
    const ctx = lookCtx(emptyProgress(), atlas);
    for (const [kind, id] of [['avatar', DEFAULT_LOOK.avatar], ['frame', DEFAULT_LOOK.frame], ['banner', DEFAULT_LOOK.banner], ['title', DEFAULT_LOOK.title]])
      expect(unlocked(COSMETICS.find((c) => c.kind === kind && c.id === id)!, ctx)).toBe(true);
    expect(unlocked(COSMETICS.find((c) => c.id === 'platinum')!, ctx)).toBe(false);
  });

  it('measures progress towards an item and unlocks it', () => {
    const p = { ...emptyProgress(), xp: 50 * 10 * 9, streak: { current: 3, best: 15, lastDay: null }, achievements: { 'flag-master': 1 } };
    const ctx = lookCtx(p, atlas);
    expect(ctx.level).toBe(10);
    expect(reqProgress({ k: 'level', n: 20 }, ctx)).toBe(0.5);
    expect(reqProgress({ k: 'streak', n: 14 }, ctx)).toBe(1);
    expect(reqProgress({ k: 'ach', id: 'flag-master' }, ctx)).toBe(1);
    expect(reqProgress({ k: 'ach', id: 'capital-expert' }, ctx)).toBe(0);
  });

  it('counts quizzes played late at night and early in the morning', () => {
    const at = (h: number) => new Date(2026, 0, 5, h, 30).getTime();
    const quizzes = [at(23), at(1), at(6), at(12)].map((ts, i) => ({ id: `${i}`, ts }));
    const ctx = lookCtx({ ...emptyProgress(), quizzes } as never, atlas);
    expect(ctx.night).toBe(2);
    expect(ctx.early).toBe(1);
  });

  it('falls back to defaults for unknown choices and shares only unlocked items', () => {
    expect(resolveLook({ avatar: 'unknown-avatar', frame: 'gold', badges: ['nope', 'first-quiz'] })).toMatchObject({ avatar: 'globe', frame: 'gold', badges: ['first-quiz'] });
    const p = { ...emptyProgress(), look: { avatar: 'crown', frame: 'line', banner: 'night', title: 'newcomer', badges: ['first-quiz', 'streak-3'] }, achievements: { 'first-quiz': 1 } };
    expect(sharedLook(p, atlas)).toEqual({ avatar: 'globe', frame: 'line', banner: 'ocean', title: 'newcomer', badges: ['first-quiz'] });
  });

  it('keeps the newest look when progress from two devices is merged', () => {
    const a = { ...emptyProgress(), look: { avatar: 'map' }, updatedAt: 2 };
    const b = { ...emptyProgress(), look: { avatar: 'compass' }, updatedAt: 1 };
    expect(mergeProgress(a, b).look).toEqual({ avatar: 'map' });
    expect(mergeProgress(b, a).look).toEqual({ avatar: 'map' });
    expect(mergeProgress(emptyProgress(), emptyProgress())).not.toHaveProperty('look');
  });
});

describe('multiplayer history', () => {
  it('stores each finished match once, counts wins and podiums, and unlocks multiplayer items', async () => {
    const { useProgress, progressSnapshot } = await import('@/state/progress');
    useProgress.getState().reset();
    const m = (code: string, rank: number) => ({ code, ts: Date.now(), mode: 'flags', rank, players: 3, score: 4000, correct: 4, rounds: 5 });
    for (let i = 0; i < 5; i++) useProgress.getState().addMatch(m(`AAA23${i}`, 1));
    useProgress.getState().addMatch(m('AAA230', 1));
    useProgress.getState().addMatch(m('BBB234', 3));
    const p = progressSnapshot();
    expect(p.matches).toHaveLength(6);
    expect(p.counters).toMatchObject({ 'mp:played': 6, 'mp:wins': 5, 'mp:podium': 6 });
    const ctx = lookCtx(p, atlas);
    expect(unlocked(COSMETICS.find((c) => c.id === 'trophy')!, ctx)).toBe(true);
    expect(unlocked(COSMETICS.find((c) => c.id === 'champion')!, ctx)).toBe(false);
    const merged = mergeProgress(p, { ...emptyProgress(), matches: [m('CCC234', 2)] });
    expect(merged.matches?.map((x) => x.code)).toContain('CCC234');
    expect(merged.matches).toHaveLength(7);
  });
});
