import { Link } from 'react-router-dom';
import { Crown, Star, Timer, Users } from 'lucide-react';
import { useT } from '@/i18n';
import { useAuth } from '@/state/auth';
import { useProgress } from '@/state/progress';
import { useSocialData } from '@/state/social';
import { starsFor } from '@/lib/levels';
import { dailyMs, friendDagprik, levelMs } from '@/lib/social';
import { allRunKey, allShareKey, decodeAllRun } from '@/lib/allRun';
import { DAGPRIK_MAX, dagprikRuns, sum } from '@/lib/dagprik';
import type { Look } from '@/lib/cosmetics';
import { Avatar } from '@/components/profile/Look';
import { fmtDuration } from '@/components/quiz/LevelOutcome';

/** `ms`: how long the best attempt took; with the same score the faster one ranks higher. */
interface Row { uid: string; name: string; me: boolean; score: number | null; ms?: number; look?: Look }

const validMs = (ms: unknown) => (typeof ms === 'number' && Number.isFinite(ms) && ms > 0 ? ms : undefined);
/** Higher score first; the same score: faster first, a missing time (older app version) last. */
export function rankRows<T extends { score: number | null; ms?: number }>(rows: T[]): T[] {
  return rows.slice().sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || (a.ms ?? Infinity) - (b.ms ?? Infinity));
}

/** Accepted friends with their shared data; `state` explains why the list is empty. */
export function useFriendResults() {
  const user = useAuth((s) => s.user);
  const social = useSocialData(user?.uid);
  const state: 'signed-out' | 'not-sharing' | 'loading' | 'ready' = !user ? 'signed-out' : social.loading ? 'loading' : !social.profile?.active ? 'not-sharing' : 'ready';
  const friends = social.requests
    .filter((r) => r.status === 'accepted')
    .map((r) => (r.from === user?.uid ? r.to : r.from))
    .map((uid) => ({ uid, ...social.people[uid] }))
    .filter((p) => p.profile?.active);
  return { state, me: { uid: user?.uid ?? 'me', name: social.profile?.name ?? user?.name ?? '' }, friends };
}

