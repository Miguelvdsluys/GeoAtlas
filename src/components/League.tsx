import { Link } from 'react-router-dom';
import { ArrowRight, ArrowDown, ArrowUp, Minus, Shield } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useT, type TKey } from '@/i18n';
import { useProgress } from '@/state/progress';
import { DIVISIONS, leagueState } from '@/lib/league';
import { dayKey } from '@/lib/random';
import { ProgressBar } from '@/components/ui';

export const DIVISION_COLOR = ['#c98b5a', '#9aa8b5', '#e9c46a', '#5ec4a6', '#7fd3ff'];

export function useLeague() {
  const activity = useProgress(s => s.activity);
  const [today, setToday] = useState(() => dayKey());
  useEffect(() => {
    const refresh = () => setToday(dayKey());
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  return useMemo(() => ({ ...leagueState(activity, today), today }), [activity, today]);
}

/** Weekly competition: your division, this week's XP against the target and the last weeks. */
export function LeagueCard() {
  const { t, num } = useT();
  const st = useLeague();
  const div = DIVISIONS[st.division];
  const top = st.division === DIVISIONS.length - 1;
  const reached = st.weekXp >= st.target;
  return (
    <section className="card relative p-5 transition hover:border-accent/40 sm:p-6" data-testid="league">
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl" style={{ background: `${DIVISION_COLOR[st.division]}33`, color: DIVISION_COLOR[st.division] }}><Shield className="h-6 w-6" /></span>
        <div className="min-w-0 flex-1">
          <div className="label">{t('league.title')}</div>
          <h2 className="h-display text-xl">{t(`league.div.${div.id}` as TKey)}</h2>
        </div>
        <span className="chip shrink-0">{st.daysLeft === 1 ? t('league.lastDay') : t('league.daysLeft', { n: st.daysLeft })}</span>
      </div>
      <div className="mt-4">
        <div className="mb-1.5 flex justify-between text-sm"><span className="font-semibold">{num(st.weekXp)} / {num(st.target)} XP</span><span className="text-muted">{top ? t('league.top') : reached ? t('league.promoted') : t('league.toGo', { n: num(st.target - st.weekXp) })}</span></div>
        <ProgressBar value={Math.min(1, st.weekXp / st.target)} color={reached ? 'bg-good' : 'bg-accent'} label={t('league.title')} />
        <p className="mt-2 text-xs text-muted">{top ? t('league.topRule', { n: num(Math.ceil(st.target / 3)) }) : st.division > 0 ? t('league.rules', { up: num(st.target), down: num(Math.ceil(st.target / 3)) }) : t('league.rulesBottom', { up: num(st.target) })}</p>
      </div>
      {st.history.length > 0 && (
        <ol className="mt-4 flex gap-1.5" aria-label={t('league.history')}>
          {st.history.slice(0, 8).reverse().map((w) => (
            <li key={w.week} className="flex flex-1 flex-col items-center gap-1 rounded-lg bg-raised py-1.5 text-[10px] font-bold" title={`${w.week}: ${num(w.xp)} XP`}>
              <span className="h-2 w-2 rounded-full" style={{ background: DIVISION_COLOR[w.division] }} />
              {w.result === 'up' ? <ArrowUp className="h-3.5 w-3.5 text-good" /> : w.result === 'down' ? <ArrowDown className="h-3.5 w-3.5 text-bad" /> : <Minus className="h-3.5 w-3.5 text-muted" />}
            </li>
          ))}
        </ol>
      )}
      {/* The whole card opens the weekly competition: it has no menu tile of its own. */}
      <Link to="/league" className="mt-4 flex items-center justify-between border-t border-line pt-3 text-sm font-bold text-accent after:absolute after:inset-0 after:rounded-[inherit] after:content-['']">{t('league.open')}<ArrowRight className="h-4 w-4" /></Link>
    </section>
  );
}
