import { useId } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, CalendarClock, Crown, Gem, Globe2, Minus, Sparkles, Star, Trophy, Users } from 'lucide-react';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { DIVISIONS, weekResult, type WeekResult } from '@/lib/league';
import { addDays } from '@/lib/random';
import { rankFriends, socialStats } from '@/lib/social';
import { DIVISION_COLOR, useLeague } from '@/components/League';
import { useFriendResults } from '@/components/FriendsBoard';
import { Avatar } from '@/components/profile/Look';
import { PageHeader } from '@/components/ui';

function Crest({ division, large = false }: { division: number; large?: boolean }) {
  const id = useId();
  const color = DIVISION_COLOR[division];
  const Icon = [Globe2, Sparkles, Star, Crown, Gem][division];
  return (
    <span aria-hidden className={`relative grid shrink-0 place-items-center ${large ? 'h-20 w-20 sm:h-32 sm:w-32' : 'h-10 w-10'}`}>
      <svg viewBox="0 0 100 104" className="absolute inset-0 h-full w-full drop-shadow-md">
        <defs>
          <linearGradient id={id} x2="0.8" y2="1">
            <stop stopColor="white" /><stop offset=".35" stopColor={color} />
            <stop offset=".55" stopColor="white" /><stop offset=".7" stopColor={color} /><stop offset="1" stopColor="#354863" />
          </linearGradient>
        </defs>
        <path fill={`url(#${id})`} d="M50 2 94 18 89 65Q83 86 50 102Q17 86 11 65L6 18Z" />
        <path fill="#102741" stroke={color} strokeWidth="2" d="M50 11 85 24 81 62Q76 80 50 92Q24 80 19 62L15 24Z" />
        <path fill={color} opacity=".2" d="M50 11 85 24 81 62 50 92Z" />
        {Array.from({ length: division + 1 }, (_, i) => <circle key={i} cx={50 + (i - division / 2) * 8} cy="73" r="2.6" fill={color} />)}
      </svg>
      <Icon className="relative -translate-y-[14%] h-[41%] w-[41%]" style={{ color }} />
    </span>
  );
}

function Movement({ result }: { result: WeekResult }) {
  const { t } = useT();
  const Icon = result === 'up' ? ArrowUp : result === 'down' ? ArrowDown : Minus;
  return <span className={`inline-flex items-center gap-1 text-xs font-bold ${result === 'up' ? 'text-good' : result === 'down' ? 'text-bad' : 'text-muted'}`}>
    <Icon className="h-4 w-4" />{t(`league.${result}`)}
  </span>;
}

function Standings({ today }: { today: string }) {
  const { t, num } = useT();
  const { state, friends, me } = useFriendResults();
  const progress = useProgress();
  const mine = socialStats(progress, today);
  const rows = rankFriends([
    { uid: me.uid, name: t('friends.you'), stats: mine, look: progress.look },
    ...friends.flatMap(f => state === 'ready' && f.stats
      ? [{ uid: f.uid, name: f.profile?.name ?? '', stats: f.stats, look: f.look }] : []),
  ], 'weekXp', today);
  const message = state === 'loading' ? t('league.loading') : state === 'signed-out' ? t('friendsBoard.signIn')
    : state === 'not-sharing' ? t('friendsBoard.share') : !friends.length ? t('friendsBoard.noFriends') : '';
  return (
    <section className="card card-pad min-w-0">
      <h2 className="h-display flex items-center gap-2 text-xl"><Users className="h-5 w-5 text-accent" />{t('league.board')}</h2>
      <p className="mt-2 text-sm text-muted">{t('league.explain')}</p>
      <ol className="my-4 space-y-2">
        {rows.map(row => {
          const division = row.stats.week === mine.week ? row.stats.division : undefined;
          return (
            <li key={row.uid} className={`flex items-center gap-2 rounded-2xl p-3 sm:gap-3 ${row.uid === me.uid ? 'bg-accent/10 ring-1 ring-inset ring-accent/30' : 'bg-raised'}`}>
              <span className="w-5 text-center text-sm font-bold text-muted">{row.rank}</span>
              <Avatar look={row.look} size={34} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-bold">{row.name}</div>
                <div className="text-xs text-muted">{division == null ? t('league.pending') : t(`league.div.${DIVISIONS[division].id}`)}</div>
              </div>
              <div className="text-right">
                <div className="font-display font-bold tabular-nums">{num(row.value)} XP</div>
                {division != null && <Movement result={weekResult(row.value, division)} />}
              </div>
            </li>
          );
        })}
      </ol>
      {message && <p className="mb-2 text-sm text-muted">{message}</p>}
      <Link to="/friends" className="text-sm font-bold text-accent">{t('friendsBoard.toFriends')} →</Link>
    </section>
  );
}

