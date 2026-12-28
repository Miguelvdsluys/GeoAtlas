import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, Clock3, Crown, Flag as FlagIcon, Globe2, History, LogOut, Plus, Shield, Swords, Trophy, UserPlus, Users } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { useAuth } from '@/state/auth';
import { useReducedMotion } from '@/state/settings';
import { useProgress } from '@/state/progress';
import { useSocialData } from '@/state/social';
import { useConquestList } from '@/state/conquestList';
import { finishAttack, inviteToConquest, joinConquest, leaveConquest, startAttack, startConquest, useConquestGame } from '@/state/conquest';
import {
  CONQUEST_ATTACKS, CONQUEST_DAYS, CONQUEST_MAX_PLAYERS, CONQUEST_MIN, CONQUEST_QUESTIONS, attackConfig, attacksLeft, conquestColor, conquestWinKey, endsAt, isConquestWin, isRunning, minCorrect, nextAttacksAt, standings,
  type AttackResult, type ConquestGame, type ConquestLand, type ConquestScore,
} from '@/lib/conquest';
import type { QuizConfig } from '@/lib/quiz/types';
import { CountryInput, EmptyState, Modal, PageHeader, Seg, Spinner } from '@/components/ui';
import { WorldMap, type MapHandle } from '@/components/map/WorldMap';
import { QuizRunner } from '@/components/quiz/QuizRunner';
import { fmtDuration } from '@/components/quiz/LevelOutcome';
import { timeLeft } from '@/components/conquest/ConquestCard';
import { useBackHandler } from '@/hooks/useBackHandler';

/** The current time, once per half minute: for the countdowns and the end of the game. */
function useNow() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(id); }, []);
  return now;
}

export default function Conquest() {
  const { t } = useT();
  const user = useAuth((s) => s.user);
  const { status, games } = useConquestList();
  const [params, setParams] = useSearchParams();
  const [creating, setCreating] = useState(false);
  const [note, setNote] = useState('');
  const [playing, setPlaying] = useState(false);
  const social = useSocialData(user?.uid);
  const now = useNow();
  const game = games.find((g) => g.id === params.get('game')) ?? games.find((g) => isRunning(g, now)) ?? games[0];
  const open = (id: string) => setParams({ game: id }, { replace: true });
  useBackHandler(creating && games.length > 0 && (() => setCreating(false)));

  const uid = user?.uid;
  const name = social.profile?.name ?? '';
  const friends = useMemo(() => [...new Set(social.requests.filter((r) => r.status === 'accepted').map((r) => (r.from === uid ? r.to : r.from)))]
    .filter((id) => social.people[id]?.profile?.active).map((id) => ({ uid: id, name: social.people[id]!.profile!.name })), [social.requests, social.people, uid]);

  const toFriends = <Link to="/friends" className="btn-primary">{t('friendsBoard.toFriends')}</Link>;
  let body: ReactNode;
  if (!uid) body = <><EmptyState icon={<Users className="h-5 w-5" />} title={t('conquest.signIn')} action={<Link to="/account" className="btn-primary">{t('auth.signIn')}</Link>} /><Rules /></>;
  else if (social.loading || status === 'loading' || status === 'idle') body = <Spinner className="py-16" />;
  else if (!social.profile?.active) body = <><EmptyState icon={<Users className="h-5 w-5" />} title={t('conquest.share')} action={toFriends} /><Rules /></>;
  else if (status === 'unavailable') body = <EmptyState icon={<Globe2 className="h-5 w-5" />} title={t('conquest.unavailable')} />;
  else if (creating || !game) body = (
    <>
      {friends.length ? (
        <NewGame friends={friends} onStart={async (ids) => {
          const made = await startConquest(name, ids);
          setNote(made.failed.length ? t('conquest.inviteSome', { names: made.failed.map((id) => friends.find((f) => f.uid === id)?.name ?? '').join(', ') }) : '');
          setCreating(false);
          open(made.id);
        }} />
      ) : <EmptyState icon={<UserPlus className="h-5 w-5" />} title={t('conquest.noFriends')} action={toFriends} />}
      <Rules />
    </>
  );
  else body = <Game key={game.id} game={game} uid={uid} name={name} friends={friends} now={now} onPlaying={setPlaying} />;

  return (
    <div className="space-y-5">
      {!playing && (
        <PageHeader eyebrow={t('games.title')} title={t('conquest.title')} subtitle={game && !creating ? undefined : t('conquest.subtitle')} icon={<Globe2 className="h-4 w-4" />}
          actions={game && uid && social.profile?.active ? <button className="btn-secondary" onClick={() => setCreating((v) => !v)}>{creating ? t('common.back') : <><Plus className="h-4 w-4" />{t('conquest.new')}</>}</button> : undefined} />
      )}
      {!playing && !creating && games.length > 1 && game && (
        <Seg value={game.id} onChange={open} ariaLabel={t('conquest.title')} options={games.map((g) => ({ value: g.id, label: g.host === uid ? t('conquest.myGame') : t('conquest.gameOf', { name: g.hostName }) }))} />
      )}
      {!playing && note && <p role="alert" className="rounded-xl bg-warn/10 p-3 text-sm">{note}</p>}
      {body}
    </div>
  );
}

