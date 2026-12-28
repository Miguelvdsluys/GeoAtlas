import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS } from '@/lib/achievements';
import { PLAY_GAMES_IDS, PLAY_GAMES_TODO } from '@/lib/playGamesIds';
import { pendingBadges } from '@/lib/playGames';
import { en } from '@/i18n/en';
import { nl } from '@/i18n/nl';

describe('Play Games achievements', () => {
  it('every badge has its own Play Games id, or is listed as still to be made', () => {
    for (const id of Object.values(PLAY_GAMES_IDS)) expect(id).toMatch(/^CgkI/);
    expect(new Set(Object.values(PLAY_GAMES_IDS)).size).toBe(Object.keys(PLAY_GAMES_IDS).length);
    expect([...Object.keys(PLAY_GAMES_IDS), ...PLAY_GAMES_TODO].sort()).toEqual(ACHIEVEMENTS.map((a) => a.id).sort());
  });
  it('leaves badges without an id alone, so they can be sent once they have one', () => {
    expect(pendingBadges([...PLAY_GAMES_TODO, 'first-quiz'], new Set())).toEqual(['first-quiz']);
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
