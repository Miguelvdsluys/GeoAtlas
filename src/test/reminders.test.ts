import { describe, expect, it } from 'vitest';
import { reminderTimes } from '@/lib/reminders';

describe('daily reminder schedule', () => {
  it('includes today at 14:00 when the challenge is still open in the morning', () => {
    const t = reminderTimes(new Date(2026, 11, 7, 9, 30), false, 3);
    expect(t.map((d) => [d.getDate(), d.getHours()])).toEqual([[7, 14], [8, 14], [9, 14]]);
  });
  it('skips today once the challenge is done or the time has passed', () => {
    expect(reminderTimes(new Date(2026, 11, 7, 9, 30), true, 3)[0].getDate()).toBe(8);
    expect(reminderTimes(new Date(2026, 11, 7, 15, 0), false, 3).map((d) => d.getDate())).toEqual([8, 9]);
  });
  it('crosses month ends', () => {
    expect(reminderTimes(new Date(2026, 11, 31, 16), false, 2).map((d) => `${d.getMonth()}-${d.getDate()}`)).toEqual(['0-1']);
  });
});
