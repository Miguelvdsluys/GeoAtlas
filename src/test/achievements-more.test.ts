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
