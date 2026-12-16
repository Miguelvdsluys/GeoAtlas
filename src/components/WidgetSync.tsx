import { useEffect, useState } from 'react';
import { useAtlas } from '@/data/atlas';
import { useProgress } from '@/state/progress';
import { useSettings } from '@/state/settings';
import { dayKey } from '@/lib/random';
import { syncWidget, widgetData } from '@/lib/widget';

/** Keeps the Android home screen widget up to date (nothing on the web). */
export function WidgetSync() {
  const atlas = useAtlas();
  const streak = useProgress((s) => s.streak);
  const daily = useProgress((s) => s.daily);
  const lang = useSettings((s) => s.lang);
  const [day, setDay] = useState(dayKey);
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') setDay(dayKey()); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);
  useEffect(() => { void syncWidget(widgetData(atlas, { streak, daily }, lang, day)); }, [atlas, streak, daily, lang, day]);
  return null;
}
