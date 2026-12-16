import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAtlas } from '@/data/atlas';
import { useProgress } from '@/state/progress';

/** Pages that check badges themselves at the end of a round (so a badge shows up in the round summary). */
const SELF_CHECKING = ['/quizzes', '/learn'];

/**
 * Unlocks badges earned outside the quizzes: world puzzle, detective case, hot/cold, party mode, multiplayer,
 * travels, challenges, synced progress… A short while after the progress changes, it checks all badges once.
 */
export function AchievementWatcher() {
  const atlas = useAtlas();
  const { pathname } = useLocation();
  useEffect(() => {
    if (SELF_CHECKING.some((p) => pathname.startsWith(p))) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => { void import('@/components/quiz/rewards').then((m) => m.checkAchievements(atlas)).catch(() => undefined); }, 1500);
    };
    schedule();
    const stop = useProgress.subscribe((s, prev) => { if (s.updatedAt !== prev.updatedAt || s.travel !== prev.travel) schedule(); });
    return () => { clearTimeout(timer); stop(); };
  }, [atlas, pathname]);
  return null;
}
