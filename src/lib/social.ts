import { addDays, dayKey } from '@/lib/random';
import { liveStreak, type ProgressData } from '@/state/progress';

export interface SocialProfile {
  name: string;
  active: boolean;
}
export interface SocialStats {
  xp: number;
  week: string;
  weekXp: number;
  day: string;
  dailyScore: number;
  answers: number;
  correct: number;
  quizzes: number;
  badges: number;
  streak: number;
  lastDay: string;
}
export interface Friendship {
  id: string;
  from: string;
  to: string;
  status: 'pending' | 'accepted';
}
export type Ranking = 'xp' | 'weekXp' | 'dailyScore';
export const friendCode = (uid: string) => `GA-${uid}`;
export function parseFriendCode(code: string): string {
  const uid = code.trim().replace(/^GA-/, '');
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) throw new Error('invalid-code');
  return uid;
}
export function weekKey(today = dayKey()): string {
  const day = new Date(`${today}T12:00:00`).getDay();
  return addDays(today, -((day + 6) % 7));
}
export function socialStats(p: ProgressData, today = dayKey()): SocialStats {
  const week = weekKey(today);
  const activities = Object.values(p.activity);
  return {
    xp: p.xp,
    week,
    weekXp: Object.entries(p.activity)
      .filter(([d]) => d >= week && d <= today)
      .reduce((sum, [, d]) => sum + d.xp, 0),
    day: today,
    dailyScore: p.daily[today] ? Math.round(p.daily[today].score * 100) : -1,
    answers: activities.reduce((n, d) => n + d.answers, 0),
    correct: activities.reduce((n, d) => n + d.correct, 0),
    quizzes: p.counters.quizzes || 0,
    badges: Object.keys(p.achievements).length,
    streak: liveStreak(p.streak, today),
    lastDay: p.streak.lastDay || '',
  };
}
export function rankingValue(
  stats: SocialStats,
  metric: Ranking,
  today = dayKey(),
) {
  if (metric === 'weekXp')
    return stats.week === weekKey(today) ? stats.weekXp : 0;
  if (metric === 'dailyScore')
    return stats.day === today ? stats.dailyScore : -1;
  return stats.xp;
}
export function rankFriends<T extends { uid: string; stats: SocialStats }>(
  people: T[],
  metric: Ranking,
  today = dayKey(),
) {
  const rows = people
    .filter((p) => rankingValue(p.stats, metric, today) >= 0)
    .sort(
      (a, b) =>
        rankingValue(b.stats, metric, today) -
          rankingValue(a.stats, metric, today) || a.uid.localeCompare(b.uid),
    );
  let rank = 0;
  return rows.map((p, i) => {
    if (
      !i ||
      rankingValue(p.stats, metric, today) !==
        rankingValue(rows[i - 1].stats, metric, today)
    )
      rank = i + 1;
    return { ...p, rank, value: rankingValue(p.stats, metric, today) };
  });
}
