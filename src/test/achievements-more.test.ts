import { describe, it, expect } from 'vitest';
import { ACHIEVEMENTS, newlyUnlocked } from '@/lib/achievements';
import { AVATAR_STYLE, COSMETICS } from '@/lib/cosmetics';
import { FRAME_STYLE, BANNER_STYLE } from '@/components/profile/Look';
import { hasIcon } from '@/components/Icon';
import { emptyProgress } from '@/state/progress';
import { nl } from '@/i18n/nl';
import { en } from '@/i18n/en';
import { loadTestAtlas } from './fixtures';

const atlas = loadTestAtlas();

describe('achievements', () => {
  it('has unique ids, a name and description in both languages and a known icon', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    for (const a of ACHIEVEMENTS) {
      for (const k of [`ach.${a.id}.name`, `ach.${a.id}.desc`]) { expect(nl).toHaveProperty([k]); expect(en).toHaveProperty([k]); }
      expect(hasIcon(a.icon), a.icon).toBe(true);
      expect(nl).toHaveProperty([`ach.cat.${a.cat}`]);
    }
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(80);
  });

  it('spreads badges from easy to very hard', () => {
    const per = (t: string) => ACHIEVEMENTS.filter((a) => a.tier === t).length;
    for (const t of ['bronze', 'silver', 'gold', 'platinum', 'mythic']) expect(per(t)).toBeGreaterThan(5);
  });

  it('starts with nothing unlocked', () => {
    expect(newlyUnlocked(emptyProgress(), atlas)).toEqual([]);
  });

  it('unlocks badges for the newer modes', () => {
    const p = { ...emptyProgress(), counters: { 'puzzle:done': 1, 'hotcold:solved': 1, 'hotcold:ace': 1, 'party:played': 1, 'boss:alpine-giant': 1, 'detective:stops': 10, 'challenge:sent': 1 },
      records: { 'boss:alpine-giant:hearts': { value: 3, ts: 1 }, 'detective:best': { value: 420, ts: 1 } } };
    const ids = newlyUnlocked(p, atlas);
    for (const id of ['puzzle-first', 'hotcold-1', 'hotcold-ace', 'party-1', 'boss-first', 'boss-flawless', 'detective-10', 'detective-master', 'challenge-sent'])
      expect(ids).toContain(id);
    expect(ids).not.toContain('detective-perfect');
    expect(ids).not.toContain('boss-untouchable');
  });

  it('has badges for the world trip, conquest, daily pins and mix-ups, but not for just trying them', () => {
    const now = Date.now();
    const pair = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`A${i}~B${i}`, { n: 2, ts: now - 10, s: 'flag' as const, ok: now }]));
    const base = emptyProgress();
    const day = (pins: number[]) => ({ score: 1, correct: 10, total: 10, xp: 0, ts: 1, pins });
    const tried = { ...base, counters: { 'trip80:won': 1, 'conquest:taken': 1, 'mixups:perfect': 1 }, records: { 'trip80:best': { value: 20, ts: 1 } }, daily: { '2026-12-29': day([100, 100, 100, 100, 100]) }, mixups: pair(1) };
    expect(newlyUnlocked(tried, atlas)).toEqual([]);
    const good = { ...base, counters: { 'trip80:won': 5, 'trip80:flawless': 3, 'conquest:taken': 50, 'conquest:stolen': 25, 'conquest:win:g1': 1, 'mixups:perfect': 25 },
      records: { 'trip80:best': { value: 40, ts: 1 } }, daily: { '2026-12-29': day([100, 150, 200, 200, 200]) }, mixups: pair(10) };
    expect(newlyUnlocked(good, atlas).sort()).toEqual(['conquest-50', 'conquest-stolen-25', 'conquest-win', 'dagprik-850', 'mixups-10', 'mixups-perfect-25', 'trip-40-days', 'trip-flawless-3', 'trip-won-5']);
    const top = { ...base, counters: { 'conquest:taken': 250, ...Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`conquest:win:g${n}`, 1])) }, records: { 'trip80:best': { value: 45, ts: 1 } },
      dagprik: Object.fromEntries([1, 2, 3].map((n) => [`2027-01-0${n}`, { pins: [100, 150, 200, 200, 300], ts: 1 }])), mixups: pair(50) };
    expect(newlyUnlocked(top, atlas)).toEqual(expect.arrayContaining(['trip-35-days', 'conquest-250', 'conquest-win-5', 'dagprik-bullseye-10', 'dagprik-last-3', 'dagprik-950', 'mixups-50']));
  });

  it('counts collector badges together with the badges unlocked in the same go', () => {
    const have = Object.fromEntries(ACHIEVEMENTS.filter((a) => a.cat !== 'collector' && a.id !== 'party-1').slice(0, 24).map((a) => [a.id, 1]));
    const p = { ...emptyProgress(), achievements: have, counters: { 'party:played': 1 } };
    expect(newlyUnlocked(p, atlas)).toEqual(expect.arrayContaining(['party-1', 'badges-25']));
  });
});

describe('new profile items', () => {
  it('has a style for every frame, banner and avatar, and ids short enough for the Firestore rules', () => {
    for (const c of COSMETICS) {
      expect(c.id.length).toBeLessThanOrEqual(40);
      if (c.kind === 'frame') expect(FRAME_STYLE[c.id], c.id).toBeDefined();
      if (c.kind === 'banner') expect(BANNER_STYLE[c.id], c.id).toBeDefined();
      if (c.kind === 'avatar') expect(hasIcon(AVATAR_STYLE[c.id].icon), c.id).toBe(true);
      if (c.req.k === 'ach') { const id = c.req.id; expect(ACHIEVEMENTS.some((a) => a.id === id), id).toBe(true); }
    }
    expect(COSMETICS.filter((c) => c.rarity === 'mythic').length).toBeGreaterThanOrEqual(15);
  });
});

describe('hot or cold counters', () => {
  it('counts a solve in one guess and in at most three guesses', async () => {
    const { useProgress, progressSnapshot } = await import('@/state/progress');
    useProgress.getState().reset();
    const st = useProgress.getState();
    st.addPuzzleGuess('2026-12-01', 'NLD', 50);
    st.addPuzzleGuess('2026-12-02', 'BEL', 0);
    st.addPuzzleGuess('2026-12-02', 'DEU', 0);
    st.addPuzzleGuess('2026-12-02', 'FRA', 30);
    for (const id of ['ESP', 'PRT', 'ITA']) st.addPuzzleGuess('2026-12-03', id, 0);
    st.addPuzzleGuess('2026-12-03', 'GRC', 20);
    const c = progressSnapshot().counters;
    expect(c).toMatchObject({ 'hotcold:solved': 3, 'hotcold:ace': 1, 'hotcold:quick': 2 });
  });
});
