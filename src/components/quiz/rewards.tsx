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
  // the rarest badges first; after three toasts one more toast tells how many others there are
  const tiers = ['diamond', 'platinum', 'gold', 'silver', 'bronze'];
  const list = ids.map((id) => ACHIEVEMENTS.find((x) => x.id === id)!).filter(Boolean).sort((a, b) => tiers.indexOf(a.tier) - tiers.indexOf(b.tier));
  const shown = list.length > 4 ? list.slice(0, 3) : list;
  shown.forEach((a, i) => {
    setTimeout(() => {
      sfx.unlock();
      toast({ tone: 'achievement', title: translate(lang, a.tier === 'diamond' ? 'ach.unlockedDiamond' : 'ach.unlocked'), text: translate(lang, `ach.${a.id}.name` as never), icon: <Badge achievement={a} unlocked size={44} /> });
    }, 400 + i * 900);
  });
  if (list.length > shown.length) {
    setTimeout(() => toast({ tone: 'achievement', title: translate(lang, 'ach.unlocked'), text: translate(lang, 'ach.unlockedMore', { n: list.length - shown.length }) }), 400 + shown.length * 900);
  }
  return ids;
}
