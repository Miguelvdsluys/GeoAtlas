// Real API integration tests; executed ONLY inside the Firestore emulator.
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { readFileSync } from 'node:fs';
import {
  initializeTestEnvironment,
  assertFails,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  doc,
  getDoc,
  getDocs,
  collection,
  onSnapshot,
  Timestamp,
  updateDoc,
  setDoc,
} from 'firebase/firestore';
import {
  createMatch,
  joinMatch,
  leaveMatch,
  setMatchReady,
  advanceMatch,
  submitMatchAnswer,
  publishMatchPoints,
  submitDuelGuess, publishDuelClues,
} from '@/state/multiplayer';
import { loadTestAtlas } from './fixtures';
import {
  matchScoreboard,
  type MatchRoom,
  type MatchPlayer,
  type MatchRound,
  type MatchAnswer,
  MATCH_MODES,
  countryId, solvedAttempts,
  mapDistance,
  mapPoints,
} from '@/lib/multiplayer';
const current = vi.hoisted(() => ({ uid: 'alice', db: null as unknown }));
vi.mock('@/state/auth', () => ({
  firebaseServices: async () => ({
    app: {},
    auth: { currentUser: { uid: current.uid } },
  }),
  useAuth: { getState: () => ({ user: { uid: current.uid } }) },
}));
vi.mock('@/state/socialFirebase', () => ({ socialDatabase: () => current.db }));
vi.mock('@/lib/native', () => ({ isNative: false }));
let env: RulesTestEnvironment;
const atlas = loadTestAtlas();
function as(uid: string) {
  current.uid = uid;
  current.db = env.authenticatedContext(uid).firestore();
  return current.db as ReturnType<
    RulesTestEnvironment['authenticatedContext']
  > extends { firestore: () => infer T }
    ? T
    : never;
}
beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-geoatlas',
    firestore: {
      host: '127.0.0.1',
      port: 8185,
      rules: readFileSync('firestore.rules', 'utf8'),
    },
  });
});
afterAll(async () => env?.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  as('alice');
});
async function lobby() {
  as('alice');
  const code = await createMatch('Alice', 'mixed', 5, atlas.playable);
  as('bob');
  await joinMatch(code, 'Bob');
  await setMatchReady(code, true);
  as('alice');
  return code;
}
describe('live multiplayer API and server rules', () => {
  it('keeps guesses private, preserves attempts and ranks a slower one-guess solve first', async () => {
    const a = as('alice');
    const code = await createMatch('Alice', 'hot-cold', 1, atlas.playable);
    const b = as('bob');
    await joinMatch(code, 'Bob');
    await setMatchReady(code, true);
    as('alice');
    await advanceMatch(code, -1, 'lobby');
    const path = `multiplayer/${code}/rounds/0`;
    const secret = (await getDoc(doc(a, 'multiplayer', code, 'questions', '0'))).data()!;
    const id = countryId(secret.correct);
    const miss = id === 'NLD' ? 'BEL' : 'NLD';
    const bob = doc(b, path, 'answers', 'bob');
    expect((await getDoc(doc(b, path))).data()).toMatchObject({ correct: null, country: '', options: [] });
    as('bob');
    await submitDuelGuess(code, 0, miss);
    await assertFails(updateDoc(bob, { clues: [{ hit: true }] }));
    await assertFails(submitDuelGuess(code, 0, id));
    as('alice');
    await publishDuelClues(code, 0, [{ uid: 'bob', submittedAt: null }], atlas.byId);
    expect((await getDoc(bob)).data()!.clues[0].hit).toBe(false);
    as('bob');
    await submitDuelGuess(code, 0, id);
    await assertFails(updateDoc(bob, { guesses: [secret.correct] }));
    as('alice');
    await submitDuelGuess(code, 0, id);
    await assertFails(getDoc(doc(b, path, 'answers', 'alice')));
    await publishDuelClues(code, 0, [{ uid: 'bob', submittedAt: null }], atlas.byId);
    as('bob');
    await assertFails(submitDuelGuess(code, 0, 'BRA' === id ? 'DEU' : 'BRA'));
    as('alice');
    await advanceMatch(code, 0, 'question');
    const answers = (await getDocs(collection(b, path, 'answers'))).docs.map(d => ({ ...d.data(), uid: d.id }) as MatchAnswer);
    const players = (await getDocs(collection(b, 'multiplayer', code, 'players'))).docs.map(d => ({ ...d.data(), uid: d.id }) as MatchPlayer);
    const rows = matchScoreboard(players, [(await getDoc(doc(b, path))).data() as MatchRound], { 0: answers }, 90);
    expect(rows.map(s => [s.uid, s.rank, solvedAttempts(s)])).toEqual([['alice', 1, 1], ['bob', 2, 2]]);
  });
  it('plays a full five-round match with two real clients, live points and a final scoreboard', async () => {
    const code = await lobby();
    let a = as('alice');
    await advanceMatch(code, -1, 'lobby');
    const pointsObserved: number[] = [];
    as('bob');
    const b = as('bob');
    const stop = onSnapshot(
      collection(b, 'multiplayer', code, 'rounds', '0', 'points'),
      (s) => pointsObserved.push(s.size),
    );
    try {
      for (let index = 0; index < 5; index++) {
        a = as('alice');
        const q = (
          await getDoc(doc(a, 'multiplayer', code, 'questions', String(index)))
        ).data()!;
        await submitMatchAnswer(code, index, q.correct);
        as('bob');
        await submitMatchAnswer(code, index, q.correct);
        await assertFails(
          getDoc(doc(b, 'multiplayer', code, 'questions', String(index))),
        );
        await assertFails(
          getDoc(
            doc(
              b,
              'multiplayer',
              code,
              'rounds',
              String(index),
              'answers',
              'alice',
            ),
          ),
        );
        await assertFails(
          updateDoc(
            doc(
              b,
              'multiplayer',
              code,
              'rounds',
              String(index),
              'answers',
              'bob',
            ),
            { choice: (q.correct + 1) % 4 },
          ),
        );
        as('alice');
        await publishMatchPoints(code, index);
        const points = await getDocs(
          collection(b, 'multiplayer', code, 'rounds', String(index), 'points'),
        );
        expect(points.size).toBe(2);
        expect(
          points.docs.every(
            (p) => p.data().points >= 1000 && p.data().points <= 1500,
          ),
        ).toBe(true);
        await assertFails(
          setDoc(
            doc(
              b,
              'multiplayer',
              code,
              'rounds',
              String(index),
              'points',
              'bob',
            ),
            { points: 999999, createdAt: Timestamp.now() },
          ),
        );
        await advanceMatch(code, index, 'question');
        expect(
          (
            await getDocs(
              collection(
                b,
                'multiplayer',
                code,
                'rounds',
                String(index),
                'answers',
              ),
            )
          ).size,
        ).toBe(2);
        await advanceMatch(code, index, 'review');
      }
      a = as('alice');
      expect((await getDoc(doc(a, 'multiplayer', code))).data()?.status).toBe(
        'finished',
      );
      const players = (
        await getDocs(collection(a, 'multiplayer', code, 'players'))
      ).docs.map((d) => ({ ...d.data(), uid: d.id }) as MatchPlayer);
      const rounds = (
        await getDocs(collection(a, 'multiplayer', code, 'rounds'))
      ).docs.map((d) => d.data() as MatchRound);
      const answers: Record<number, MatchAnswer[]> = {};
      for (const r of rounds)
        answers[r.index] = (
          await getDocs(
            collection(
              a,
              'multiplayer',
              code,
              'rounds',
              String(r.index),
              'answers',
            ),
          )
        ).docs.map((d) => ({ ...d.data(), uid: d.id }) as MatchAnswer);
      const scores = matchScoreboard(players, rounds, answers, 20);
      expect(scores.every((p) => p.correct === 5 && p.score >= 5000)).toBe(
        true,
      );
      await vi.waitFor(() => expect(pointsObserved).toContain(2));
    } finally {
      stop();
    }
  });
  it('plays a map duel: pins are scored by distance and the target stays secret until the reveal', async () => {
    as('alice');
    const code = await createMatch('Alice', 'map', 5, atlas.playable);
    as('bob');
    await joinMatch(code, 'Bob');
    await setMatchReady(code, true);
    let a = as('alice');
    await advanceMatch(code, -1, 'lobby');
    const q = (await getDoc(doc(a, 'multiplayer', code, 'questions', '0'))).data()!;
    expect(q.kind).toBe('map');
    const b = as('bob');
    const open = (await getDoc(doc(b, 'multiplayer', code, 'rounds', '0'))).data()!;
    expect(open.target).toBeUndefined();
    expect(open.options).toEqual([]);
    // a multiple-choice answer does not fit a map question
    await expect(submitMatchAnswer(code, 0, 0)).rejects.toMatchObject({ code: 'permission-denied' });
    const far = { lat: q.target.lat > 0 ? q.target.lat - 9 : q.target.lat + 9, lng: q.target.lng };
    await submitMatchAnswer(code, 0, far);
    a = as('alice');
    await submitMatchAnswer(code, 0, { lat: q.target.lat, lng: q.target.lng });
    await publishMatchPoints(code, 0);
    const points = Object.fromEntries(
      (await getDocs(collection(a, 'multiplayer', code, 'rounds', '0', 'points'))).docs.map((d) => [d.id, d.data().points]),
    );
    expect(points.alice).toBe(1500);
    expect(points.bob).toBe(mapPoints(mapDistance(q.target, far.lat, far.lng)));
    expect(points.bob).toBeLessThan(1500);
    expect(points.bob).toBeGreaterThan(900);
    await advanceMatch(code, 0, 'question');
    const revealed = (await getDoc(doc(as('bob'), 'multiplayer', code, 'rounds', '0'))).data()!;
    expect(revealed.target).toEqual(q.target);
    // the host cannot publish a false target either
    as('alice');
    await advanceMatch(code, 0, 'review');
    await assertFails(
      updateDoc(doc(as('alice'), 'multiplayer', code, 'rounds', '1'), { correct: 0, target: { ...q.target, lat: 0 }, revealedAt: Timestamp.now() }),
    );
  });
  it('accepts every game mode, 15 rounds and 10/30 second questions, but no other speeds', async () => {
    as('alice');
    for (const mode of MATCH_MODES) await expect(createMatch('Alice', mode, 15, atlas.playable, undefined, 10)).resolves.toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    await expect(createMatch('Alice', 'flags', 5, atlas.playable, undefined, 30)).resolves.toBeTruthy();
    await expect(createMatch('Alice', 'flags', 5, atlas.playable, undefined, 15)).rejects.toMatchObject({ code: 'permission-denied' });
  });
  it('plays a co-op match: tips are the three wrong options, only in co-op rooms, and reach every player', async () => {
    as('alice');
    const code = await createMatch('Alice', 'capitals', 5, atlas.playable, undefined, 20, true);
    let a = as('alice');
    expect((await getDoc(doc(a, 'multiplayer', code))).data()!.coop).toBe(true);
    const q0 = (await getDoc(doc(a, 'multiplayer', code, 'questions', '0'))).data()!;
    expect(q0.eliminate).toHaveLength(3);
    expect(q0.eliminate).not.toContain(q0.correct);
    as('bob');
    await joinMatch(code, 'Bob');
    await setMatchReady(code, true);
    a = as('alice');
    await advanceMatch(code, -1, 'lobby');
    const b = as('bob');
    const round = (await getDoc(doc(b, 'multiplayer', code, 'rounds', '0'))).data()!;
    expect(round.eliminate).toEqual(q0.eliminate);
    expect(round.correct).toBeNull();
    // a tip that points at the right answer, or tips in a normal room, are refused
    a = as('alice');
    await assertFails(setDoc(doc(a, 'multiplayer', 'QQQQQQ'), {
      host: 'alice', mode: 'flags', totalRounds: 5, seconds: 20, playerCount: 1, status: 'lobby', phase: 'lobby', round: -1, coop: 'yes',
      createdAt: Timestamp.now(), updatedAt: Timestamp.now(),
    }));
    const plain = await createMatch('Alice', 'flags', 5, atlas.playable);
    const pq = (await getDoc(doc(a, 'multiplayer', plain, 'questions', '0'))).data()!;
    expect(pq.eliminate).toBeUndefined();
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'multiplayer', 'COOP22'), { host: 'alice', mode: 'flags', totalRounds: 5, seconds: 20, playerCount: 1, status: 'lobby', phase: 'lobby', round: -1, coop: true });
    });
    const wrong = [0, 1, 2, 3].filter((o) => o !== pq.correct);
    const base = { kind: pq.kind, country: pq.country, flag: pq.flag, prompt: pq.prompt, options: pq.options, correct: pq.correct };
    await assertFails(setDoc(doc(a, 'multiplayer', plain, 'questions', '9'), { ...base, eliminate: wrong }));
    await assertFails(setDoc(doc(a, 'multiplayer', 'COOP22', 'questions', '9'), { ...base, eliminate: [pq.correct, ...wrong.slice(0, 2)] }));
    await assertFails(setDoc(doc(a, 'multiplayer', 'COOP22', 'questions', '9'), { ...base, eliminate: [wrong[0], wrong[0], wrong[1]] }));
    await setDoc(doc(a, 'multiplayer', 'COOP22', 'questions', '9'), { ...base, eliminate: wrong });
  });
  it('restricts host controls and hides questions, answers and private progress from outsiders', async () => {
    const code = await lobby();
    as('alice');
    await advanceMatch(code, -1, 'lobby');
    const b = as('bob');
    await expect(advanceMatch(code, 0, 'question')).rejects.toThrow('not-host');
    await assertFails(
      updateDoc(doc(b, 'multiplayer', code), { phase: 'review' }),
    );
    await assertFails(getDoc(doc(b, 'multiplayer', code, 'questions', '1')));
    const eve = as('eve');
    await assertFails(getDocs(collection(eve, 'multiplayer', code, 'players')));
    await assertFails(getDocs(collection(eve, 'multiplayer')));
    await assertFails(getDoc(doc(eve, 'users', 'alice')));
    await expect(joinMatch(code, 'Eve')).rejects.toThrow('already-started');
  });
  it('enforces eight seats, frees lobby seats and lets existing players reconnect', async () => {
    as('alice');
    const code = await createMatch('Alice', 'flags', 5, atlas.playable);
    for (let i = 0; i < 7; i++) {
      as(`p${i}`);
      await joinMatch(code, `Player ${i}`);
    }
    as('ninth');
    await expect(joinMatch(code, 'Ninth')).rejects.toThrow('room-full');
    as('p0');
    await leaveMatch(code);
    as('ninth');
    await joinMatch(code, 'Ninth');
    as('alice');
    expect(
      (await getDoc(doc(as('alice'), 'multiplayer', code))).data()?.playerCount,
    ).toBe(8);
    as('p1');
    await joinMatch(code, 'Player 1');
    expect(
      (await getDoc(doc(as('alice'), 'multiplayer', code))).data()?.playerCount,
    ).toBe(8);
  });
  it('rejects late answers using server time and keeps submitted answers immutable', async () => {
    const code = await lobby();
    as('alice');
    await advanceMatch(code, -1, 'lobby');
    await env.withSecurityRulesDisabled(async (c) =>
      updateDoc(doc(c.firestore(), 'multiplayer', code, 'rounds', '0'), {
        startedAt: Timestamp.fromMillis(Date.now() - 25000),
      }),
    );
    as('bob');
    await expect(submitMatchAnswer(code, 0, 0)).rejects.toMatchObject({
      code: 'permission-denied',
    });
  });
  it('reconnects mid-match, blocks scoring forgery and closes the room when the host leaves', async () => {
    const code = await lobby();
    as('alice');
    await advanceMatch(code, -1, 'lobby');
    as('bob');
    await leaveMatch(code);
    await joinMatch(code, 'Bob');
    const b = as('bob');
    expect(
      (await getDoc(doc(b, 'multiplayer', code, 'players', 'bob'))).data()
        ?.active,
    ).toBe(true);
    as('alice');
    await submitMatchAnswer(code, 0, 0);
    await publishMatchPoints(code, 0);
    const a = as('alice');
    await assertFails(
      updateDoc(doc(a, 'multiplayer', code, 'rounds', '0', 'points', 'alice'), {
        points: 99999,
      }),
    );
    await leaveMatch(code);
    expect(
      ((await getDoc(doc(a, 'multiplayer', code))).data() as MatchRoom).status,
    ).toBe('closed');
    as('bob');
    await expect(joinMatch(code, 'Bob')).rejects.toThrow('room-closed');
  });
});
