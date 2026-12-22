import { checkAchievements } from '@/components/quiz/rewards';
import { MatchGuessMap } from '@/components/quiz/GuessMap';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Check,
  Copy,
  DoorOpen,
  Gamepad2,
  Play,
  RefreshCw,
  Share2,
  Trophy,
  X,
  Users,
} from 'lucide-react';
import { useGameScreen } from '@/hooks/useGameScreen';
import { useBackHandler } from '@/hooks/useBackHandler';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { Modal, PageHeader, Seg } from '@/components/ui';
import { useAuth } from '@/state/auth';
import { useProgress } from '@/state/progress';
import { Flag } from '@/components/map/Silhouette';
import { FriendInvites, MatchStats, ModePicker, Podium, QuestionVisual, shareInvite } from '@/components/multiplayer/Extras';
import { MapRound } from '@/components/multiplayer/MapRound';
import { DuelRound, duelDone } from '@/components/multiplayer/DuelRound';
import { useFriendResults } from '@/components/FriendsBoard';
import { sendMatchInvite } from '@/state/social';
import {
  advanceMatch,
  publishMatchPoints,
  createMatch,
  joinMatch,
  leaveMatch,
  setMatchReady,
  submitMatchAnswer,
  submitDuelGuess, publishDuelClues,
  startRematch,
  useMatch,
  useRematch,
} from '@/state/multiplayer';
import {
  coopResult,
  coopTip,
  clockSkew,
  matchScoreboard,
  MATCH_MODES, solvedAttempts,
  remainingSeconds,
  type MatchMode,
} from '@/lib/multiplayer';
import { CoopFinish, CoopStrip } from '@/components/multiplayer/Coop';

