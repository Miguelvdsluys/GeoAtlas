import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  Copy,
  Flame,
  RefreshCw,
  Trophy,
  UserMinus,
  UserPlus,
  Users,
  X,
  Swords,
} from 'lucide-react';
import { useT, type TKey } from '@/i18n';
import { Modal, PageHeader, Seg } from '@/components/ui';
import { useAuth } from '@/state/auth';
import { useProgress } from '@/state/progress';
import {
  acceptFriendRequest,
  publishSocialStats,
  removeFriendship,
  saveSocialProfile,
  sendFriendRequest,
  stopSharing,
  useSocialData,
} from '@/state/social';
import {
  friendCode,
  parseFriendCode,
  rankFriends,
  rankingValue,
  socialStats,
  type Ranking,
  type SocialStats,
} from '@/lib/social';
import { dayKey } from '@/lib/random';
import { levelFromXp } from '@/lib/xp';
import { useAtlas } from '@/data/atlas';
import { socialDetail } from '@/lib/social';
import { FriendCompare } from '@/components/FriendCompare';
import { FriendTravel } from '@/components/FriendTravel';
import type { SocialTravel } from '@/lib/travel';
import { Avatar } from '@/components/profile/Look';
import { ProfileStrip } from '@/components/profile/Profile';
import { TournamentBracket } from '@/components/Tournament';
import { resolveLook, type Look } from '@/lib/cosmetics';
import { FindPlayers, FindableSwitch } from '@/components/FindPlayers';
import { ChallengeList } from '@/components/challenge/ChallengeList';

