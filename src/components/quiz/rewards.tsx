import type { AtlasData } from '@/data/types';
import { progressSnapshot, useProgress } from '@/state/progress';
import { ACHIEVEMENTS, newlyUnlocked } from '@/lib/achievements';
import { toast } from '@/components/ui';
import { Badge } from '@/components/Badge';
import { sfx } from '@/lib/sound';
import { translate } from '@/i18n';
import { useSettings } from '@/state/settings';

/** Check and unlock achievements, showing an unlock toast for each. Returns newly unlocked ids. */
export function checkAchievements(atlas: AtlasData): string[] {
  const ids = newlyUnlocked(progressSnapshot(), atlas);
  if (!ids.length) return [];
  useProgress.getState().unlock(ids);
  const lang = useSettings.getState().lang;
  ids.forEach((id, i) => {
    const a = ACHIEVEMENTS.find((x) => x.id === id)!;
    setTimeout(() => {
      sfx.unlock();
      toast({ tone: 'achievement', title: translate(lang, 'ach.unlocked'), text: translate(lang, `ach.${id}.name` as never), icon: <Badge achievement={a} unlocked size={44} /> });
    }, 400 + i * 900);
  });
  return ids;
}