function Rules({ q = CONQUEST_QUESTIONS, min = CONQUEST_MIN }: { q?: number; min?: number }) {
  const { t } = useT();
  const rows = [
    [FlagIcon, t('conquest.how1', { q, min })],
    [Swords, t('conquest.how2')],
    [Trophy, t('conquest.how3', { n: CONQUEST_ATTACKS, days: CONQUEST_DAYS })],
  ] as const;
  return (
    <section className="card card-pad">
      <h2 className="h-display mb-3 text-xl">{t('conquest.howTitle')}</h2>
      <ul className="space-y-3">
        {rows.map(([I, text]) => <li key={text} className="flex items-start gap-3 text-sm"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent"><I className="h-4 w-4" /></span><span className="pt-1.5">{text}</span></li>)}
      </ul>
    </section>
  );
}

type Friend = { uid: string; name: string };

/** Friends to tick, at most `max`. */
function FriendPicker({ friends, picked, onChange, max }: { friends: Friend[]; picked: string[]; onChange: (ids: string[]) => void; max: number }) {
  return (
    <div className="flex flex-wrap gap-2">
      {friends.map((f) => {
        const on = picked.includes(f.uid);
        return (
          <button key={f.uid} type="button" aria-pressed={on} disabled={!on && picked.length >= max} className={`chip min-h-[44px] px-4 text-sm disabled:opacity-40 ${on ? 'chip-on' : ''}`}
            onClick={() => onChange(on ? picked.filter((x) => x !== f.uid) : [...picked, f.uid])}>
            {on && <Check className="h-4 w-4" />}{f.name}
          </button>
        );
      })}
    </div>
  );
}

function NewGame({ friends, onStart }: { friends: Friend[]; onStart: (ids: string[]) => Promise<void> }) {
  const { t } = useT();
  const max = CONQUEST_MAX_PLAYERS - 1;
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const start = async () => {
    setBusy(true);
    setError(false);
    try { await onStart(picked); } catch { setError(true); setBusy(false); }
  };
  return (
    <section className="card card-pad space-y-4">
      <div>
        <h2 className="h-display text-xl">{t('conquest.newTitle')}</h2>
        <p className="mt-1 text-sm text-muted">{t('conquest.newText', { max })}</p>
      </div>
      <FriendPicker friends={friends} picked={picked} onChange={setPicked} max={max} />
      <button className="btn-primary" disabled={!picked.length || busy} onClick={start}><Swords className="h-4 w-4" />{t('conquest.start')}</button>
      {error && <p role="alert" className="text-sm text-bad">{t('conquest.error')}</p>}
    </section>
  );
}

const seenKey = (id: string) => `geoatlas-conquest-visit:${id}`;

function Game({ game, uid, name, friends, now, onPlaying }: { game: ConquestGame; uid: string; name: string; friends: Friend[]; now: number; onPlaying: (on: boolean) => void }) {
  const atlas = useAtlas();
  const tx = useT();
  const { t } = tx;
  const { players, lands, error } = useConquestGame(game.id);
  const mapRef = useRef<MapHandle>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [attack, setAttack] = useState<{ land: string; cfg: QuizConfig } | null>(null);
  const [leaving, setLeaving] = useState(false);
  // what happened since the previous visit; this visit is written down for the next one
  const [lastVisit] = useState(() => { try { return Number(localStorage.getItem(seenKey(game.id))) || Infinity; } catch { return Infinity; } });
  useEffect(() => { try { localStorage.setItem(seenKey(game.id), String(Date.now())); } catch { /* private mode */ } }, [game.id]);
  useEffect(() => { onPlaying(!!attack); return () => onPlaying(false); }, [attack, onPlaying]);

  const valid = useMemo(() => new Set(atlas.playable.map((c) => c.id)), [atlas]);
  const landById = useMemo(() => new Map((lands ?? []).map((l) => [l.id, l])), [lands]);
  const fills = useMemo(() => Object.fromEntries((lands ?? []).map((l) => [l.id, conquestColor(game, l.owner)])), [lands, game]);
  const table = useMemo(() => standings(players ?? [], lands ?? [], (id) => valid.has(id)), [players, lands, valid]);
  const events = useMemo(() => (lands ?? []).filter((l) => valid.has(l.id)).sort((a, b) => b.at - a.at), [lands, valid]);
  const joined = game.joined.includes(uid);
  const running = isRunning(game, now);
  const me = players?.find((p) => p.uid === uid);
  const won = joined && !running && !!players && !!lands && isConquestWin(uid, players, table);
  useEffect(() => {
    const st = useProgress.getState();
    if (won && !st.counters[conquestWinKey(game.id)]) st.bumpCounter(conquestWinKey(game.id));
  }, [won, game.id]);

  const run = async (action: () => Promise<void>, message = t('conquest.error')) => {
    if (busy) return;
    setBusy(true);
    setProblem('');
    try { await action(); } catch { setProblem(message); } finally { setBusy(false); }
  };

  if (!joined) {
    return (
      <>
        <section className="card card-pad space-y-4" data-testid="conquest-invite">
          <div>
            <h2 className="h-display text-2xl">{t('conquest.inviteTitle', { name: game.hostName })}</h2>
            <p className="mt-2 text-sm text-muted">{t('conquest.inviteText')}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {running && <button className="btn-primary" disabled={busy} onClick={() => run(() => joinConquest(game.id, name))}><Swords className="h-4 w-4" />{t('conquest.join')}</button>}
            <button className="btn-ghost" disabled={busy} onClick={() => run(() => leaveConquest(game))}>{t('conquest.decline')}</button>
          </div>
          {problem && <p role="alert" className="text-sm text-bad">{problem}</p>}
        </section>
        <Rules q={game.questions} min={minCorrect(game)} />
      </>
    );
  }
  if (error) return <EmptyState icon={<Globe2 className="h-5 w-5" />} title={t('conquest.unavailable')} />;
  if (!players || !lands) return <Spinner className="py-16" />;
  if (attack) return <Attack game={game} uid={uid} owner={landById.get(attack.land)?.owner} land={attack.land} cfg={attack.cfg} onExit={() => { setAttack(null); setSelected(attack.land); }} />;

  const playerName = (id: string) => (id === uid ? t('friends.you') : players.find((p) => p.uid === id)?.name ?? t('conquest.someone'));
  const country = (id: string) => tx.name(atlas.byId.get(id));
  const left = attacksLeft(game, me, now);
  const refill = nextAttacksAt(game, now);
  const lost = events.filter((l) => l.from === uid && l.owner !== uid && l.at > lastVisit);
  // on a phone the panel with the attack button is below the map, partly behind the navigation bar
  const pick = (id: string, fly = false) => {
    if (!valid.has(id)) return;
    setProblem('');
    setSelected(id);
    requestAnimationFrame(() => panelRef.current?.scrollIntoView?.({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' }));
    if (fly) mapRef.current?.flyTo([id], { maxZoom: 6 });
  };
  const begin = (land: string) => run(async () => {
    const p = await startAttack(game, land);
    if (!p) { setProblem(t('conquest.noAttacks')); return; }
    setAttack({ land, cfg: attackConfig(game, uid, p) });
  }, t('conquest.clock'));

  return (
    <div className="space-y-5">
      {!running && <Outcome table={table} uid={uid} />}
      {running && (
        <section className="card grid grid-cols-3 divide-x divide-line text-center" aria-label={t('conquest.title')}>
          <Stat label={t('conquest.lands')} value={String(table.find((r) => r.uid === uid)?.lands ?? 0)} />
          <Stat label={t('conquest.attacks')} value={t('conquest.attacksN', { n: left, max: CONQUEST_ATTACKS })} testId="conquest-attacks"
            sub={refill ? t('conquest.refill', { time: timeLeft(tx, refill, now) }) : t('conquest.lastDay')} />
          <Stat label={t('conquest.left')} value={timeLeft(tx, endsAt(game), now)} />
        </section>
      )}
      {lost.length > 0 && <p role="status" className="rounded-xl bg-warn/10 p-3 text-sm font-semibold" data-testid="conquest-lost">{t('conquest.lost', { list: lost.map((l) => `${country(l.id)} (${playerName(l.owner)})`).join(', ') })}</p>}
      {running && me?.land && valid.has(me.land) && (
        <section className="card flex flex-wrap items-center gap-3 border-accent/40 p-4" data-testid="conquest-pending">
          <Swords className="h-5 w-5 shrink-0 text-accent" />
          <div className="min-w-0 flex-1 basis-48 text-sm"><div className="font-semibold">{t('conquest.pending', { land: country(me.land) })}</div><div className="text-muted">{t('conquest.pendingNote')}</div></div>
          <button className="btn-primary" onClick={() => setAttack({ land: me.land, cfg: attackConfig(game, uid, me) })}>{t('conquest.resume')}</button>
        </section>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[1.7fr_1fr]">
        <section className="card overflow-hidden">
          <div className="h-[46vh] min-h-[280px] sm:h-[30rem]">
            <WorldMap ref={mapRef} layer="plain" fills={fills} selected={selected} onCountryClick={(id) => pick(id)} ariaLabel={t('conquest.title')}
              tooltip={(id) => (valid.has(id) ? `${country(id)} · ${landById.has(id) ? playerName(landById.get(id)!.owner) : t('conquest.free')}` : country(id))} />
          </div>
          <div ref={panelRef} className="scroll-mb-24 space-y-3 border-t border-line p-4 lg:scroll-mb-4">
            {selected
              ? <LandPanel total={game.questions} min={minCorrect(game)} name={country(selected)} land={landById.get(selected)} owner={landById.has(selected) ? playerName(landById.get(selected)!.owner) : ''} mine={landById.get(selected)?.owner === uid}
                  color={fills[selected]} running={running} left={left} busy={busy} onAttack={() => begin(selected)} />
              : <p className="text-sm text-muted">{t('conquest.pick')}</p>}
            {problem && <p role="alert" className="text-sm text-bad">{problem}</p>}
            <CountryInput onPick={(c) => pick(c.id, true)} placeholder={t('conquest.search')} />
          </div>
        </section>

        <div className="space-y-5">
          <section className="card p-4 sm:p-5">
            <h2 className="h-display mb-3 text-xl">{running ? t('conquest.standings') : t('conquest.final')}</h2>
            <ol className="space-y-1.5" data-testid="conquest-standings">
              {table.map((r) => (
                <li key={r.uid} className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm ${r.uid === uid ? 'bg-accent/10 font-semibold' : 'bg-raised'}`}>
                  <span className="w-4 text-center font-mono text-xs text-muted">{r.rank}</span>
                  <span className="h-4 w-4 shrink-0 rounded-full border border-line" style={{ background: conquestColor(game, r.uid) }} />
                  <span className="min-w-0 flex-1 truncate">{playerName(r.uid)}</span>
                  {r.rank === 1 && r.lands > 0 && <Crown className="h-4 w-4 text-warn" />}
                  <span className="tabular-nums">{r.lands === 1 ? t('conquest.landOne') : t('conquest.landsN', { n: r.lands })}</span>
                </li>
              ))}
            </ol>
          </section>
          <section className="card p-4 sm:p-5">
            <h2 className="h-display mb-3 flex items-center gap-2 text-xl"><History className="h-5 w-5 text-muted" />{t('conquest.events')}</h2>
            {!events.length && <p className="text-sm text-muted">{t('conquest.noEvents')}</p>}
            <ul className="space-y-2 text-sm">
              {events.slice(0, 6).map((l) => (
                <li key={l.id}>
                  <button className="flex w-full items-start gap-2.5 text-left hover:text-accent" onClick={() => pick(l.id, true)}>
                    <span className="mt-1 h-3 w-3 shrink-0 rounded-full" style={{ background: fills[l.id] }} />
                    <span className="min-w-0 flex-1">
                      {t(!l.from ? 'conquest.eventTook' : l.from === l.owner ? 'conquest.eventKept' : 'conquest.eventFrom', { name: playerName(l.owner), land: country(l.id), from: l.from === uid ? t('conquest.you') : playerName(l.from) })}
                      <span className="block text-xs text-muted">{tx.date(l.at, { weekday: 'short', hour: '2-digit', minute: '2-digit' })} · {t('conquest.result', { correct: l.correct, total: game.questions, time: fmtDuration(l.ms) })}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
          <Players game={game} uid={uid} friends={friends} running={running} onLeave={() => setLeaving(true)} />
        </div>
      </div>
      <Rules q={game.questions} min={minCorrect(game)} />
      <Modal open={leaving} onClose={() => setLeaving(false)} title={game.host === uid ? t('conquest.stop') : t('conquest.leave')}>
        <p className="mb-4 text-sm text-muted">{game.host === uid ? t('conquest.stopText') : t('conquest.leaveText')}</p>
        <button className="btn-primary" disabled={busy} onClick={() => run(async () => { await leaveConquest(game); setLeaving(false); })}>{game.host === uid ? t('conquest.stop') : t('conquest.leave')}</button>
        {problem && <p role="alert" className="mt-3 text-sm text-bad">{problem}</p>}
      </Modal>
    </div>
  );
}

function Stat({ label, value, sub, testId }: { label: string; value: string; sub?: string; testId?: string }) {
  return (
    <div className="p-3 sm:p-4" data-testid={testId}>
      <div className="label max-sm:text-[0.625rem] max-sm:tracking-wide">{label}</div>
      <div className="mt-1 font-display text-lg font-semibold sm:text-2xl">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
    </div>
  );
}

/** The chosen country: who has it, what you need, and the button. No flag here, because that can be a question. */
function LandPanel({ total, min, name, land, owner, mine, color, running, left, busy, onAttack }: {
  total: number; min: number; name: string; land?: ConquestLand; owner: string; mine: boolean; color?: string; running: boolean; left: number; busy: boolean; onAttack: () => void;
}) {
  const { t } = useT();
  const need = !land ? t('conquest.needFree', { min, total })
    : land.correct >= total ? t('conquest.needFaster', { total, time: fmtDuration(land.ms) })
      : t('conquest.needBeat', { correct: land.correct, time: fmtDuration(land.ms) });
  return (
    <div className="flex flex-wrap items-center gap-3" data-testid="conquest-land">
      <div className="min-w-0 flex-1 basis-52">
        <div className="font-display text-xl font-semibold">{name}</div>
        <div className="flex items-center gap-1.5 text-sm">
          {land && <span className="h-3 w-3 rounded-full" style={{ background: color }} />}
          {land ? `${mine ? t('conquest.yours') : t('conquest.ownedBy', { name: owner })} · ${t('conquest.result', { correct: land.correct, total, time: fmtDuration(land.ms) })}` : t('conquest.free')}
        </div>
        {running && <p className="mt-1 text-sm text-muted">{left ? need : t('conquest.noAttacks')}</p>}
      </div>
      {running && (
        <button className={mine ? 'btn-secondary' : 'btn-primary'} disabled={!left || busy} onClick={onAttack} data-testid="conquest-attack">
          {mine ? <Shield className="h-4 w-4" /> : <Swords className="h-4 w-4" />}{mine ? t('conquest.improve') : land ? t('conquest.attack') : t('conquest.take')}
        </button>
      )}
    </div>
  );
}

function Players({ game, uid, friends, running, onLeave }: { game: ConquestGame; uid: string; friends: Friend[]; running: boolean; onLeave: () => void }) {
  const { t } = useT();
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const host = game.host === uid;
  const waiting = game.members.length - game.joined.length;
  const free = friends.filter((f) => !game.members.includes(f.uid));
  const invite = async () => {
    setBusy(true);
    setError(false);
    try { setError((await inviteToConquest(game.id, picked)).length > 0); setPicked([]); } catch { setError(true); } finally { setBusy(false); }
  };
  return (
    <section className="card space-y-3 p-4 sm:p-5">
      <h2 className="h-display flex items-center gap-2 text-xl"><Users className="h-5 w-5 text-muted" />{t('conquest.players')}</h2>
      {waiting > 0 && <p className="flex items-center gap-1.5 text-sm text-muted"><Clock3 className="h-4 w-4" />{t('conquest.invited', { n: waiting })}</p>}
      {host && running && free.length > 0 && game.members.length < CONQUEST_MAX_PLAYERS && (
        <>
          <FriendPicker friends={free} picked={picked} onChange={setPicked} max={CONQUEST_MAX_PLAYERS - game.members.length} />
          <button className="btn-secondary" disabled={!picked.length || busy} onClick={invite}><UserPlus className="h-4 w-4" />{t('conquest.invite')}</button>
        </>
      )}
      {error && <p role="alert" className="text-sm text-bad">{t('conquest.error')}</p>}
      <button className="btn-ghost text-sm text-muted" onClick={onLeave}><LogOut className="h-4 w-4" />{host ? t('conquest.stop') : t('conquest.leave')}</button>
    </section>
  );
}

function Outcome({ table, uid }: { table: ReturnType<typeof standings>; uid: string }) {
  const { t } = useT();
  const winners = table.filter((r) => r.rank === 1 && r.lands > 0);
  const title = !winners.length ? t('conquest.nobody')
    : winners.length > 1 ? t('conquest.shared', { names: winners.map((w) => (w.uid === uid ? t('friends.you') : w.name)).join(', ') })
      : winners[0].uid === uid ? t('conquest.win') : t('conquest.winner', { name: winners[0].name });
  return (
    <section className="card relative overflow-hidden bg-navy p-6 text-center text-white" data-testid="conquest-outcome">
      <div className="topo-bg absolute inset-0 opacity-60" />
      <div className="relative"><Trophy className="mx-auto h-10 w-10 text-sand" /><h2 className="h-display mt-3 text-2xl">{title}</h2></div>
    </section>
  );
}

/** The quiz of one attack, and what it did to the country. */
function Attack({ game, uid, owner, land, cfg, onExit }: { game: ConquestGame; uid: string; /** who has the country now */ owner?: string; land: string; cfg: QuizConfig; onExit: () => void }) {
  const atlas = useAtlas();
  const tx = useT();
  const { t } = tx;
  const [score, setScore] = useState<ConquestScore | null>(null);
  const [result, setResult] = useState<AttackResult | 'saving' | 'failed'>('saving');
  const save = async (s: ConquestScore) => {
    setResult('saving');
    try {
      const r = await finishAttack(game, land, s);
      // making your own country stronger is not a conquest
      if (r === 'taken' && owner !== uid) {
        const st = useProgress.getState();
        st.bumpCounter('conquest:taken');
        if (owner) st.bumpCounter('conquest:stolen');
      }
      setResult(r);
    } catch { setResult('failed'); }
  };
  const name = tx.name(atlas.byId.get(land));
  const outcome = result === 'saving' ? <Spinner label={t('conquest.saving')} />
    : result === 'failed' ? <div role="alert" className="space-y-3 text-sm"><p className="text-bad">{t('conquest.error')}</p><button className="btn-primary" onClick={() => score && void save(score)}>{t('conquest.retry')}</button></div>
      : (
        <div className="flex items-center gap-3" role="status" data-testid="conquest-result">
          <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${result === 'taken' ? 'bg-good/15 text-good' : 'bg-warn/15 text-warn'}`}>{result === 'taken' ? <FlagIcon className="h-6 w-6" /> : <Shield className="h-6 w-6" />}</span>
          <p className="font-display text-lg font-semibold">{t(`conquest.out.${result}`, { land: name, min: minCorrect(game) })}</p>
        </div>
      );
  return (
    <QuizRunner cfg={cfg} embedded onExit={onExit} outcome={outcome}
      onFinished={(s) => { const r = { correct: s.correct, ms: s.ms }; setScore(r); void save(r); }} />
  );
}
