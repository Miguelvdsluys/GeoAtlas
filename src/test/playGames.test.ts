import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS } from '@/lib/achievements';
import { PLAY_GAMES_IDS } from '@/lib/playGamesIds';
import { pendingBadges } from '@/lib/playGames';
import { en } from '@/i18n/en';
import { nl } from '@/i18n/nl';

describe('Play Games achievements', () => {
  it('every badge has its own Play Games id', () => {
    for (const a of ACHIEVEMENTS) expect(PLAY_GAMES_IDS[a.id], a.id).toMatch(/^CgkI/);
    expect(new Set(Object.values(PLAY_GAMES_IDS)).size).toBe(ACHIEVEMENTS.length);
    expect(Object.keys(PLAY_GAMES_IDS).length).toBe(ACHIEVEMENTS.length);
  });
  it('badge names are unique, as Play Games requires', () => {
    for (const dict of [en, nl] as Record<string, string>[]) {
      const names = ACHIEVEMENTS.map((a) => dict[`ach.${a.id}.name`].toLowerCase());
      expect(new Set(names).size).toBe(names.length);
    }
  });
  it('only sends badges that were not sent yet', () => {
    expect(pendingBadges(['first-quiz', 'streak-3', 'unknown'], new Set(['streak-3']))).toEqual(['first-quiz']);
  });
});
