import { Link } from 'react-router-dom';
import { ArrowRight, Globe2 } from 'lucide-react';
import { useT, type T } from '@/i18n';
import { useAuth } from '@/state/auth';
import { useConquestList } from '@/state/conquestList';
import { endsAt, isRunning } from '@/lib/conquest';

/** "3 dagen", "5 uur" or "12 min": how long until `ts`. */
export function timeLeft({ t }: T, ts: number, now = Date.now()): string {
  const min = Math.max(1, Math.ceil((ts - now) / 60_000));
  if (min < 60) return t('conquest.minutes', { n: min });
  if (min < 48 * 60) return t('conquest.hours', { n: Math.floor(min / 60) });
  return t('conquest.days', { n: Math.floor(min / 1440) });
}

/** On the dashboard, only while a game is running or a friend invited you. */
export function ConquestCard() {
  const tx = useT();
  const { t } = tx;
  const uid = useAuth((s) => s.user?.uid);
  const running = useConquestList((s) => s.games).filter((g) => isRunning(g));
  const g = running.find((x) => uid && x.joined.includes(uid)) ?? running[0];
  if (!uid || !g) return null;
  return (
    <Link to={`/conquest?game=${g.id}`} className="card group flex items-center gap-3 px-4 py-3 transition hover:shadow-lift" data-testid="conquest-card">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-good/15 text-good"><Globe2 className="h-4 w-4" /></span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold">{t('conquest.title')}</div>
        <div className="text-xs text-muted">{g.joined.includes(uid) ? t('conquest.cardOpen', { time: timeLeft(tx, endsAt(g)) }) : t('conquest.cardInvite', { name: g.hostName })}</div>
      </div>
      <ArrowRight className="h-4 w-4 text-faint transition group-hover:translate-x-1 group-hover:text-accent" />
    </Link>
  );
}
