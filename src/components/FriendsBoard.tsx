import { Link } from 'react-router-dom';
import { Crown, Star, Users } from 'lucide-react';
import { useT } from '@/i18n';
import { useAuth } from '@/state/auth';
import { useProgress } from '@/state/progress';
import { useSocialData } from '@/state/social';
import { starsFor } from '@/lib/levels';
import type { Look } from '@/lib/cosmetics';
import { Avatar } from '@/components/profile/Look';

interface Row { uid: string; name: string; me: boolean; score: number | null; look?: Look }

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

function Board({ title, rows, empty, stars }: { title: string; rows: Row[]; empty: string; stars?: boolean }) {
  const { t } = useT();
  const played = rows.filter((r) => r.score !== null).sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const waiting = rows.filter((r) => r.score === null);
  const top = played[0]?.score;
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
            {stars && <span className="flex text-warn" aria-label={t('levels.stars', { n: starsFor((r.score ?? 0) / 100) })}>{[1, 2, 3].map((s) => <Star key={s} className={`h-3.5 w-3.5 ${s <= starsFor((r.score ?? 0) / 100) ? 'fill-current' : 'opacity-25'}`} />)}</span>}
            <span className="flex w-14 items-center justify-end gap-1 font-display text-base font-semibold tabular-nums">{r.score === top && played.length > 1 && <Crown className="h-3.5 w-3.5 text-warn" />}{r.score}%</span>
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
  const myLook = useProgress((s) => s.look);
  const { state, me, friends } = useFriendResults();
  if (state !== 'ready') return <Hint state={state} />;
  const rows: Row[] = [
    { uid: me.uid, name: me.name, me: true, score: mine ? Math.round(mine.score * 100) : null, look: myLook },
    ...friends.map((f) => ({ uid: f.uid, name: f.profile?.name ?? '', me: false, look: f.look, score: f.daily?.[day] ?? (f.stats && f.stats.day === day && f.stats.dailyScore >= 0 ? f.stats.dailyScore : null) })),
  ];
  return <Board title={title ?? t('friendsBoard.dailyTitle')} rows={rows} empty={t('friendsBoard.noFriends')} />;
}

/** How you and your friends did on one quiz level. */
export function FriendsLevel({ id }: { id: string }) {
  const { t } = useT();
  const mine = useProgress((s) => s.levels?.[id]);
  const myLook = useProgress((s) => s.look);
  const { state, me, friends } = useFriendResults();
  if (state !== 'ready') return <Hint state={state} />;
  const rows: Row[] = [
    { uid: me.uid, name: me.name, me: true, score: mine ? Math.round(mine.best * 100) : null, look: myLook },
    ...friends.map((f) => ({ uid: f.uid, name: f.profile?.name ?? '', me: false, look: f.look, score: typeof f.levels?.[id] === 'number' ? (f.levels[id] as number) : null })),
  ];
  return <Board title={t('friendsBoard.levelTitle')} rows={rows} empty={t('friendsBoard.noFriends')} stars />;
}