export default function Friends() {
  const { t, num } = useT();
  const atlas = useAtlas();
  const user = useAuth((s) => s.user);
  const progress = useProgress();
  const {
    profile,
    requests,
    people,
    error: loadError,
    loading,
    retry,
  } = useSocialData(user?.uid);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [metric, setMetric] = useState<Ranking>('weekXp');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [edit, setEdit] = useState(false);
  const [disable, setDisable] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [today, setToday] = useState(dayKey());
  useEffect(() => {
    const timer = setInterval(() => setToday(dayKey()), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    setName(profile?.name || '');
  }, [profile?.name]);
  useEffect(() => {
    setCode('');
    setError('');
    setMessage('');
    setSelected(null);
  }, [user?.uid]);
  const run = async (action: () => Promise<void>, success?: string) => {
    if (busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await action();
      if (success) setMessage(success);
    } catch (e) {
      setError((e as { code?: string }).code || (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const errors: Record<string, string> = {
    'permission-denied': t('friends.errorPermission'),
    unauthenticated: t('friends.errorAuth'),
    unavailable: t('friends.errorNetwork'),
    'invalid-code': t('friends.errorCode'),
    'self-request': t('friends.errorSelf'),
    'profile-not-found': t('friends.errorNotFound'),
    'invalid-name': t('friends.errorName'),
    'already-connected': t('friends.errorConnected'),
    'copy-failed': t('friends.copyFailed'),
  };
  const problem = error || loadError;
  const feedback = (
    <>
      {problem && (
        <div
          role="alert"
          className="rounded-2xl border border-bad/30 bg-bad/10 p-4 text-sm"
        >
          <p>{errors[problem] || t('friends.errorOther')}</p>
          <code className="mt-1 block text-xs text-muted">{problem}</code>
          {loadError && (
            <button
              className="btn-secondary mt-3"
              onClick={() => {
                setError('');
                retry();
              }}
            >
              {t('friends.refresh')}
            </button>
          )}
        </div>
      )}
      {message && (
        <p
          role="status"
          className="rounded-xl bg-accent/10 p-3 text-sm text-accent"
        >
          {message}
        </p>
      )}
    </>
  );
  const header = (
    <PageHeader
      icon={<Users className="h-6 w-6" />}
      title={t('friends.title')}
      subtitle={t('friends.subtitle')}
    />
  );
  if (!user)
    return (
      <div className="space-y-6">
        {header}
        <section className="card card-pad">
          <h2 className="h-display text-xl">{t('friends.loginTitle')}</h2>
          <p className="my-3 text-muted">{t('friends.loginText')}</p>
          <Link className="btn-primary" to="/settings">
            {t('auth.signIn')}
          </Link>
        </section>
      </div>
    );
  if (loading)
    return (
      <div className="space-y-6">
        {header}
        <p role="status">{t('app.loading')}</p>
      </div>
    );
  if (!profile?.active)
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        {header}
        {feedback}
        <section className="card card-pad space-y-4">
          <Users className="h-10 w-10 text-accent" />
          <h2 className="h-display text-2xl">{t('friends.joinTitle')}</h2>
          <p className="text-muted">{t('friends.privacy')}</p>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void run(() => saveSocialProfile(name));
            }}
          >
            <label className="block">
              <span className="label">{t('friends.name')}</span>
              <input
                className="input mt-2"
                required
                minLength={2}
                maxLength={40}
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="nickname"
              />
            </label>
            <button className="btn-primary" disabled={busy || !!loadError}>
              <UserPlus className="h-4 w-4" />
              {t('friends.join')}
            </button>
          </form>
          <p className="text-xs text-faint">{t('friends.resume')}</p>
        </section>
      </div>
    );
  const myStats = socialStats(progress, today);
  const myDetail = socialDetail(progress, atlas, today);
  const accepted = requests.filter((r) => r.status === 'accepted');
  const other = (r: (typeof requests)[number]) =>
    r.from === user.uid ? r.to : r.from;
  const ids = [...new Set(accepted.map(other))];
  const members = [
    { uid: user.uid, name: profile.name, stats: myStats, detail: myDetail, look: progress.look as Look | undefined, travel: undefined as SocialTravel | undefined },
    ...ids.flatMap((uid) => {
      const person = people[uid];
      return person?.profile?.active && person.stats
        ? [{ uid, name: person.profile.name, stats: person.stats, detail: person.detail, look: person.look, travel: person.travel }]
        : [];
    }),
  ];
  const rows = rankFriends(members, metric, today);
  const totalWeekXp = members.reduce(
    (sum, p) => sum + rankingValue(p.stats, 'weekXp', today),
    0,
  );
  const target = members.length * 500;
  const incoming = requests.filter(
    (r) => r.status === 'pending' && r.to === user.uid,
  );
  const outgoing = requests.filter(
    (r) => r.status === 'pending' && r.from === user.uid,
  );
  const selectedMember = members.find((m) => m.uid === selected);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(friendCode(user.uid));
    } catch {
      throw new Error('copy-failed');
    }
  };
  const showStats = (stats: SocialStats) => (
    <div className="grid grid-cols-2 gap-3">
      {[
        [t('friends.level'), levelFromXp(stats.xp).level],
        [t('friends.totalXp'), num(stats.xp)],
        [t('friends.weekXp'), num(rankingValue(stats, 'weekXp', today))],
        [
          t('friends.streak'),
          stats.lastDay === today || stats.lastDay === dayBefore(today)
            ? stats.streak
            : 0,
        ],
        [t('friends.quizzes'), num(stats.quizzes)],
        [t('friends.badges'), stats.badges],
        [t('friends.answers'), num(stats.answers)],
        [
          t('friends.accuracy'),
          stats.answers
            ? `${Math.round((stats.correct / stats.answers) * 100)}%`
            : '—',
        ],
      ].map(([label, value]) => (
        <div key={label} className="rounded-xl bg-raised p-3">
          <div className="label">{label}</div>
          <div className="mt-1 text-xl font-bold">{value}</div>
        </div>
      ))}
    </div>
  );
  return (
    <div className="space-y-6">
      {header}
      {feedback}
      <ChallengeList uid={user.uid} />
      <section className="card card-pad space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="label">{t('friends.yourProfile')}</div>
            <h2 className="h-display text-2xl">{profile.name}</h2>
          </div>
          <div className="flex gap-2">
            <button
              className="btn-ghost"
              disabled={busy}
              onClick={() => setEdit(true)}
            >
              {t('friends.edit')}
            </button>
            <button
              className="btn-secondary"
              disabled={busy}
              onClick={() =>
                void run(publishSocialStats, t('friends.refreshed'))
              }
            >
              <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
              {t('friends.refresh')}
            </button>
          </div>
        </div>
        <FindPlayers
          key={user.uid}
          busy={busy}
          statusOf={(uid) => requests.find((r) => other(r) === uid)?.status}
          onAdd={(uid) => void run(() => sendFriendRequest(friendCode(uid)), t('friends.sent'))}
        />
        <FindableSwitch key={`${user.uid}-switch`} />
        <label className="block">
          <span className="label">{t('friends.code')}</span>
          <div className="mt-2 flex gap-2">
            <input
              className="input min-w-0 flex-1 font-mono text-sm"
              readOnly
              value={friendCode(user.uid)}
              onFocus={(e) => e.target.select()}
            />
            <button
              className="btn-secondary shrink-0"
              onClick={() => void run(copy, t('friends.copied'))}
              aria-label={t('friends.copy')}
            >
              <Copy className="h-4 w-4" />
            </button>
          </div>
        </label>
        <p className="text-xs text-muted">{t('friends.codeHint')}</p>
        <form
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              const uid = parseFriendCode(code);
              if (requests.some((r) => other(r) === uid))
                throw new Error('already-connected');
              await sendFriendRequest(code);
              setCode('');
            }, t('friends.sent'));
          }}
        >
          <label className="block flex-1">
            <span className="label">{t('friends.addCode')}</span>
            <input
              className="input mt-2"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="GA-…"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
            />
          </label>
          <button className="btn-primary" disabled={busy}>
            <UserPlus className="h-4 w-4" />
            {t('friends.send')}
          </button>
        </form>
      </section>
      {(incoming.length > 0 || outgoing.length > 0) && (
        <section className="card card-pad">
          <h2 className="h-display mb-4 text-xl">{t('friends.requests')}</h2>
          <div className="space-y-3">
            {[...incoming, ...outgoing].map((r) => (
              <div
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-raised p-3"
                key={r.id}
              >
                <div>
                  <div className="font-bold">
                    {people[other(r)]?.profile?.name || t('friends.player')}
                  </div>
                  <div className="text-xs text-muted">
                    {t(
                      r.to === user.uid
                        ? 'friends.incoming'
                        : 'friends.waiting',
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {r.to === user.uid && (
                    <button
                      className="btn-primary"
                      disabled={busy}
                      onClick={() =>
                        void run(
                          () => acceptFriendRequest(r.id),
                          t('friends.accepted'),
                        )
                      }
                    >
                      <Check className="h-4 w-4" />
                      {t('friends.accept')}
                    </button>
                  )}
                  <button
                    className="btn-ghost"
                    disabled={busy}
                    onClick={() => void run(() => removeFriendship(r.id))}
                  >
                    <X className="h-4 w-4" />
                    {t(
                      r.to === user.uid ? 'friends.decline' : 'friends.cancel',
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
      <TournamentBracket />
      <section className="card overflow-hidden">
        <div className="card-pad space-y-4">
          <div className="flex items-center gap-2">
            <Trophy className="h-6 w-6 text-warn" />
            <h2 className="h-display text-2xl">{t('friends.leaderboard')}</h2>
          </div>
          <Seg
            value={metric}
            onChange={setMetric}
            options={[
              { value: 'weekXp', label: t('friends.weekXp') },
              { value: 'xp', label: t('friends.totalXp') },
              { value: 'dailyScore', label: t('friends.daily') },
            ]}
          />
          <p className="text-xs text-muted">{t('friends.rankHint')}</p>
        </div>
        <ol className="divide-y divide-line">
          {rows.map((p) => (
            <li key={p.uid}>
              <button
                className={`flex w-full items-center gap-3 px-5 py-4 text-left transition hover:bg-raised ${p.uid === user.uid ? 'bg-accent/5' : ''}`}
                onClick={() => setSelected(p.uid)}
              >
                <span
                  className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl font-bold ${p.rank === 1 ? 'bg-warn/15 text-warn' : 'bg-raised text-muted'}`}
                >
                  {p.rank}
                </span>
                <Avatar look={p.look} size={40} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[10px] font-bold uppercase tracking-wider text-sand">{t(`look.title.${resolveLook(p.look).title}` as TKey)}</div>
                  <div className="truncate font-semibold">
                    {p.name}
                    {p.uid === user.uid && (
                      <span className="ml-2 text-xs text-accent">
                        {t('friends.you')}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 text-xs text-muted">
                    {t('friends.level')} {levelFromXp(p.stats.xp).level} ·{' '}
                    <Flame className="h-3 w-3" />
                    {p.stats.lastDay === today ||
                    p.stats.lastDay === dayBefore(today)
                      ? p.stats.streak
                      : 0}
                  </div>
                </div>
                <span className="shrink-0 font-bold text-accent">
                  {num(p.value)}
                  {metric === 'dailyScore' ? '%' : ' XP'}
                </span>
              </button>
            </li>
          ))}
        </ol>
        {!rows.length && (
          <p className="card-pad text-muted">{t('friends.noDaily')}</p>
        )}
        {ids.length === 0 && (
          <p className="card-pad text-sm text-muted">
            {t('friends.noFriends')}
          </p>
        )}
      </section>
      <div className="grid gap-5 md:grid-cols-2">
        <section className="card card-pad space-y-3">
          <div className="label">{t('friends.teamGoal')}</div>
          <h2 className="h-display text-2xl">
            {num(totalWeekXp)} / {num(target)} XP
          </h2>
          <progress
            className="h-3 w-full accent-emerald-500"
            max={target}
            value={Math.min(target, totalWeekXp)}
            aria-label={t('friends.teamGoal')}
          />
          <p className="text-sm text-muted">
            {t(totalWeekXp >= target ? 'friends.goalDone' : 'friends.goalHint')}
          </p>
        </section>
        <section className="card card-pad space-y-3">
          <div className="label">{t('friends.daily')}</div>
          <h2 className="h-display text-2xl">{t('friends.dailyTitle')}</h2>
          <p className="text-sm text-muted">{t('friends.dailyHint')}</p>
          <Link className="btn-primary" to="/daily">
            {t('friends.playDaily')}
          </Link>
        </section>
      </div>
      <section className="card card-pad">
        <h2 className="h-display mb-4 text-xl">
          {t('friends.friends')} ({ids.length})
        </h2>
        {!ids.length && (
          <p className="text-sm text-muted">{t('friends.noFriends')}</p>
        )}
        <div className="space-y-3">
          {ids.map((uid) => (
            <div
              className="flex items-center justify-between gap-3 rounded-xl bg-raised p-3"
              key={uid}
            >
              <button
                className="min-w-0 text-left"
                disabled={!members.some((m) => m.uid === uid)}
                onClick={() => setSelected(uid)}
              >
                <span className="block truncate font-bold">
                  {people[uid]?.profile?.name || t('friends.player')}
                </span>
                <span className="text-xs text-muted">
                  {people[uid]?.profile?.active && people[uid]?.stats
                    ? t('friends.viewStats')
                    : t('friends.unavailable')}
                </span>
              </button>
              {people[uid]?.profile?.active && (
                <Link className="btn-secondary ml-auto shrink-0 px-3 py-1.5 text-xs" to={`/multiplayer?challenge=${uid}`}>
                  <Swords className="h-3.5 w-3.5" />
                  {t('invite.challenge')}
                </Link>
              )}
              <button
                className="btn-ghost shrink-0"
                disabled={busy}
                onClick={() => setRemoving(uid)}
                aria-label={t('friends.remove')}
              >
                <UserMinus className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </section>
      <p className="text-xs text-faint">
        {t('friends.privacy')} {t('friends.syncHint')}
      </p>
      <button
        className="btn-ghost text-sm text-muted"
        onClick={() => setDisable(true)}
      >
        {t('friends.stop')}
      </button>
      <Modal
        open={!!selectedMember}
        onClose={() => setSelected(null)}
        title={selectedMember && selectedMember.uid !== user.uid ? `${t('cmp.compare')}: ${profile.name} – ${selectedMember.name}` : selectedMember?.name}
        wide={!!selectedMember && selectedMember.uid !== user.uid}
      >
        {selectedMember && <ProfileStrip name={selectedMember.name} look={selectedMember.look} other={selectedMember.uid !== user.uid ? { name: profile.name, look: progress.look } : undefined} />}
        {selectedMember && (selectedMember.uid === user.uid
          ? showStats(selectedMember.stats)
          : <><FriendCompare me={{ name: profile.name, stats: myStats, detail: myDetail }} friend={selectedMember} today={today} /><FriendTravel name={selectedMember.name} travel={selectedMember.travel} /></>)}
      </Modal>
      <Modal
        open={edit}
        onClose={() => setEdit(false)}
        title={t('friends.edit')}
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await saveSocialProfile(name);
              setEdit(false);
            });
          }}
        >
          <label className="block">
            <span className="label">{t('friends.name')}</span>
            <input
              className="input mt-2"
              minLength={2}
              maxLength={40}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <button className="btn-primary" disabled={busy}>
            {t('friends.save')}
          </button>
        </form>
      </Modal>
      <Modal
        open={disable}
        onClose={() => setDisable(false)}
        title={t('friends.stop')}
      >
        <p className="mb-4 text-sm text-muted">{t('friends.stopHint')}</p>
        <button
          className="btn-secondary"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await stopSharing();
              setDisable(false);
            })
          }
        >
          {t('friends.confirm')}
        </button>
      </Modal>
      <Modal
        open={!!removing}
        onClose={() => setRemoving(null)}
        title={t('friends.remove')}
      >
        <p className="mb-4 text-sm text-muted">{t('friends.removeHint')}</p>
        <button
          className="btn-secondary"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              for (const r of accepted.filter((r) => other(r) === removing))
                await removeFriendship(r.id);
              setRemoving(null);
            })
          }
        >
          {t('friends.confirm')}
        </button>
      </Modal>
    </div>
  );
}
function dayBefore(today: string) {
  const d = new Date(`${today}T12:00:00`);
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
