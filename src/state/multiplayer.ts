import { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { firebaseServices, useAuth } from '@/state/auth';
import { socialDatabase } from '@/state/socialFirebase';
import { isNative } from '@/lib/native';
import {
  MAX_PLAYERS,
  countryId,
  countryKey,
  makeMatchQuestions,
  withCoopTips,
  roundPoints,
  parseRoomCode,
  roomCode,
  rematchCode,
  REMATCH_ATTEMPTS,
  type MatchMode,
  type MatchRoom,
  type MatchPlayer,
  type MatchRound,
  type MatchAnswer,
  type MatchQuestion,
} from '@/lib/multiplayer';
import type { Country } from '@/data/types';
import { clueFor } from '@/lib/hotcold';

async function context() {
  const { app, auth } = await firebaseServices();
  const uid = auth.currentUser?.uid;
  if (!uid || useAuth.getState().user?.uid !== uid)
    throw new Error('unauthenticated');
  return { db: socialDatabase(app, isNative), uid };
}
const roomRef = (db: Firestore, code: string) =>
  doc(db, 'multiplayer', parseRoomCode(code));
function playerName(name: string) {
  const n = name.trim();
  if (n.length < 2 || n.length > 40) throw new Error('invalid-name');
  return n;
}
function questionRound(q: MatchQuestion, index: number) {
  const { target: _secret, ...open } = q; // eslint-disable-line @typescript-eslint/no-unused-vars
  return {
    ...open,
    index,
    correct: null,
    startedAt: serverTimestamp(),
    revealedAt: null,
  };
}
export async function createMatch(
  name: string,
  mode: MatchMode,
  totalRounds: number,
  countries: Country[],
  codes?: string[],
  seconds = 20,
  coop = false,
): Promise<string> {
  const { db, uid } = await context();
  const n = playerName(name);
  for (let attempt = 0; attempt < (codes?.length ?? 4); attempt++) {
    const code = codes?.[attempt] ?? roomCode();
    const ref = roomRef(db, code);
    const plain = makeMatchQuestions(countries, mode, totalRounds, mode === 'hot-cold' ? crypto.randomUUID() : code);
    const questions = coop ? withCoopTips(plain, code) : plain;
    try {
      await runTransaction(db, async (tx) => {
        if ((await tx.get(ref)).exists()) throw new Error('room-code-taken');
        tx.set(ref, {
          host: uid,
          mode,
          totalRounds,
          seconds: mode === 'hot-cold' ? 90 : seconds,
          playerCount: 1,
          status: 'lobby',
          phase: 'lobby',
          round: -1,
          ...(coop ? { coop: true } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(ref, 'players', uid), {
          name: n,
          ready: true,
          active: true,
          lastAnswer: -1,
          joinedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        questions.forEach((q, i) =>
          tx.set(doc(ref, 'questions', String(i)), q),
        );
      });
      return code;
    } catch (e) {
      if ((e as Error).message !== 'room-code-taken') throw e;
    }
  }
  throw new Error('room-code-taken');
}
/** A rematch room is joinable when one of the players of the finished match opened it. */
function isRematch(data: MatchRoom | undefined, players: string[]) {
  return !!data && data.status === 'lobby' && players.includes(data.host);
}
/** Starts a rematch with the same settings, or joins it when another player was quicker. */
export async function startRematch(
  code: string,
  room: MatchRoom,
  players: string[],
  name: string,
  countries: Country[],
): Promise<string> {
  const { db } = await context();
  for (let attempt = 0; attempt < REMATCH_ATTEMPTS; attempt++) {
    const next = rematchCode(code, attempt);
    for (let tries = 0; tries < 2; tries++) {
      const snap = await getDoc(roomRef(db, next));
      if (snap.exists()) {
        if (isRematch(snap.data() as MatchRoom, players)) {
          await joinMatch(next, name);
          return next;
        }
        break; // taken by an unrelated room: try the next code
      }
      try {
        return await createMatch(name, room.mode, room.totalRounds, countries, [next], room.seconds, !!room.coop);
      } catch (e) {
        if ((e as Error).message !== 'room-code-taken') throw e; // someone else just created it: look again
      }
    }
  }
  throw new Error('room-code-taken');
}
/** Watches for a rematch of a finished match that another player opened. */
export function useRematch(code: string, players: string[]) {
  const [next, setNext] = useState<{ code: string; host: string } | null>(null);
  const key = players.slice().sort().join(',');
  useEffect(() => {
    setNext(null);
    if (!code || !key) return;
    let alive = true;
    const stops: (() => void)[] = [];
    const found: ({ code: string; host: string } | null)[] = Array(REMATCH_ATTEMPTS).fill(null);
    const publish = () => alive && setNext(found.find(Boolean) ?? null);
    context()
      .then(({ db }) => {
        if (!alive) return;
        for (let attempt = 0; attempt < REMATCH_ATTEMPTS; attempt++) {
          const c = rematchCode(code, attempt);
          stops.push(
            onSnapshot(
              roomRef(db, c),
              (snap) => {
                const data = snap.data() as MatchRoom | undefined;
                found[attempt] = isRematch(data, key.split(',')) ? { code: c, host: data!.host } : null;
                publish();
              },
              () => {},
            ),
          );
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
      stops.forEach((stop) => stop());
    };
  }, [code, key]);
  return next;
}
export async function joinMatch(code: string, name: string) {
  const { db, uid } = await context();
  const ref = roomRef(db, code);
  const n = playerName(name);
  await runTransaction(db, async (tx) => {
    const room = await tx.get(ref),
      player = await tx.get(doc(ref, 'players', uid));
    if (!room.exists()) throw new Error('room-not-found');
    const r = room.data() as MatchRoom;
    if (r.status === 'closed') throw new Error('room-closed');
    if (player.exists()) {
      if (r.status !== 'finished')
        tx.update(doc(ref, 'players', uid), {
          active: true,
          updatedAt: serverTimestamp(),
        });
      return;
    }
    if (r.status !== 'lobby') throw new Error('already-started');
    if (r.playerCount >= MAX_PLAYERS) throw new Error('room-full');
    tx.set(doc(ref, 'players', uid), {
      name: n,
      ready: false,
      active: true,
      lastAnswer: -1,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    tx.update(ref, {
      playerCount: r.playerCount + 1,
      updatedAt: serverTimestamp(),
    });
  });
}
export async function setMatchReady(code: string, ready: boolean) {
  const { db, uid } = await context();
  const batch = writeBatch(db);
  batch.update(doc(roomRef(db, code), 'players', uid), {
    ready,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}
export async function leaveMatch(code: string) {
  const { db, uid } = await context();
  const ref = roomRef(db, code);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref),
      p = await tx.get(doc(ref, 'players', uid));
    if (!snap.exists() || !p.exists()) return;
    const r = snap.data() as MatchRoom;
    if (r.host === uid && (r.status === 'lobby' || r.status === 'playing'))
      tx.update(ref, {
        status: 'closed',
        phase: 'closed',
        updatedAt: serverTimestamp(),
      });
    else if (r.status === 'lobby') {
      tx.delete(doc(ref, 'players', uid));
      tx.update(ref, {
        playerCount: r.playerCount - 1,
        updatedAt: serverTimestamp(),
      });
    } else
      tx.update(doc(ref, 'players', uid), {
        active: false,
        updatedAt: serverTimestamp(),
      });
  });
}
export async function advanceMatch(
  code: string,
  expectedRound: number,
  expectedPhase: MatchRoom['phase'],
) {
  const { db, uid } = await context();
  const ref = roomRef(db, code);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('room-not-found');
    const r = snap.data() as MatchRoom;
    if (r.host !== uid) throw new Error('not-host');
    if (
      r.round !== expectedRound ||
      r.phase !== expectedPhase ||
      r.status === 'closed' ||
      r.status === 'finished'
    )
      return;
    if (r.phase === 'question') {
      const question = await tx.get(doc(ref, 'questions', String(r.round)));
      const q = question.data() as MatchQuestion;
      tx.update(doc(ref, 'rounds', String(r.round)), {
        correct: q.correct,
        revealedAt: serverTimestamp(),
        ...(q.target ? { target: q.target } : {}),
      });
      tx.update(ref, { phase: 'review', updatedAt: serverTimestamp() });
    } else if (r.phase === 'review' && r.round === r.totalRounds - 1) {
      tx.update(ref, {
        status: 'finished',
        phase: 'finished',
        updatedAt: serverTimestamp(),
      });
    } else {
      if (r.phase === 'lobby' && r.playerCount < 2)
        throw new Error('need-players');
      const index = r.round + 1;
      const question = await tx.get(doc(ref, 'questions', String(index)));
      if (!question.exists()) throw new Error('missing-question');
      tx.set(
        doc(ref, 'rounds', String(index)),
        questionRound(question.data() as MatchQuestion, index),
      );
      tx.update(ref, {
        status: 'playing',
        phase: 'question',
        round: index,
        updatedAt: serverTimestamp(),
      });
    }
  });
}
export async function submitMatchAnswer(
  code: string,
  index: number,
  choice: number | { lat: number; lng: number },
) {
  const { db, uid } = await context();
  const ref = roomRef(db, code);
  const batch = writeBatch(db);
  const given = typeof choice === 'number' ? { choice }
    // a pin, rounded to about a kilometre
    : { lat: Math.max(-90, Math.min(90, Math.round(choice.lat * 100) / 100)), lng: Math.max(-180, Math.min(180, Math.round(choice.lng * 100) / 100)) };
  batch.set(doc(ref, 'rounds', String(index), 'answers', uid), {
    ...given,
    submittedAt: serverTimestamp(),
  });
  batch.update(doc(ref, 'players', uid), {
    lastAnswer: index,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}
export async function submitDuelGuess(code: string, index: number, id: string) {
  const { db, uid } = await context();
  const ref = doc(roomRef(db, code), 'rounds', String(index), 'answers', uid);
  await runTransaction(db, async tx => {
    const previous = (await tx.get(ref)).data() as MatchAnswer | undefined;
    const guesses = previous?.guesses ?? [];
    const key = countryKey(id);
    if (guesses.includes(key)) return;
    tx.set(ref, { guesses: [...guesses, key], clues: previous?.clues ?? [], submittedAt: serverTimestamp() });
  });
}

// Only the host can read the solution. Return clues to each player on their private answer.
export async function publishDuelClues(code: string, index: number, pending: MatchAnswer[], countries: Map<string, Country>) {
  const { db } = await context();
  const ref = roomRef(db, code);
  const secret = await getDoc(doc(ref, 'questions', String(index)));
  const target = countries.get(countryId(secret.data()!.correct))!;
  await Promise.all(pending.map(async ({ uid }) => {
    const answer = doc(ref, 'rounds', String(index), 'answers', uid);
    await runTransaction(db, async tx => {
      const { guesses, clues } = (await tx.get(answer)).data() as MatchAnswer;
      if (!guesses || !clues || guesses.length === clues.length) return;
      const guess = countries.get(countryId(guesses[clues.length]));
      if (guess?.sovereign) tx.update(answer, { clues: [...clues, clueFor(guess, target)] });
    });
  }));
}

export async function publishMatchPoints(code: string, index: number) {
  const { db, uid } = await context();
  const ref = roomRef(db, code);
  const room = await getDoc(ref);
  if (room.data()?.host !== uid) return;
  const answers = await getDocs(
    collection(ref, 'rounds', String(index), 'answers'),
  );
  await Promise.all(
    answers.docs.map(async (answer) => {
      await runTransaction(db, async (tx) => {
        const pointRef = doc(ref, 'rounds', String(index), 'points', answer.id);
        const existing = await tx.get(pointRef);
        if (existing.exists()) return;
        const round = await tx.get(doc(ref, 'rounds', String(index)));
        const question = await tx.get(doc(ref, 'questions', String(index)));
        const submission = await tx.get(
          doc(ref, 'rounds', String(index), 'answers', answer.id),
        );
        if (
          !round.exists() ||
          !question.exists() ||
          !submission.data()?.submittedAt
        )
          return;
        const scoredRound = {
          ...round.data(),
          correct: question.data()!.correct,
          target: question.data()!.target ?? null,
        } as MatchRound;
        const points = roundPoints(
          scoredRound,
          { ...submission.data(), uid: answer.id } as MatchAnswer,
          room.data()!.seconds,
        );
        tx.set(pointRef, { points, createdAt: serverTimestamp() });
      });
    }),
  );
}

export interface MatchData {
  room: MatchRoom | null;
  players: MatchPlayer[];
  rounds: MatchRound[];
  answers: Record<number, MatchAnswer[]>;
  ownAnswer: MatchAnswer | null;
  livePoints: Record<number, Record<string, number>>;
  loading: boolean;
  error: string | null;
}
export function useMatch(code: string, uid?: string) {
  const [revision, retry] = useState(0);
  const [data, setData] = useState<MatchData>({
    room: null,
    players: [],
    rounds: [],
    answers: {},
    ownAnswer: null,
    livePoints: {},
    loading: false,
    error: null,
  });
  useEffect(() => {
    let alive = true;
    const stops: (() => void)[] = [];
    setData({
      room: null,
      players: [],
      rounds: [],
      answers: {},
      ownAnswer: null,
      livePoints: {},
      loading: !!code && !!uid,
      error: null,
    });
    if (code && uid)
      context()
        .then(({ db }) => {
          if (!alive) return;
          const ref = roomRef(db, code);
          const fail = (e: { code?: string; message?: string }) => {
            if (alive)
              setData((d) => ({
                ...d,
                error: e.code || e.message || 'unknown',
                loading: false,
              }));
          };
          stops.push(
            onSnapshot(
              ref,
              (snap) => {
                if (alive)
                  setData((d) => ({
                    ...d,
                    room: snap.exists() ? (snap.data() as MatchRoom) : null,
                    loading: false,
                    error: snap.exists() ? d.error : 'room-not-found',
                  }));
              },
              fail,
            ),
          );
          stops.push(
            onSnapshot(
              collection(ref, 'players'),
              (snap) => {
                if (alive)
                  setData((d) => ({
                    ...d,
                    players: snap.docs.map(
                      (p) => ({ ...p.data(), uid: p.id }) as MatchPlayer,
                    ),
                  }));
              },
              fail,
            ),
          );
          stops.push(
            onSnapshot(
              collection(ref, 'rounds'),
              (snap) => {
                if (alive)
                  setData((d) => ({
                    ...d,
                    rounds: snap.docs
                      .map((r) => r.data() as MatchRound)
                      .sort((a, b) => a.index - b.index),
                  }));
              },
              fail,
            ),
          );
        })
        .catch((e) => {
          if (alive)
            setData((d) => ({
              ...d,
              loading: false,
              error: e.code || e.message,
            }));
        });
    return () => {
      alive = false;
      stops.forEach((s) => s());
    };
  }, [code, uid, revision]);
  const revealed = data.rounds
    .filter(
      (r) =>
        r.correct !== null ||
        (data.room?.host === uid && r.index === data.room?.round),
    )
    .map((r) => r.index)
    .join(',');
  useEffect(() => {
    let alive = true;
    const stops: (() => void)[] = [];
    if (code && uid && revealed)
      context()
        .then(({ db }) => {
          if (!alive) return;
          for (const index of revealed.split(',').map(Number))
            stops.push(
              onSnapshot(
                collection(
                  roomRef(db, code),
                  'rounds',
                  String(index),
                  'answers',
                ),
                (snap) => {
                  if (alive)
                    setData((d) => ({
                      ...d,
                      answers: {
                        ...d.answers,
                        [index]: snap.docs.map(
                          (a) => ({ ...a.data(), uid: a.id }) as MatchAnswer,
                        ),
                      },
                    }));
                },
                (e) => {
                  if (alive) setData((d) => ({ ...d, error: e.code }));
                },
              ),
            );
        })
        .catch((e) => {
          if (alive) setData((d) => ({ ...d, error: e.code || e.message }));
        });
    return () => {
      alive = false;
      stops.forEach((s) => s());
    };
  }, [code, uid, revealed, revision]);
  useEffect(() => {
    let alive = true;
    let stop: (() => void) | undefined;
    setData((d) => ({ ...d, ownAnswer: null }));
    if (code && uid && data.room && data.room.round >= 0)
      context()
        .then(({ db }) => {
          if (!alive) return;
          stop = onSnapshot(
            doc(
              roomRef(db, code),
              'rounds',
              String(data.room!.round),
              'answers',
              uid,
            ),
            (snap) => {
              if (alive)
                setData((d) => ({
                  ...d,
                  ownAnswer: snap.exists()
                    ? ({ ...snap.data(), uid } as MatchAnswer)
                    : null,
                }));
            },
            (e) => {
              if (alive) setData((d) => ({ ...d, error: e.code }));
            },
          );
        })
        .catch((e) => {
          if (alive) setData((d) => ({ ...d, error: e.code || e.message }));
        });
    return () => {
      alive = false;
      stop?.();
    };
  }, [code, uid, data.room?.round, revision]);
  const roundKey = data.rounds.map((r) => r.index).join(',');
  useEffect(() => {
    let alive = true;
    const stops: (() => void)[] = [];
    if (code && uid && roundKey)
      context()
        .then(({ db }) => {
          if (!alive) return;
          for (const index of roundKey.split(',').map(Number))
            stops.push(
              onSnapshot(
                collection(
                  roomRef(db, code),
                  'rounds',
                  String(index),
                  'points',
                ),
                (snap) => {
                  if (alive)
                    setData((d) => ({
                      ...d,
                      livePoints: {
                        ...d.livePoints,
                        [index]: Object.fromEntries(
                          snap.docs.map((p) => [
                            p.id,
                            p.data().points as number,
                          ]),
                        ),
                      },
                    }));
                },
                (e) => {
                  if (alive) setData((d) => ({ ...d, error: e.code }));
                },
              ),
            );
        })
        .catch((e) => {
          if (alive) setData((d) => ({ ...d, error: e.code || e.message }));
        });
    return () => {
      alive = false;
      stops.forEach((s) => s());
    };
  }, [code, uid, roundKey, revision]);

  return { ...data, retry: () => retry((n) => n + 1) };
}