function Board({ title, rows, empty, level, fmt = (n) => `${n}%` }: { title: string; rows: Row[]; empty: string; /** id of the level: shows its stars */ level?: string; fmt?: (score: number) => string }) {
  const { t } = useT();
  const played = rankRows(rows.filter((r) => r.score !== null));
  const waiting = rows.filter((r) => r.score === null);
  // the time decides between equal scores: then only the fastest gets the crown, and the times say why
  const tied = played.some((r, i) => i > 0 && r.score === played[i - 1].score && r.ms !== undefined && played[i - 1].ms !== undefined);
  const crowned = (r: Row, i: number) => played.length > 1 && r.score === played[0].score && (i === 0 || r.ms === undefined || r.ms === played[0].ms);
  return (
    <section aria-label={title}>
      <h3 className="label mb-2 flex items-center gap-1.5"><Users className="h-3.5 w-3.5" />{title}</h3>
      {rows.length <= 1 && <p className="mb-2 text-sm text-muted">{empty}</p>}
      <ol className="space-y-1.5">
        {played.map((r, i) => (
          <li key={r.uid} className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm ${r.me ? 'bg-accent/10 font-semibold' : 'bg-raised'}`}>
            <span className="w-5 text-center font-mono text-xs text-muted">{i + 1}</span>
            <Avatar look={r.look} size={26} />
            <span className="min-w-0 flex-1 truncate">{r.me ? t('friends.you') : r.name}</span>
            {level && <span className="flex text-warn" aria-label={t('levels.stars', { n: starsFor((r.score ?? 0) / 100, level) })}>{[1, 2, 3].map((s) => <Star key={s} className={`h-3.5 w-3.5 ${s <= starsFor((r.score ?? 0) / 100, level) ? 'fill-current' : 'opacity-25'}`} />)}</span>}
            <span className="flex flex-col items-end leading-tight">
              <span className="flex min-w-14 items-center justify-end gap-1 font-display text-base font-semibold tabular-nums">{crowned(r, i) && <Crown className="h-3.5 w-3.5 text-warn" />}{fmt(r.score ?? 0)}</span>
              {r.ms !== undefined && (
                <span className={`flex items-center gap-0.5 text-[11px] font-normal tabular-nums ${tied && played.some((o) => o !== r && o.score === r.score) ? 'text-accent' : 'text-muted'}`} data-testid="board-time">
                  <Timer className="h-3 w-3" aria-hidden />{fmtDuration(r.ms)}
                </span>
              )}
            </span>
          </li>
        ))}
        {waiting.map((r) => (
          <li key={r.uid} className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted">
            <span className="w-5" />
            <Avatar look={r.look} size={26} className="opacity-60" />
            <span className="min-w-0 flex-1 truncate">{r.me ? t('friends.you') : r.name}</span>
            <span className="text-xs">{t('friendsBoard.notYet')}</span>
          </li>
        ))}
      </ol>
      {tied && <p className="mt-2 flex items-center gap-1.5 text-xs text-muted"><Timer className="h-3.5 w-3.5" />{t('friendsBoard.tieTime')}</p>}
    </section>
  );
}

function Hint({ state }: { state: 'signed-out' | 'not-sharing' | 'loading' }) {
  const { t } = useT();
  if (state === 'loading') return <p className="text-sm text-muted">{t('app.loading')}</p>;
  return (
    <p className="rounded-xl bg-raised p-3 text-sm text-muted">
      <Users className="mr-1.5 inline h-4 w-4 align-text-bottom" />
      {state === 'signed-out' ? t('friendsBoard.signIn') : t('friendsBoard.share')}{' '}
      <Link className="font-semibold text-accent underline-offset-2 hover:underline" to="/friends">{t('friendsBoard.toFriends')}</Link>
    </p>
  );
}

/** How you and your friends did in the daily challenge of `day` (from the shared daily history, or today's summary). */
export function FriendsDaily({ day, title }: { day: string; title?: string }) {
  const { t } = useT();
  const mine = useProgress((s) => s.daily[day]);
  const quizzes = useProgress((s) => s.quizzes);
  const myLook = useProgress((s) => s.look);
  const { state, me, friends } = useFriendResults();
  if (state !== 'ready') return <Hint state={state} />;
  const rows: Row[] = [
    { uid: me.uid, name: me.name, me: true, score: mine ? Math.round(mine.score * 100) : null, ms: mine ? dailyMs(mine, quizzes) : undefined, look: myLook },
    ...friends.map((f) => ({ uid: f.uid, name: f.profile?.name ?? '', me: false, look: f.look, score: f.daily?.[day] ?? (f.stats && f.stats.day === day && f.stats.dailyScore >= 0 ? f.stats.dailyScore : null), ms: validMs(f.dailyTimes?.[day]) })),
  ];
  return <Board title={title ?? t('friendsBoard.dailyTitle')} rows={rows} empty={t('friendsBoard.noFriends')} />;
}

/** The Dagprik of `day`: your points and those of your friends. */
export function FriendsDagprik({ day }: { day: string }) {
  const { t } = useT();
  const mine = useProgress((s) => dagprikRuns(s)[day]);
  const ms = useProgress((s) => s.dagprik?.[day]?.ms);
  const myLook = useProgress((s) => s.look);
  const { state, me, friends } = useFriendResults();
  if (state !== 'ready') return <Hint state={state} />;
  const rows: Row[] = [
    { uid: me.uid, name: me.name, me: true, score: mine ? sum(mine) : null, ms: mine ? validMs(ms) : undefined, look: myLook },
    ...friends.map((f) => { const r = friendDagprik(f.levels, day); return { uid: f.uid, name: f.profile?.name ?? '', me: false, look: f.look, score: r?.points ?? null, ms: validMs(r?.ms) }; }),
  ];
  return <Board title={t('dagprik.friends')} rows={rows} empty={t('friendsBoard.noFriends')} fmt={(n) => `${n}/${DAGPRIK_MAX}`} />;
}

/** How you and your friends did on one quiz level. */
export function FriendsLevel({ id }: { id: string }) {
  const { t } = useT();
  const mine = useProgress((s) => s.levels?.[id]);
  const myLook = useProgress((s) => s.look);
  const { state, me, friends } = useFriendResults();
  if (state !== 'ready') return <Hint state={state} />;
  const rows: Row[] = [
    { uid: me.uid, name: me.name, me: true, score: mine ? Math.round(mine.best * 100) : null, ms: mine ? levelMs(mine) : undefined, look: myLook },
    ...friends.map((f) => ({ uid: f.uid, name: f.profile?.name ?? '', me: false, look: f.look, score: typeof f.levels?.[id] === 'number' ? (f.levels[id] as number) : null, ms: validMs(f.levelTimes?.[id]) })),
  ];
  return <Board title={t('friendsBoard.levelTitle')} rows={rows} empty={t('friendsBoard.noFriends')} level={id} />;
}

/** "Alle landen": how many countries you and your friends named in this region and time, and how fast. */
export function FriendsAllCountries({ region, limit, total }: { region: string; limit: number; total: number }) {
  const { t } = useT();
  const best = useProgress((s) => s.records[`all:${region}:${limit}`]?.value);
  const run = decodeAllRun(useProgress((s) => s.records[allRunKey(region, limit)]?.value));
  const myLook = useProgress((s) => s.look);
  const { state, me, friends } = useFriendResults();
  if (state !== 'ready') return <Hint state={state} />;
  const key = allShareKey(region, limit);
  const mine = best ?? run?.named;
  const rows: Row[] = [
    { uid: me.uid, name: me.name, me: true, score: mine ?? null, ms: run && run.named >= (mine ?? 0) ? validMs(run.ms) : undefined, look: myLook },
    ...friends.map((f) => ({ uid: f.uid, name: f.profile?.name ?? '', me: false, look: f.look, score: typeof f.levels?.[key] === 'number' ? (f.levels[key] as number) : null, ms: validMs(f.levelTimes?.[key]) })),
  ];
  return <Board title={t('friendsBoard.allTitle')} rows={rows} empty={t('friendsBoard.noFriends')} fmt={(n) => `${n}/${total}`} />;
}
