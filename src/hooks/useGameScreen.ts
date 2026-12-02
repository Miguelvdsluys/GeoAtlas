import { useEffect } from 'react';
let screens = 0;
/** Hide app navigation only while a game is active; results restore normal navigation. */
export function useGameScreen(active: boolean, questionKey?: string | number) {
  useEffect(() => {
    if (!active) return;
    screens++;
    document.documentElement.dataset.playing = 'true';
    window.scrollTo({ top: 0 });
    return () => {
      if (--screens === 0) delete document.documentElement.dataset.playing;
    };
  }, [active]);
  useEffect(() => {
    if (active) window.scrollTo({ top: 0 });
  }, [active, questionKey]);
}
