import { MapPin } from 'lucide-react';
import { useT } from '@/i18n';
import { DAGPRIK_MAX, PIN_POINTS, sum } from '@/lib/dagprik';

/** Points of the Dagprik: the total and a bar per pin (the later pins are worth more). */
export function DagprikScore({ points, label, className = '' }: { points: number[]; /** instead of the name of the game, where that is already above it */ label?: string; className?: string }) {
  const { t } = useT();
  return (
    <section className={className} data-testid="dagprik-score">
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-1.5 text-sm font-bold"><MapPin className="h-4 w-4 text-accent" /><span className="inline-block first-letter:uppercase">{label ?? t('dagprik.title')}</span></span>
        <span className="font-display text-xl font-semibold tabular-nums">{sum(points)}<span className="text-sm opacity-60">/{DAGPRIK_MAX}</span></span>
      </div>
      <ol className="mt-2 flex items-end gap-2">
        {PIN_POINTS.map((max, i) => {
          const p = points[i];
          const share = (p ?? 0) / max;
          return (
            <li key={i} className="text-center" style={{ flex: max }} aria-label={t('dagprik.points', { n: p ?? 0, max })}>
              <div className="h-2 overflow-hidden rounded-full bg-black/15 dark:bg-white/15"><div className={`h-full rounded-full ${share >= 0.7 ? 'bg-good' : share >= 0.35 ? 'bg-warn' : 'bg-bad'}`} style={{ width: `${Math.round(share * 100)}%` }} /></div>
              <div className="mt-1 text-[11px] font-semibold tabular-nums opacity-70">{p ?? '–'}/{max}</div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