export default function Multiplayer() {
  const { t, lang, num } = useT();
  const atlas = useAtlas();
  const user = useAuth((s) => s.user);
  const [name, setName] = useState('');
  const [entry, setEntry] = useState('');
  const [code, setCode] = useState('');
  const [saved, setSaved] = useState('');
  const [mode, setMode] = useState<MatchMode>('mixed');
  const [roundCount, setRoundCount] = useState('5');
  const [speed, setSpeed] = useState('20');
  const [play, setPlay] = useState<'versus' | 'coop'>('versus');
  const [params] = useSearchParams();
  const addMatch = useProgress((s) => s.addMatch);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [leaving, setLeaving] = useState(false);
  const [localNow, setNow] = useState(Date.now());
  const auto = useRef('');
  const data = useMatch(code, user?.uid);
  const room = data.room;
  // A phone whose clock is wrong would end a round at once (or never): count by the server's clock instead.
  const skew = useRef<{ code: string; samples: number[] }>({ code: '', samples: [] });
  const serverTimes = [room?.updatedAt, ...data.rounds.map((r) => r.startedAt), ...data.players.map((p) => p.updatedAt)].map((s) => s?.toMillis() ?? 0);
  const newest = Math.max(0, ...serverTimes);
  const offset = useMemo(() => {
    if (skew.current.code !== code) skew.current = { code, samples: [] };
    if (newest) skew.current.samples.push(Date.now() - newest);
    return clockSkew(skew.current.samples);
  }, [code, newest]);
  const now = localNow - offset;
  const open = !!code && (room?.status === 'lobby' || room?.status === 'playing');
  // phone back button: ask before leaving a match; after the match it goes back to the start of this page
  useBackHandler(open ? () => setLeaving(true) : !!code && !!room && (() => remember('')));
  const duel = room?.mode === 'hot-cold';
  const [duelCount, setDuelCount] = useState('1');
  useGameScreen(room?.status === 'playing' && !!code, room?.round);
  useEffect(() => {
    setCode('');
    setError('');
    setNotice('');
    auto.current = '';
    setName((user?.name || '').slice(0, 40));
    try {
      setSaved(
        user ? localStorage.getItem(`geoatlas-match-${user.uid}`) || '' : '',
      );
    } catch {
      setSaved('');
    }
  }, [user?.uid]);
  const challenge = params.get('challenge') || '';
  const { friends } = useFriendResults();
  const challengeName = friends.find((f) => f.uid === challenge)?.profile?.name || '';
  const autoJoined = useRef('');
  useEffect(() => {
    const join = params.get('join')?.toUpperCase();
    if (join && /^[A-HJ-NP-Z2-9]{6}$/.test(join)) {
      setEntry(join);
      setNotice(t(params.get('go') ? 'invite.joining' : 'multi.joinFromLink', { code: join }));
    }
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (challenge && challengeName && !code) setNotice(t('invite.challengeNotice', { name: challengeName }));
  }, [challenge, challengeName]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);
  // Accepting a friend's invite opens /multiplayer?join=CODE&go=1: join right away with your name.
  useEffect(() => {
    const join = params.get('join')?.toUpperCase() || '';
    if (!params.get('go') || !user || code || name.trim().length < 2 || autoJoined.current === join || !/^[A-HJ-NP-Z2-9]{6}$/.test(join)) return;
    autoJoined.current = join;
    void run(async () => {
      await joinMatch(join, name);
      remember(join);
    });
  }, [params, user?.uid, name, code]); // eslint-disable-line react-hooks/exhaustive-deps
  const remember = (c: string) => {
    setCode(c);
    setSaved(c);
    setError('');
    setNotice('');
    auto.current = '';
    try {
      if (user) {
        if (c) localStorage.setItem(`geoatlas-match-${user.uid}`, c);
        else localStorage.removeItem(`geoatlas-match-${user.uid}`);
      }
    } catch {
      /* Optional local resume only. */
    }
  };
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
    } catch (e) {
      setError((e as { code?: string }).code || (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const rematch = useRematch(
    room?.status === 'finished' ? code : '',
    data.players.map((p) => p.uid),
  );
  const current = data.rounds.find((r) => r.index === room?.round);
  const active = data.players.filter((p) => p.active);
  const me = data.players.find((p) => p.uid === user?.uid);
  const host = !!user && room?.host === user.uid;
  const seconds = remainingSeconds(current, room?.seconds || 20, now);
  const allAnswered = active.length > 0 && active.every((p) => duel && current
    ? duelDone(data.answers[current.index]?.find(a => a.uid === p.uid))
    : p.lastAnswer === room?.round);
  const canReveal = !!current?.startedAt && (seconds === 0 || allAnswered);
  const myTip = room?.coop && current && user ? coopTip(current, data.players, user.uid) : null;
  useEffect(() => {
    if (!host || !room || !code || busy || data.error) return;
    const reveal = room.phase === 'question' && canReveal;
    const next =
      room.phase === 'review' &&
      !!room.updatedAt &&
      now >= room.updatedAt.toMillis() + (current?.kind === 'map' ? 10000 : 6000);
    if (!reveal && !next) return;
    const key = `${code}-${room.round}-${room.phase}`;
    if (auto.current === key) return;
    auto.current = key;
    void advanceMatch(code, room.round, room.phase).catch((e) =>
      setError(e.code || e.message),
    );
  }, [
    host,
    room?.round,
    room?.phase,
    room?.updatedAt,
    code,
    busy,
    canReveal,
    now,
    data.error,
  ]);
  const answeredKey = (room ? data.answers[room.round] || [] : [])
    .filter((a) => a.submittedAt && (!duel || a.guesses?.length !== a.clues?.length))
    .map((a) => duel ? `${a.uid}:${a.guesses?.length}` : a.uid)
    .sort()
    .join(',');
  const scored = useRef('');
  useEffect(() => {
    if (!host || !room || !answeredKey) return;
    if (duel) {
      if (room.phase !== 'question') return;
      const pending = data.answers[room.round].filter(a => a.submittedAt && a.guesses?.length !== a.clues?.length);
      let stopped = false;
      let retry: ReturnType<typeof setTimeout>;
      const send = () => publishDuelClues(code, room.round, pending, atlas.byId).catch(() => {
        if (!stopped) retry = setTimeout(send, 1200);
      });
      void send();
      return () => { stopped = true; clearTimeout(retry); };
    }
    const key = `${code}-${room.round}-${answeredKey}`;
    if (scored.current === key) return;
    scored.current = key;
    void publishMatchPoints(code, room.round).catch((e) =>
      setError(e.code || e.message),
    );
  }, [host, code, room?.round, room?.phase, answeredKey, duel, atlas]);
  const scores = room
    ? matchScoreboard(
        data.players,
        data.rounds,
        data.answers,
        room.seconds,
        data.livePoints,
      )
    : [];
  const mine = scores.find((s) => s.uid === user?.uid);
  useEffect(() => {
    if (room?.status !== 'finished' || !mine || !code) return;
    if (duel && (data.rounds.length !== room.totalRounds || data.rounds.some(r => r.correct === null || !data.answers[r.index]))) return;
    addMatch({ code, ts: Date.now(), mode: room.mode, rank: mine.rank, players: scores.length, score: mine.score, correct: mine.correct, rounds: room.totalRounds, ...(room.coop ? { coop: true } : {}) });
    checkAchievements(atlas);
  }, [room?.status, code, !!mine, data.answers, data.rounds]); // eslint-disable-line react-hooks/exhaustive-deps
  const messages: Record<string, string> = {
    'permission-denied': t('multi.errorPermission'),
    unauthenticated: t('multi.errorAuth'),
    unavailable: t('multi.errorNetwork'),
    'invalid-name': t('multi.errorName'),
    'invalid-room-code': t('multi.errorCode'),
    'room-not-found': t('multi.errorNotFound'),
    'room-full': t('multi.errorFull'),
    'room-closed': t('multi.errorClosed'),
    'already-started': t('multi.errorStarted'),
    'need-players': t('multi.needPlayers'),
    'answer-late': t('multi.tooLate'),
    'copy-failed': t('multi.copyFailed'),
  };
  const problem = error || data.error;
  const feedback = (
    <>
      {problem && (
        <div
          role="alert"
          className="rounded-2xl border border-bad/30 bg-bad/10 p-4 text-sm"
        >
          <p>{messages[problem] || t('multi.errorOther')}</p>
          <code className="mt-1 block text-xs text-muted">{problem}</code>
          {code && (
            <button
              className="btn-secondary mt-3"
              onClick={() => {
                setError('');
                auto.current = '';
                scored.current = '';
                data.retry();
              }}
            >
              {t('multi.retry')}
            </button>
          )}
        </div>
      )}
      {notice && (
        <p role="status" className="rounded-xl bg-accent/10 p-3 text-accent">
          {notice}
        </p>
      )}
    </>
  );
  const header = (
    <PageHeader title={t('multi.title')} subtitle={t('multi.subtitle')} />
  );
  if (!user)
    return (
      <div>
        {header}
        <section className="card card-pad">
          <h2 className="h-display text-xl">{t('multi.login')}</h2>
          <p className="my-3 text-muted">{t('multi.loginHint')}</p>
          <Link className="btn-primary" to="/settings">
            {t('auth.signIn')}
          </Link>
        </section>
      </div>
    );
  const enter = (c: string) =>
    run(async () => {
      await joinMatch(c, name);
      remember(c.trim().toUpperCase());
    });
  const create = () =>
    run(async () => {
      const c = await createMatch(
        name,
        mode,
        Number(mode === 'hot-cold' ? duelCount : roundCount),
        atlas.playable,
        undefined,
        mode === 'hot-cold' ? 90 : Number(speed),
        play === 'coop',
      );
      remember(c);
      if (challenge) {
        await sendMatchInvite(c, challenge, name, mode).catch(() => undefined);
        if (challengeName) setNotice(t('invite.challengeSent', { name: challengeName }));
      }
    });
  const exit = async () => {
    await leaveMatch(code);
    remember('');
    setLeaving(false);
  };
  const scoreboard = (
    <section className="card overflow-hidden">
      <div className="card-pad flex items-center gap-2">
        <Trophy className="h-5 w-5 text-warn" />
        <h2 className="h-display text-xl">
          {t(
            room?.status === 'finished'
              ? 'multi.finalScores'
              : 'multi.scoreboard',
          )}
        </h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="label border-y border-line">
            <tr>
              <th className="px-4 py-3">#</th>
              <th className="px-3 py-3">{t('multi.player')}</th>
              <th className="px-3 py-3 text-right">{t('multi.correct')}</th>
              <th className="px-4 py-3 text-right">{t(duel ? 'duel.attempts' : 'multi.points')}</th>
            </tr>
          </thead>
          <tbody>
            {scores.map((s) => (
              <tr
                key={s.uid}
                className={s.uid === user.uid ? 'bg-accent/10' : ''}
              >
                <td className="px-4 py-3 font-bold">{s.rank}</td>
                <td className="max-w-[200px] px-3 py-3">
                  <span className="block truncate font-semibold">
                    {s.name}
                    {s.uid === user.uid ? ` (${t('multi.you')})` : ''}
                  </span>
                  {!s.active && (
                    <span className="text-xs text-muted">
                      {t('multi.left')}
                    </span>
                  )}
                </td>
                <td className="px-3 py-3 text-right">{s.correct}</td>
                <td className="px-4 py-3 text-right font-bold text-accent">
                  {duel ? (s.correct ? solvedAttempts(s) : '—') : num(s.score)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="card-pad text-xs text-muted">{t(duel ? 'duel.rules' : 'multi.scoring')}</p>
    </section>
  );
  if (!code)
    return (
      <div className="space-y-6">
        {header}
        {feedback}
        <section className="card card-pad">
          <label className="block">
            <span className="label">{t('multi.name')}</span>
            <input
              className="input mt-2 max-w-md"
              minLength={2}
              maxLength={40}
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="nickname"
            />
          </label>
          <p className="mt-3 text-xs text-muted">{t('multi.privacy')}</p>
        </section>
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <section className="card card-pad space-y-4">
            <h2 className="h-display flex items-center gap-2 text-2xl">
              <Gamepad2 className="h-6 w-6 text-accent" />
              {t('multi.create')}
            </h2>
            <div>
              <div className="label mb-2">{t('coop.playStyle')}</div>
              <Seg
                value={play}
                onChange={v => { setPlay(v); if (v === 'coop' && mode === 'hot-cold') setMode('mixed'); }}
                options={[
                  { value: 'versus', label: t('coop.versus') },
                  { value: 'coop', label: t('coop.together') },
                ]}
              />
              <p className="mt-2 text-xs text-muted">{t(play === 'coop' ? 'coop.explain' : 'coop.versusExplain')}</p>
            </div>
            <div>
              <div className="label mb-2">{t('multi.game')}</div>
              <ModePicker value={mode} onChange={setMode} modes={play === 'coop' ? MATCH_MODES.filter(m => m !== 'hot-cold') : MATCH_MODES} />
            </div>
            <div className="flex flex-wrap gap-4">
              <div>
                <div className="label mb-2">{t('multi.rounds')}</div>
                <Seg
                  value={mode === 'hot-cold' ? duelCount : roundCount}
                  onChange={mode === 'hot-cold' ? setDuelCount : setRoundCount}
                  options={[
                    ...(mode === 'hot-cold' ? [{ value: '1', label: '1' }] : []),
                    { value: '5', label: '5' },
                    { value: '10', label: '10' },
                    { value: '15', label: '15' },
                  ]}
                />
              </div>
              {mode !== 'hot-cold' && <div>
                <div className="label mb-2">{t('multi.speed')}</div>
                <Seg
                  value={speed}
                  onChange={setSpeed}
                  options={(['10', '20', '30'] as const).map((v) => ({ value: v, label: t(`multi.speed.${v}`) }))}
                />
              </div>}
            </div>
            <p className="text-sm text-muted">{t(mode === 'hot-cold' ? 'duel.rules' : 'multi.rules')}</p>
            <button
              className="btn-primary"
              disabled={busy || name.trim().length < 2}
              onClick={() => void create()}
            >
              {t('multi.create')}
            </button>
          </section>
          <section className="card card-pad space-y-4">
            <h2 className="h-display text-2xl">{t('multi.join')}</h2>
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                void enter(entry);
              }}
            >
              <label className="block">
                <span className="label">{t('multi.code')}</span>
                <input
                  className="input mt-2 font-mono text-lg uppercase tracking-widest"
                  required
                  maxLength={6}
                  value={entry}
                  onChange={(e) => setEntry(e.target.value.toUpperCase())}
                  placeholder="ABC234"
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                />
              </label>
              <button
                className="btn-primary"
                disabled={busy || name.trim().length < 2}
              >
                {t('multi.join')}
              </button>
            </form>
            {saved && (
              <button
                className="btn-secondary"
                disabled={busy}
                onClick={() => void enter(saved)}
              >
                <RefreshCw className="h-4 w-4" />
                {t('multi.resume')} {saved}
              </button>
            )}
          </section>
        </div>
        <MatchStats />
      </div>
    );
  return (
    <div className="space-y-5">
      {room?.status !== 'playing' && header}
      {feedback}
      {room?.status === 'playing' && room.coop && (
        <CoopStrip result={coopResult(scores, room.totalRounds, data.livePoints)} />
      )}
      {room?.status === 'playing' && !room.coop && (
        <section
          className="match-live-strip sticky top-20 z-20 rounded-2xl border border-line bg-bg/95 p-3 shadow-lg backdrop-blur lg:top-3"
          aria-label={t('multi.liveStand')}
        >
          <div className="label mb-2 flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-accent" />
            {t('multi.liveStand')}
          </div>
          <ol className="flex gap-2 overflow-x-auto pb-1" aria-live="polite">
            {scores.map((s) => (
              <li
                key={s.uid}
                className={`min-w-[120px] rounded-xl px-3 py-2 ${s.uid === user.uid ? 'bg-accent/15' : 'bg-raised'}`}
              >
                <div className="max-w-[160px] truncate text-xs font-semibold">
                  {s.rank}. {s.name}
                </div>
                <div className="font-display text-xl font-bold text-accent">
                  {duel ? <span className="text-sm">{t('duel.summary', { n: s.correct, tries: solvedAttempts(s) })}</span>
                    : <>{num(s.score)} <span className="text-xs text-muted">{t('multi.points')}</span></>}
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}
      <section className="match-room-bar card card-pad">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="label">{t('multi.code')}</div>
            <div className="mt-1 flex items-center gap-3">
              <span className="font-mono text-3xl font-bold tracking-widest">
                {code}
              </span>
              <button
                className="btn-ghost"
                aria-label={t('multi.copy')}
                onClick={() =>
                  void run(async () => {
                    try {
                      await navigator.clipboard.writeText(code);
                      setNotice(t('multi.copied'));
                    } catch {
                      throw new Error('copy-failed');
                    }
                  })
                }
              >
                <Copy className="h-4 w-4" />
              </button>
            </div>
          </div>
          <button className="btn-ghost" onClick={() => setLeaving(true)}>
            <DoorOpen className="h-4 w-4" />
            {t('multi.leave')}
          </button>
        </div>
        <p className="mt-3 text-xs text-muted">{t('multi.connectionHint')}</p>
      </section>
      {data.loading && <p role="status">{t('app.loading')}</p>}
      {room?.status === 'lobby' && (
        <section className="match-question card card-pad space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="h-display text-2xl">{t('multi.lobby')}</h2>
            <span className="text-sm text-muted">
              {room.playerCount}/8 · {room.coop ? `${t('coop.together')} · ` : ''}{t(`multi.mode.${room.mode}`)} ·{' '}
              {room.totalRounds} {t(room.totalRounds === 1 ? 'multi.round' : 'multi.rounds')} · {room.seconds}s
            </span>
          </div>
          {duel && <p className="text-sm text-muted">{t('duel.rules')}</p>}
          <div className="flex flex-wrap items-center gap-3">
            <p className="min-w-0 flex-1 text-muted">{t('multi.invite')}</p>
            <button
              className="btn-secondary"
              onClick={() =>
                void run(async () => {
                  try {
                    if ((await shareInvite(code, t('multi.shareText', { code }))) === 'copied') setNotice(t('multi.linkCopied'));
                  } catch {
                    throw new Error('copy-failed');
                  }
                })
              }
            >
              <Share2 className="h-4 w-4" />
              {t('multi.share')}
            </button>
          </div>
          <ul className="space-y-2">
            {data.players.map((p) => (
              <li
                key={p.uid}
                className="flex items-center justify-between gap-3 rounded-xl bg-raised p-3"
              >
                <span className="min-w-0 truncate font-semibold">
                  {p.name}
                  {p.uid === room.host ? ` · ${t('multi.host')}` : ''}
                </span>
                <span
                  className={`shrink-0 text-xs font-bold ${p.ready ? 'text-accent' : 'text-muted'}`}
                >
                  {t(p.ready ? 'multi.ready' : 'multi.notReady')}
                </span>
              </li>
            ))}
          </ul>
          <FriendInvites
            players={data.players.map((p) => p.uid)}
            invite={(uid) => sendMatchInvite(code, uid, me?.name || name, room.mode)}
          />
          <div className="flex flex-wrap gap-3">
            {me && !host && (
              <button
                className="btn-secondary"
                disabled={busy}
                onClick={() => void run(() => setMatchReady(code, !me.ready))}
              >
                <Check className="h-4 w-4" />
                {t(me.ready ? 'multi.unready' : 'multi.setReady')}
              </button>
            )}
            {host && (
              <button
                className="btn-primary"
                disabled={
                  busy || active.length < 2 || !active.every((p) => p.ready)
                }
                onClick={() => void run(() => advanceMatch(code, -1, 'lobby'))}
              >
                <Play className="h-4 w-4" />
                {t('multi.start')}
              </button>
            )}
          </div>
          <p className="text-xs text-muted">
            {t(host ? 'multi.startHint' : 'multi.waitHost')}
          </p>
        </section>
      )}
      {room?.status === 'playing' && (
        <section className="match-question card card-pad space-y-5">
          <div className="flex items-center justify-between gap-3">
            <span className="label">
              {t('multi.round')} {room.round + 1}/{room.totalRounds}
            </span>
            <span
              className={`rounded-full px-3 py-1 font-mono font-bold ${seconds <= 5 && room.phase === 'question' ? 'bg-bad/10 text-bad' : 'bg-accent/10 text-accent'}`}
              role="timer"
            >
              {room.phase === 'question' ? `${seconds}s` : t('multi.review')}
            </span>
          </div>
          {current ? (
            <>
              <h2 className="h-display text-2xl">{current.prompt[lang]}</h2>
              <QuestionVisual round={current} />
              {current.kind === 'hot-cold' && <DuelRound key={current.index} round={current} own={data.ownAnswer}
                players={data.players} answers={data.answers[current.index] ?? []}
                enabled={!busy && seconds > 0 && room.phase === 'question' && !!me?.active && !!current.startedAt}
                submit={id => void run(() => submitDuelGuess(code, current.index, id))} />}
              {current.kind === 'map' && (
                <MapRound
                  round={current}
                  answers={data.answers[current.index] || []}
                  players={data.players}
                  me={user.uid}
                  own={data.ownAnswer}
                  canAnswer={!busy && seconds > 0 && room.phase === 'question' && !!me?.active && !!current.startedAt}
                  onAnswer={(pin) =>
                    void run(async () => {
                      try {
                        await submitMatchAnswer(code, room.round, pin);
                      } catch (e) {
                        if (remainingSeconds(current, room.seconds, Date.now() - offset) === 0) throw new Error('answer-late');
                        throw e;
                      }
                    })
                  }
                />
              )}
              {current.kind !== 'map' && !duel && <div className="match-options grid gap-3 sm:grid-cols-2">
                {current.options.map((option, i) => {
                  const picked = data.ownAnswer?.choice === i;
                  const revealed = current.correct !== null;
                  const crossed = !revealed && i === myTip;
                  return (
                    <button
                      key={i}
                      className={`rounded-2xl border-2 p-4 text-left text-base font-semibold transition ${revealed && i === current.correct ? 'border-accent bg-accent/10' : revealed && picked ? 'border-bad bg-bad/10' : picked ? 'border-ocean bg-ocean/10' : crossed ? 'border-dashed border-bad/40 opacity-50' : 'border-line hover:border-accent/50'} disabled:cursor-default`}
                      data-tip={crossed ? 'true' : undefined}
                      disabled={
                        crossed ||
                        busy ||
                        !!data.ownAnswer ||
                        seconds === 0 ||
                        room.phase !== 'question' ||
                        !me?.active ||
                        !current.startedAt
                      }
                      onClick={() =>
                        void run(async () => {
                          try {
                            await submitMatchAnswer(code, room.round, i);
                          } catch (e) {
                            if (remainingSeconds(current, room.seconds, Date.now() - offset) === 0)
                              throw new Error('answer-late');
                            throw e;
                          }
                        })
                      }
                    >
                      <span className="mr-2 text-muted">
                        {String.fromCharCode(65 + i)}.
                      </span>
                      {current.kind === 'flag-pick' ? (
                        <Flag code={option.nl} alt={String.fromCharCode(65 + i)} className="inline-block h-12 w-auto rounded align-middle shadow-sm" />
                      ) : (
                        option[lang]
                      )}
                      {revealed && i === current.correct && (
                        <Check className="ml-2 inline h-4 w-4 text-accent" />
                      )}
                      {revealed && picked && i !== current.correct && (
                        <X className="ml-2 inline h-4 w-4 text-bad" />
                      )}
                      {crossed && <span className="ml-2 text-xs font-bold text-bad">✗ {t('coop.yourTip')}</span>}
                    </button>
                  );
                })}
              </div>}
              {myTip !== null && current.correct === null && room.phase === 'question' && (
                <p className="rounded-xl bg-warn/10 p-3 text-sm font-semibold text-warn" role="note">
                  <Users className="mr-1.5 inline h-4 w-4" />
                  {t('coop.tipText', { option: current.kind === 'flag-pick' ? String.fromCharCode(65 + myTip) : current.options[myTip][lang] })}
                </p>
              )}
              {room.phase === 'question' && !duel && (
                <>
                  <p className="text-sm text-muted" role="status">
                    {data.ownAnswer
                      ? t(
                          data.ownAnswer.submittedAt
                            ? 'multi.answerLocked'
                            : 'multi.sending',
                        )
                      : seconds === 0
                        ? t('multi.timeUp')
                        : t(current.kind === 'map' ? 'multi.pinHint' : 'multi.choose')}
                  </p>
                  <p className="text-xs text-muted">
                    {active.filter((p) => p.lastAnswer === room.round).length}/
                    {active.length} {t('multi.answered')}
                  </p>
                </>
              )}
              {room.phase === 'review' && current.correct !== null && current.kind !== 'map' && !duel && (
                <p className="rounded-xl bg-raised p-4 font-semibold">
                  {t(
                    data.ownAnswer?.choice === current.correct
                      ? 'multi.correctAnswer'
                      : 'multi.wrongAnswer',
                  )}{' '}
                  {t('multi.answer')}:{' '}
                  {current.kind === 'flag-pick' ? (
                    <Flag code={current.options[current.correct].nl} className="inline-block h-6 w-auto rounded align-middle" />
                  ) : (
                    current.options[current.correct][lang]
                  )}
                  {data.ownAnswer?.choice !== current.correct && (
                    <span className="mt-1 block text-sm text-bad" data-testid="multi-own-pick">
                      {data.ownAnswer?.choice == null || !current.options[data.ownAnswer.choice]
                        ? t('multi.noAnswerGiven')
                        : current.kind === 'flag-pick'
                          ? <>{t('multi.yourPick', { answer: '' })}<Flag code={current.options[data.ownAnswer.choice].nl} className="inline-block h-6 w-auto rounded align-middle" /></>
                          : t('multi.yourPick', { answer: current.options[data.ownAnswer.choice][lang] })}
                    </span>
                  )}
                </p>
              )}
            </>
          ) : (
            <p role="status">{t('app.loading')}</p>
          )}
          {host && (
            <button
              className="btn-secondary"
              disabled={busy || (room.phase === 'question' && !canReveal)}
              onClick={() =>
                void run(() => advanceMatch(code, room.round, room.phase))
              }
            >
              {t(
                room.phase === 'question'
                  ? 'multi.reveal'
                  : room.round === room.totalRounds - 1
                    ? 'multi.finish'
                    : 'multi.next',
              )}
            </button>
          )}
          {!host && room.phase === 'review' && (
            <p className="text-xs text-muted">{t('multi.waitNext')}</p>
          )}
        </section>
      )}
      {room?.status === 'finished' && (
        <section className="card card-pad space-y-3 text-center">
          <h2 className="h-display text-3xl">{t('multi.finished')}</h2>
          {duel ? <p className="text-lg font-bold text-accent">{scores[0]?.correct
            ? scores.filter(s => s.rank === 1).map(s => s.name).join(' & ') + ' · ' + t('multi.winners')
            : t('duel.none')}</p> : room.coop ? (
            <CoopFinish result={coopResult(scores, room.totalRounds, data.livePoints)} scores={scores} me={user.uid} />
          ) : (
            <>
              <Podium scores={scores} me={user.uid} />
              <p className="text-muted">
                {scores
                  .filter((s) => s.rank === 1)
                  .map((s) => s.name)
                  .join(' & ')}{' '}
                · {t('multi.winners')}
              </p>
            </>
          )}
          <MatchGuessMap rounds={data.rounds} answers={data.answers} uid={user.uid} />
          {rematch && rematch.host !== user.uid && (
            <p className="text-sm font-semibold text-accent" role="status">
              {t('multi.rematchReady', {
                name:
                  data.players.find((p) => p.uid === rematch.host)?.name || '',
              })}
            </p>
          )}
          <div className="flex flex-wrap justify-center gap-2">
            <button
              className="btn-primary"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const n = me?.name || name;
                  const next = await startRematch(
                    code,
                    room,
                    data.players.map((p) => p.uid),
                    n,
                    atlas.playable,
                  );
                  remember(next);
                })
              }
            >
              <RefreshCw className="h-4 w-4" />
              {t(rematch ? 'multi.rematchJoin' : 'multi.rematch')}
            </button>
            <button
              className="btn-secondary"
              disabled={busy}
              onClick={() => remember('')}
            >
              {t('multi.newMatch')}
            </button>
          </div>
          <p className="text-xs text-muted">{t('multi.rematchHint')}</p>
        </section>
      )}
      {room?.status === 'closed' && (
        <section className="card card-pad space-y-3">
          <h2 className="h-display text-2xl">{t('multi.closed')}</h2>
          <p className="text-muted">{t('multi.closedHint')}</p>
          <button className="btn-primary" onClick={() => remember('')}>
            {t('multi.newMatch')}
          </button>
        </section>
      )}
      {room && room.status !== 'lobby' && (
        <div className="match-full-scores">{scoreboard}</div>
      )}
      {room?.status === 'playing' && !host && (
        <p className="text-xs text-muted">{t('multi.hostNeeded')}</p>
      )}
      <Modal
        open={leaving}
        onClose={() => setLeaving(false)}
        title={t('multi.leave')}
      >
        <p className="mb-4 text-muted">
          {t(
            host && room?.status !== 'finished'
              ? 'multi.hostLeave'
              : 'multi.leaveHint',
          )}
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            className="btn-secondary"
            disabled={busy}
            onClick={() => setLeaving(false)}
          >
            {t('multi.stay')}
          </button>
          <button
            className="btn-primary"
            disabled={busy}
            onClick={() => void run(exit)}
          >
            {t('multi.leave')}
          </button>
        </div>
        {problem && (
          <p role="alert" className="mt-3 text-sm text-bad">
            {messages[problem] || problem}
          </p>
        )}
      </Modal>
    </div>
  );
}
