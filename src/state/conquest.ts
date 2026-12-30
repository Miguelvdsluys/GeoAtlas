import { useEffect, useState } from 'react';
import {
  arrayUnion, collection, deleteDoc, doc, getDocs, onSnapshot, query, runTransaction, serverTimestamp, updateDoc, where, writeBatch,
  type DocumentData, type Firestore,
} from 'firebase/firestore';
import {
  CONQUEST_KEEP_DAYS, CONQUEST_QUESTIONS, OLD_QUESTIONS, endsAt, minCorrect, nextAttack, takesLand,
  type AttackResult, type ConquestGame, type ConquestLand, type ConquestPlayer, type ConquestScore,
} from '@/lib/conquest';
import { context, socialServices } from '@/state/social';
import { useConquestList } from '@/state/conquestList';

// While a server timestamp is on its way, the local clock stands in for it.
const millis = (v: { toMillis?: () => number } | null | undefined) => v?.toMillis?.() ?? Date.now();
const toGame = (id: string, v: DocumentData): ConquestGame => ({
  id, host: v.host, hostName: v.hostName, members: v.members, joined: v.joined, startedAt: millis(v.startedAt),
  questions: v.questions ?? OLD_QUESTIONS,
});
const toPlayer = (uid: string, v: DocumentData): ConquestPlayer => ({ uid, name: v.name, day: v.day, used: v.used, land: v.land });
const toLand = (id: string, v: DocumentData): ConquestLand => ({ id, owner: v.owner, from: v.from, correct: v.correct, ms: v.ms, takes: v.takes, at: millis(v.at) });

const gameRef = (db: Firestore, id: string) => doc(db, 'conquests', id);
const playerRef = (db: Firestore, id: string, uid: string) => doc(db, 'conquests', id, 'players', uid);
const landRef = (db: Firestore, id: string, land: string) => doc(db, 'conquests', id, 'lands', land);
const newPlayer = (name: string) => ({ name, day: 0, used: 0, land: '', landAt: serverTimestamp() });
const denied = (e: unknown) => (e as { code?: string }).code === 'permission-denied';

/** Keeps the shared list of your games up to date. Returns the unsubscribe function. */
export function watchConquests(uid: string): () => void {
  let stop = () => {};
  let alive = true;
  useConquestList.setState({ status: 'loading', games: [] });
  const fail = () => { if (alive) useConquestList.setState({ status: 'unavailable', games: [] }); };
  void socialServices().then(({ db }) => {
    if (!alive) return;
    stop = onSnapshot(query(collection(db, 'conquests'), where('members', 'array-contains', uid)), (snap) => {
      const old = Date.now() - CONQUEST_KEEP_DAYS * 86_400_000;
      // a game you just started has no server time yet: until the server has it, its map can't be read either
      const games = snap.docs.filter((d) => d.data().startedAt).map((d) => toGame(d.id, d.data())).sort((a, b) => b.startedAt - a.startedAt);
      useConquestList.setState({ status: 'ready', games: games.filter((g) => endsAt(g) > old) });
      // the result was visible for two weeks: the host's app clears the game away
      for (const g of games) if (g.host === uid && endsAt(g) <= old) void leaveConquest(g).catch(() => undefined);
    }, fail);
  }).catch(fail);
  return () => { alive = false; stop(); useConquestList.setState({ status: 'idle', games: [] }); };
}

/** Players and conquered countries of one game, live. */
export function useConquestGame(id: string | undefined) {
  const [players, setPlayers] = useState<ConquestPlayer[] | null>(null);
  const [lands, setLands] = useState<ConquestLand[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    setPlayers(null);
    setLands(null);
    setError(false);
    if (!id) return;
    let alive = true;
    const stops: (() => void)[] = [];
    const fail = () => { if (alive) setError(true); };
    void socialServices().then(({ db }) => {
      if (!alive) return;
      stops.push(
        onSnapshot(collection(db, 'conquests', id, 'players'), (s) => setPlayers(s.docs.map((d) => toPlayer(d.id, d.data()))), fail),
        onSnapshot(collection(db, 'conquests', id, 'lands'), (s) => setLands(s.docs.map((d) => toLand(d.id, d.data()))), fail),
      );
    }).catch(fail);
    return () => { alive = false; stops.forEach((s) => s()); };
  }, [id]);
  return { players, lands, error };
}

