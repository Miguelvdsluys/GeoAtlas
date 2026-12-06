import { describe, expect, it } from 'vitest';
import { parseRoomCode, rematchCode, REMATCH_ATTEMPTS } from '@/lib/multiplayer';

describe('rematch room codes', () => {
  it('are the same for every player and valid room codes', () => {
    const a = rematchCode('ABC234', 0);
    expect(rematchCode('ABC234', 0)).toBe(a);
    expect(parseRoomCode(a)).toBe(a);
  });
  it('differ per attempt and per match', () => {
    const codes = Array.from({ length: REMATCH_ATTEMPTS }, (_, i) => rematchCode('ABC234', i));
    expect(new Set(codes).size).toBe(REMATCH_ATTEMPTS);
    expect(rematchCode('XYZ789', 0)).not.toBe(codes[0]);
    expect(codes).not.toContain('ABC234');
  });
});
