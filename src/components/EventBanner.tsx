import { Link } from 'react-router-dom';
import { Check, Play } from 'lucide-react';
import { useT, type TKey } from '@/i18n';
import { useProgress } from '@/state/progress';
import { activeEvents, eventConfig, eventCounter } from '@/lib/events';
import { quizUrl } from '@/lib/quiz/url';
import { dayKey } from '@/lib/random';
import { Icon } from '@/components/Icon';

/**
 * The theme events running today, with a button to play each event quiz. `show="open"` gives the big banners for
 * events still to play (top of the dashboard), `show="done"` a compact row for the ones already finished.
 */
export function EventBanner({ day = dayKey(), show = 'all' }: { day?: string; show?: 'all' | 'open' | 'done' }) {
  const { t } = useT();
  const counters = useProgress((s) => s.counters);
  const isDone = (key: string) => (counters[eventCounter(key)] ?? 0) > 0;
  const events = activeEvents(day).filter(({ key }) => show === 'all' || (show === 'done') === isDone(key));
  if (!events.length) return null;
  if (show === 'done') {
    return (
      <div className="space-y-2" data-testid="events-done">
        {events.map(({ event, key, daysLeft }) => (
          <section key={key} className="card flex items-center gap-3 px-4 py-3">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent"><Icon name={event.icon} size={16} /></span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold">{t(`event.${event.id}` as TKey)}</div>
              <div className="text-xs text-muted">{t('event.label')} · {t('event.daysLeft', { n: daysLeft })}</div>
            </div>
            <span className="chip chip-on shrink-0"><Check className="h-3.5 w-3.5" />{t('event.done')}</span>
          </section>
        ))}
      </div>
    );
  }
  return (
    <div className="space-y-3" data-testid="events">
      {events.map(({ event, year, key, daysLeft }) => {
        const done = isDone(key);
        return (
          <section key={key} className="card relative overflow-hidden p-5 sm:p-6" style={{ background: 'linear-gradient(135deg, rgb(var(--accent) / 0.12), transparent 70%)' }}>
            <div className="flex flex-wrap items-center gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-accent/15 text-accent"><Icon name={event.icon} size={24} /></span>
              <div className="min-w-0 flex-1">
                <div className="label">{t('event.label')} · {t('event.daysLeft', { n: daysLeft })}</div>
                <h2 className="h-display text-xl">{t(`event.${event.id}` as TKey)}</h2>
                <p className="text-sm text-muted">{t(`event.${event.id}.desc` as TKey)}</p>
              </div>
              {done
                ? <span className="chip chip-on shrink-0"><Check className="h-4 w-4" />{t('event.done')}</span>
                : <Link to={quizUrl(eventConfig(event, year))} className="btn-primary shrink-0"><Play className="h-4 w-4" />{t('event.play')}</Link>}
            </div>
          </section>
        );
      })}
    </div>
  );
}
