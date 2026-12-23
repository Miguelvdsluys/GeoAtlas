import { useEffect } from 'react';
import { useProgress } from '@/state/progress';
import { syncPlayGames } from '@/lib/playGames';

/** Sends earned badges to Google Play Games (Android app from Google Play only; nothing on the web). */
export function PlayGamesSync() {
  const achievements = useProgress((s) => s.achievements);
  useEffect(() => {
    const t = setTimeout(() => void syncPlayGames(Object.keys(achievements)), 1500);
    return () => clearTimeout(t);
  }, [achievements]);
  return null;
}