/** Starts a game that runs for a week from now and invites these friends. Returns its id and who could not be invited. */
export async function startConquest(name: string, friends: string[]): Promise<{ id: string; failed: string[] }> {
  const { db, uid } = await context();
  const ref = doc(collection(db, 'conquests'));
  const batch = writeBatch(db);
  batch.set(ref, { host: uid, hostName: name, members: [uid], joined: [uid], startedAt: serverTimestamp(), questions: CONQUEST_QUESTIONS });
  batch.set(playerRef(db, ref.id, uid), newPlayer(name));
  await batch.commit();
  return { id: ref.id, failed: await inviteToConquest(ref.id, friends) };
}
/** Invites friends one by one (the rules check each friendship). Returns the ones that failed. */
export async function inviteToConquest(id: string, friends: string[]): Promise<string[]> {
  const { db } = await context();
  const failed: string[] = [];
  for (const f of friends) await updateDoc(gameRef(db, id), { members: arrayUnion(f) }).catch(() => failed.push(f));
  return failed;
}
export async function joinConquest(id: string, name: string) {
  const { db, uid } = await context();
  const batch = writeBatch(db);
  batch.update(gameRef(db, id), { joined: arrayUnion(uid) });
  batch.set(playerRef(db, id, uid), newPlayer(name));
  await batch.commit();
}
/** Leaves a game (or declines the invitation): your countries become free again. When the host leaves, the game stops for everyone. */
export async function leaveConquest(g: Pick<ConquestGame, 'id' | 'host'>) {
  const { db, uid } = await context();
  const lands = await getDocs(g.host === uid ? collection(db, 'conquests', g.id, 'lands') : query(collection(db, 'conquests', g.id, 'lands'), where('owner', '==', uid)));
  if (g.host === uid) {
    const players = await getDocs(collection(db, 'conquests', g.id, 'players'));
    // the game first: without it nobody can write to it any more, and what is left may be cleared
    await deleteDoc(gameRef(db, g.id));
    await Promise.all([...lands.docs, ...players.docs].map((d) => deleteDoc(d.ref)));
    return;
  }
  await runTransaction(db, async (tx) => {
    const v = (await tx.get(gameRef(db, g.id))).data();
    if (!v) return;
    // a friend may have taken one of them in the meantime
    const mine = (await Promise.all(lands.docs.map((d) => tx.get(d.ref)))).filter((d) => d.data()?.owner === uid);
    const without = (list: string[]) => list.filter((x) => x !== uid);
    tx.update(gameRef(db, g.id), { members: without(v.members), joined: without(v.joined) });
    tx.delete(playerRef(db, g.id, uid));
    mine.forEach((d) => tx.delete(d.ref));
  });
}
/** Stopping with friends or deleting the account: out of every game. */
export async function leaveAllConquests() {
  const { db, uid } = await context();
  const games = await getDocs(query(collection(db, 'conquests'), where('members', 'array-contains', uid))).catch((e) => {
    if (denied(e)) return null; // rules not published yet: no games either
    throw e;
  });
  for (const d of games?.docs ?? []) await leaveConquest(toGame(d.id, d.data()));
}

/** Starts an attack; it counts from now on. Returns your updated player, or null when today's attacks are used up. */
export async function startAttack(g: ConquestGame, land: string): Promise<ConquestPlayer | null> {
  const { db, uid } = await context();
  return runTransaction(db, async (tx) => {
    const ref = playerRef(db, g.id, uid);
    const me = toPlayer(uid, (await tx.get(ref)).data()!);
    const next = nextAttack(g, me);
    if (!next) return null;
    tx.update(ref, { ...next, land, landAt: serverTimestamp() });
    return { ...me, ...next, land };
  });
}
/**
 * Stores the result of your open attack. The owner's result is read again here: a friend may have taken or improved the
 * country while you were playing.
 */
export async function finishAttack(g: ConquestGame, land: string, r: ConquestScore): Promise<AttackResult> {
  const { db, uid } = await context();
  const score = { correct: Math.min(g.questions, r.correct), ms: Math.max(1000, Math.round(r.ms)) };
  try {
    return await runTransaction(db, async (tx) => {
      const me = (await tx.get(playerRef(db, g.id, uid))).data();
      const snap = await tx.get(landRef(db, g.id, land));
      const now = snap.exists() ? toLand(land, snap.data()) : undefined;
      if (!me) return 'over';
      // saved before (the answer of the server got lost)
      if (me.land !== land) return now?.owner === uid && now.correct === score.correct && now.ms === score.ms ? 'taken' : 'over';
      tx.update(playerRef(db, g.id, uid), { land: '' });
      if (!takesLand(score, now, minCorrect(g))) return score.correct < minCorrect(g) ? 'missed' : 'held';
      tx.set(landRef(db, g.id, land), { owner: uid, from: now?.owner ?? '', ...score, takes: (now?.takes ?? 0) + 1, at: serverTimestamp() });
      return 'taken';
    });
  } catch (e) {
    if (denied(e)) return 'over'; // the week ended, or the host stopped the game
    throw e;
  }
}
