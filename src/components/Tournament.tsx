import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Crown, Swords, Trophy } from 'lucide-react';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { useFriendResults } from '@/components/FriendsBoard';
import { dayKey } from '@/lib/random';
import { MAX_PLAYERS, buildTournament, myMatch, myResult, type TMatch, type TPlayer, type Tournament } from '@/lib/tournament';

/** This week's tournament with you and your friends (null without friends who share). */
export function useTournament(): { state: ReturnType<typeof useFriendResults>['state']; t: Tournament | null; today: string } {
  const { state, me, friends } = useFriendResults();
  const daily = useProgress((s) => s.daily);
  const today = dayKey();
  const t = useMemo(() => {
    if (state !== 'ready' || !friends.length) return null;
    const ranked = friends.slice().sort((a, b) => (b.stats?.weekXp ?? 0) - (a.stats?.weekXp ?? 0) || a.uid.localeCompare(b.uid)).slice(0, MAX_PLAYERS - 1);
    const players: TPlayer[] = [{ uid: me.uid, name: me.name, me: true }, ...ranked.map((f) => ({ uid: f.uid, name: f.profile?.name ?? '' }))];
    const byUid = new Map(friends.map((f) => [f.uid, f]));
    const score = (uid: string, day: string): number | null => {
      if (uid === me.uid) return daily[day] ? Math.round(daily[day].score * 100) : null;
      const f = byUid.get(uid);
      return f?.daily?.[day] ?? (f?.stats && f.stats.day === day && f.stats.dailyScore >= 0 ? f.stats.dailyScore : null);
    };
    return buildTournament(today, players, score, today);
  }, [state, friends, me.uid, me.name, daily, today]);
  return { state, t, today };
}

const roundName = (t: Tournament, r: number) => {
  const left = t.rounds.length - r;
  return left === 1 ? 'tournament.final' : left === 2 ? 'tournament.semi' : 'tournament.quarter';
};

/** On the dashboard: today's duel, or how the tournament stands. */
export function TournamentCard() {
  const tx = useT();
  const { t: tr } = tx;
  const { state, t, today } = useTournament();
  if (state === 'signed-out' || state === 'loading') return null;
  const m = t ? myMatch(t, today) : null;
  const res = t ? myResult(t) : null;
  const opp = m ? (m.a?.me ? m.b : m.a) : null;
  const text = !t ? tr('tournament.noFriends')
    : t.champion ? (t.champion.me ? tr('tournament.youWon') : tr('tournament.champion', { name: t.champion.name }))
      : m && opp ? tr('tournament.today', { name: opp.name, round: tr(roundName(t, m.round) as never) })
        : res?.out !== null && res?.out !== undefined ? tr('tournament.out', { round: tr(roundName(t, res.out) as never) })
          : tr('tournament.next', { day: tx.date(t.days.find((d) => d > today) ?? t.days[t.days.length - 1], { weekday: 'long' }) });
  return (
    <Link to="/friends#tournament" className="card flex items-center gap-4 p-5 transition hover:border-accent/40" data-testid="tournament-card">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-warn/15 text-warn">{t?.champion?.me ? <Crown className="h-6 w-6" /> : <Trophy className="h-6 w-6" />}</span>
      <div className="min-w-0 flex-1">
        <h2 className="h-display text-xl">{tr('tournament.title')}</h2>
        <p className="text-sm text-muted">{text}</p>
      </div>
      <ArrowRight className="h-5 w-5 shrink-0 text-muted" />
    </Link>
  );
}

function Side({ p, s, win, done }: { p: TPlayer | null; s: number | null; win: boolean; done: boolean }) {
  const { t } = useT();
  return (
    <div className={`flex items-center gap-2 px-2.5 py-1.5 text-sm ${win ? 'font-bold' : done && p ? 'text-muted' : ''} ${p?.me ? 'bg-accent/10' : ''}`}>
      <span className="min-w-0 flex-1 truncate">{p ? (p.me ? t('friends.you') : p.name) : <span className="text-faint">{t('tournament.tbd')}</span>}</span>
      {win && <Crown className="h-3.5 w-3.5 shrink-0 text-warn" />}
      <span className="w-9 text-right tabular-nums">{s === null ? (done && p ? '—' : '') : `${s}%`}</span>
    </div>
  );
}

function MatchBox({ m }: { m: TMatch }) {
  const { t } = useT();
  const bye = m.state === 'done' && (!m.a || !m.b);
  return (
    <div className={`overflow-hidden rounded-xl border ${m.state === 'live' ? 'border-accent' : 'border-line'} bg-surface`} data-testid="tournament-match">
      <Side p={m.a} s={m.sa} win={!bye && !!m.winner && m.winner === m.a} done={m.state === 'done'} />
      <div className="border-t border-line" />
      <Side p={m.b} s={m.sb} win={!bye && !!m.winner && m.winner === m.b} done={m.state === 'done'} />
      {(m.lot || bye || m.state === 'live') && <div className="border-t border-line px-2.5 py-1 text-[10px] font-semibold text-muted">{bye ? t('tournament.bye') : m.state === 'live' ? t('tournament.live') : t('tournament.lot')}</div>}
    </div>
  );
}

/** On the friends page: the whole bracket of this week. */
export function TournamentBracket() {
  const tx = useT();
  const { t: tr } = tx;
  const { state, t, today } = useTournament();
  return (
    <section id="tournament" className="card scroll-mt-20 p-5 sm:p-6" aria-label={tr('tournament.title')}>
      <h2 className="h-display flex items-center gap-2 text-xl"><Trophy className="h-5 w-5 text-warn" />{tr('tournament.title')}</h2>
      <p className="mt-1 text-sm text-muted">{tr('tournament.how')}</p>
      {state !== 'ready' || !t ? (
        <p className="mt-4 rounded-xl bg-raised p-3 text-sm text-muted">{state === 'ready' ? tr('tournament.noFriends') : state === 'loading' ? tr('app.loading') : state === 'signed-out' ? tr('friendsBoard.signIn') : tr('friendsBoard.share')}</p>
      ) : (
        <>
          {t.champion && <div className="mt-4 flex items-center gap-2 rounded-xl bg-warn/15 p-3 font-semibold"><Crown className="h-5 w-5 text-warn" />{t.champion.me ? tr('tournament.youWon') : tr('tournament.champion', { name: t.champion.name })}</div>}
          <div className="mt-4 flex gap-4 overflow-x-auto pb-2" data-testid="tournament-bracket">
            {t.rounds.map((round, r) => (
              <div key={r} className="flex min-w-[190px] flex-1 flex-col">
                <div className="label mb-2 flex items-center gap-1.5">{r === t.rounds.length - 1 ? <Trophy className="h-3.5 w-3.5" /> : <Swords className="h-3.5 w-3.5" />}{tr(roundName(t, r) as never)} · {tx.date(t.days[r], { weekday: 'short', day: 'numeric' })}{t.days[r] === today ? ` · ${tr('tournament.todayShort')}` : ''}</div>
                <div className="flex flex-1 flex-col justify-around gap-3">{round.map((m, i) => <MatchBox key={i} m={m} />)}</div>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">{tr('tournament.note')}</p>
        </>
      )}
    </section>
  );
}
