import { ArrowDown, ArrowUp, Minus, Shield } from 'lucide-react';
import { useMemo } from 'react';
import { useT, type TKey } from '@/i18n';
import { useProgress } from '@/state/progress';
import { DIVISIONS, leagueState } from '@/lib/league';
import { ProgressBar } from '@/components/ui';

export const DIVISION_COLOR = ['#c98b5a', '#9aa8b5', '#e9c46a', '#5ec4a6', '#7fd3ff'];

/** Weekly competition: your division, this week's XP against the target and the last weeks. */
export function LeagueCard() {
  const { t, num } = useT();
  const activity = useProgress((s) => s.activity);
  const st = useMemo(() => leagueState(activity), [activity]);
  const div = DIVISIONS[st.division];
  const top = st.division === DIVISIONS.length - 1;
  const reached = st.weekXp >= st.target;
  return (
    <section className="card p-5 sm:p-6" data-testid="league">
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl" style={{ background: `${DIVISION_COLOR[st.division]}33`, color: DIVISION_COLOR[st.division] }}><Shield className="h-6 w-6" /></span>
        <div className="min-w-0 flex-1">
          <div className="label">{t('league.title')}</div>
          <h2 className="h-display text-xl">{t(`league.div.${div.id}` as TKey)}</h2>
        </div>
        <span className="chip shrink-0">{t('league.daysLeft', { n: st.daysLeft })}</span>
      </div>
      <div className="mt-4">
        <div className="mb-1.5 flex justify-between text-sm"><span className="font-semibold">{num(st.weekXp)} / {num(st.target)} XP</span><span className="text-muted">{reached ? (top ? t('league.stayTop') : t('league.promoted')) : t('league.toGo', { n: num(st.target - st.weekXp) })}</span></div>
        <ProgressBar value={Math.min(1, st.weekXp / st.target)} color={reached ? 'bg-good' : 'bg-accent'} label={t('league.title')} />
        <p className="mt-2 text-xs text-muted">{st.division > 0 ? t('league.rules', { up: num(st.target), down: num(Math.ceil(st.target / 3)) }) : t('league.rulesBottom', { up: num(st.target) })}</p>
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
    </section>
  );
}
