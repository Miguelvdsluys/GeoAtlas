import { useEffect, useState } from 'react';
import { dayKey } from '@/lib/random';

/** Today's date, also after midnight and when the app comes back from the background the next morning. */
export function useToday(): string {
  const [today, setToday] = useState(() => dayKey());
  useEffect(() => {
    const check = () => setToday(dayKey());
    const id = setInterval(check, 30_000);
    document.addEventListener('visibilitychange', check);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', check); };
  }, []);
  return today;
}