export default function League() {
  const { t, num, date } = useT();
  const { division, best, week, today, weekXp, target, daysLeft, history } = useLeague();
  const title = (i: number) => t(`league.div.${DIVISIONS[i].id}`);
  const result = weekResult(weekXp, division);
  const top = division === DIVISIONS.length - 1;
  const keep = Math.ceil(target / 3);
  const color = DIVISION_COLOR[division];
  const short = (day: string) => date(day, { day: 'numeric', month: 'short' });
  return (
    <div>
      <PageHeader title={t('league.title')} eyebrow={`${short(week)} – ${short(addDays(week, 6))}`} />
      <section className="relative isolate overflow-hidden rounded-3xl bg-navy p-5 text-white sm:p-8">
        <div aria-hidden className="topo-bg pointer-events-none absolute inset-0 -z-10 opacity-60" />
        <div className="flex items-center gap-4 sm:gap-7">
          <Crest division={division} large />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold uppercase tracking-widest" style={{ color }}>{t('league.now')}</div>
            <h2 className="mt-1 font-display text-2xl font-bold sm:text-4xl">{title(division)}</h2>
            <div className="mt-2 text-sm text-white/75">{daysLeft === 1 ? t('league.lastDay') : t('league.daysLeft', { n: daysLeft })}</div>
          </div>
          <Trophy aria-hidden className="hidden h-24 w-24 -rotate-12 text-white/10 md:block" />
        </div>
        <div className="mt-6 flex flex-wrap items-baseline justify-between gap-1">
          <strong className="font-display text-3xl tabular-nums">{num(weekXp)} XP</strong>
          <span className="text-sm text-white/75">{t('league.goal')} · {num(target)} XP</span>
        </div>
        <div role="progressbar" aria-label={t('league.goal')} aria-valuenow={Math.min(target, weekXp)} aria-valuemax={target} className="relative my-3 h-3 overflow-hidden rounded-full bg-white/15">
          <div className="h-full rounded-full" style={{ width: Math.min(100, 100 * weekXp / target) + '%', backgroundColor: color }} />
          {division > 0 && <span className="absolute inset-y-0 w-0.5 bg-white" style={{ left: 100 * keep / target + '%' }} />}
        </div>
        <p className="font-bold">{result === 'up' ? t('league.success') : top ? t('league.top') : t('league.next', { n: num(target - weekXp) })}</p>
        {division > 0 && <p className="mt-1 text-sm text-white/80">{result === 'down' ? t('league.risk', { n: num(keep - weekXp) }) : t('league.safe')}</p>}
        <div className="mt-5 flex items-center gap-2 border-t border-white/15 pt-4 text-sm text-white/80">
          <CalendarClock className="h-4 w-4 shrink-0" /><div><strong className="block text-white">{t('league.pace')} · {title(division + (result === 'up' ? 1 : result === 'down' ? -1 : 0))}</strong>{t('league.reset', { date: date(addDays(week, 7), { weekday: 'long', month: 'long', day: 'numeric' }) })}</div>
        </div>
      </section>
      <div className="mt-5 grid items-start gap-5 xl:grid-cols-2">
        <section className="card card-pad min-w-0">
          <h2 className="h-display text-xl">{t('league.ladder')}</h2>
          <p className="mt-2 text-sm text-muted">{t('league.best')} · {title(best)}</p>
          <ol className="mt-4 space-y-2">
            {DIVISIONS.map((div, i) => (
              <li key={div.id} aria-current={i === division ? 'step' : undefined}
                className={`flex items-center gap-3 rounded-2xl p-3 ${i === division ? 'bg-accent/10 ring-1 ring-inset ring-accent/30' : 'bg-raised'}`}>
                <Crest division={i} />
                <div>
                  <div className="font-bold">{title(i)} {i === division && <span className="text-xs text-accent">· {t('friends.you')}</span>}</div>
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                    <span>{i === DIVISIONS.length - 1 ? t('league.top') : t('league.up') + ' ' + num(div.target) + ' XP'}</span>
                    <span>{i === 0 ? t('league.bottom') : t('league.hold') + ' ' + num(Math.ceil(div.target / 3)) + ' XP'}</span>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </section>
        <Standings today={today} />
      </div>
      {history.length > 0 && <section className="card card-pad mt-5">
        <h2 className="h-display mb-3 text-xl">{t('league.history')}</h2>
        <ol className="divide-y divide-line">
          {history.map(w => <li key={w.week} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
            <div className="flex flex-1 items-center gap-2"><Crest division={w.division} />
              <div><strong>{title(w.division)}</strong><div className="text-xs text-muted">{short(w.week)} – {short(addDays(w.week, 6))}</div></div>
            </div>
            <div className="text-right"><div className="font-bold">{num(w.xp)} XP</div><Movement result={w.result} /></div>
          </li>)}
        </ol>
      </section>}
    </div>
  );
}
