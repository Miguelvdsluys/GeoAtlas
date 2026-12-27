// Real Firestore emulator tests. Run with npm run test:rules (Java 21 required).
import { before, after, beforeEach, test } from 'node:test';
import { readFileSync } from 'node:fs';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
let env;
const profile = (name = 'Atlas') => ({
  name,
  active: true,
  updatedAt: serverTimestamp(),
});
const stats = () => ({
  xp: 100,
  week: '2026-11-30',
  weekXp: 50,
  day: '2026-12-02',
  dailyScore: 80,
  answers: 10,
  correct: 8,
  quizzes: 1,
  badges: 0,
  streak: 1,
  lastDay: '2026-12-02',
  updatedAt: serverTimestamp(),
});
const db = (uid) => env.authenticatedContext(uid).firestore();
const request = (from, to, status = 'pending') => ({
  from,
  to,
  status,
  createdAt: serverTimestamp(),
});
async function seed(status = null) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const store = ctx.firestore();
    for (const id of ['alice', 'bob', 'eve']) {
      await setDoc(doc(store, 'socialProfiles', id), profile(id));
      await setDoc(
        doc(store, 'socialProfiles', id, 'stats', 'current'),
        stats(),
      );
      await setDoc(doc(store, 'users', id), {
        progress: '{"xp":100}',
        email: `${id}@example.com`,
      });
    }
    if (status)
      await setDoc(
        doc(store, 'friendships', 'alice~bob'),
        request('alice', 'bob', status),
      );
  });
}
before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-geoatlas',
    firestore: {
      host: '127.0.0.1',
      port: 8185,
      rules: readFileSync('firestore.rules', 'utf8'),
    },
  });
});
after(async () => {
  await env?.cleanup();
});
beforeEach(async () => {
  await env.clearFirestore();
});

test('weekly division is optional, bounded and shared only with accepted friends', async () => {
  await seed('accepted');
  const current = uid => doc(db(uid), 'socialProfiles', 'alice', 'stats', 'current');
  await assertSucceeds(setDoc(current('alice'), { ...stats(), division: 4 }));
  await assertSucceeds(getDoc(current('bob')));
  await assertFails(getDoc(current('eve')));
  for (const division of [-1, 5, 1.5]) {
    await assertFails(setDoc(current('alice'), { ...stats(), division }));
  }
  await assertSucceeds(setDoc(current('alice'), stats()));
});

test('opt-in atomically creates a profile and summary, without exposing extra private fields', async () => {
  const a = db('alice');
  const b = writeBatch(a);
  b.set(doc(a, 'socialProfiles', 'alice'), profile());
  b.set(doc(a, 'socialProfiles', 'alice', 'stats', 'current'), stats());
  await assertSucceeds(b.commit());
  await assertFails(
    updateDoc(doc(a, 'socialProfiles', 'alice'), {
      email: 'private@example.com',
    }),
  );
  await assertFails(
    updateDoc(doc(a, 'socialProfiles', 'alice', 'stats', 'current'), {
      email: 'private@example.com',
    }),
  );
});
test('anonymous access and public user enumeration are denied', async () => {
  await seed();
  await assertFails(
    getDoc(
      doc(env.unauthenticatedContext().firestore(), 'socialProfiles', 'alice'),
    ),
  );
  await assertFails(getDocs(collection(db('bob'), 'socialProfiles')));
  await assertSucceeds(getDoc(doc(db('bob'), 'socialProfiles', 'alice')));
  await assertFails(
    getDoc(doc(db('bob'), 'socialProfiles', 'alice', 'stats', 'current')),
  );
});
test('only the recipient can accept; accepting unlocks summaries in both directions', async () => {
  await seed();
  const a = db('alice'),
    b = db('bob');
  await assertSucceeds(
    setDoc(doc(a, 'friendships', 'alice~bob'), request('alice', 'bob')),
  );
  await assertFails(
    getDoc(doc(b, 'socialProfiles', 'alice', 'stats', 'current')),
  );
  await assertFails(
    updateDoc(doc(a, 'friendships', 'alice~bob'), { status: 'accepted' }),
  );
  await assertFails(
    updateDoc(doc(db('eve'), 'friendships', 'alice~bob'), {
      status: 'accepted',
    }),
  );
  await assertFails(
    updateDoc(doc(b, 'friendships', 'alice~bob'), {
      status: 'accepted',
      from: 'eve',
    }),
  );
  await assertSucceeds(
    updateDoc(doc(b, 'friendships', 'alice~bob'), { status: 'accepted' }),
  );
  await assertSucceeds(
    getDoc(doc(b, 'socialProfiles', 'alice', 'stats', 'current')),
  );
  await assertSucceeds(
    getDoc(doc(a, 'socialProfiles', 'bob', 'stats', 'current')),
  );
  await assertFails(getDoc(doc(b, 'users', 'alice')));
  await assertFails(
    getDoc(doc(db('eve'), 'socialProfiles', 'alice', 'stats', 'current')),
  );
});
test('forged requests, self requests, reverse duplicates and writes to another summary are denied', async () => {
  await seed('pending');
  const a = db('alice'),
    b = db('bob');
  await assertFails(
    setDoc(doc(db('eve'), 'friendships', 'eve~bob'), request('alice', 'bob')),
  );
  await assertFails(
    setDoc(
      doc(a, 'friendships', 'alice~eve'),
      request('alice', 'eve', 'accepted'),
    ),
  );
  await assertFails(
    setDoc(doc(a, 'friendships', 'alice~alice'), request('alice', 'alice')),
  );
  await assertFails(
    setDoc(doc(b, 'friendships', 'bob~alice'), request('bob', 'alice')),
  );
  await assertFails(
    setDoc(doc(b, 'socialProfiles', 'alice', 'stats', 'current'), stats()),
  );
  await assertFails(
    updateDoc(doc(a, 'socialProfiles', 'alice', 'stats', 'current'), {
      correct: 99,
    }),
  );
});
test('friendship queries require the signed-in user as a participant', async () => {
  await seed('pending');
  const a = db('alice');
  await assertSucceeds(
    getDocs(query(collection(a, 'friendships'), where('from', '==', 'alice'))),
  );
  await assertSucceeds(
    getDocs(query(collection(a, 'friendships'), where('to', '==', 'alice'))),
  );
  await assertFails(getDocs(collection(a, 'friendships')));
  await assertFails(
    getDocs(
      query(collection(db('eve'), 'friendships'), where('to', '==', 'bob')),
    ),
  );
});
test('removing a friend immediately revokes both summary reads', async () => {
  await seed('accepted');
  await assertFails(deleteDoc(doc(db('eve'), 'friendships', 'alice~bob')));
  await assertSucceeds(deleteDoc(doc(db('bob'), 'friendships', 'alice~bob')));
  await assertFails(
    getDoc(doc(db('bob'), 'socialProfiles', 'alice', 'stats', 'current')),
  );
  await assertFails(
    getDoc(doc(db('alice'), 'socialProfiles', 'bob', 'stats', 'current')),
  );
});
test('stopping and resuming sharing preserves private progress and controls access', async () => {
  await seed('accepted');
  const a = db('alice'),
    b = db('bob');
  const stop = writeBatch(a);
  stop.update(doc(a, 'socialProfiles', 'alice'), {
    active: false,
    updatedAt: serverTimestamp(),
  });
  stop.delete(doc(a, 'socialProfiles', 'alice', 'stats', 'current'));
  await assertSucceeds(stop.commit());
  await assertFails(
    getDoc(doc(b, 'socialProfiles', 'alice', 'stats', 'current')),
  );
  await assertSucceeds(getDoc(doc(a, 'users', 'alice')));
  const resume = writeBatch(a);
  resume.set(doc(a, 'socialProfiles', 'alice'), profile());
  resume.set(doc(a, 'socialProfiles', 'alice', 'stats', 'current'), stats());
  await assertSucceeds(resume.commit());
  await assertSucceeds(
    getDoc(doc(b, 'socialProfiles', 'alice', 'stats', 'current')),
  );
});
test('private progress remains owner-only with a size bound', async () => {
  const a = db('alice');
  await assertSucceeds(
    setDoc(doc(a, 'users', 'alice'), { progress: '{"xp":1}' }),
  );
  await assertFails(
    setDoc(doc(db('bob'), 'users', 'alice'), { progress: '{}' }),
  );
  await assertFails(
    updateDoc(doc(a, 'users', 'alice'), { progress: 'x'.repeat(900001) }),
  );
});
const detail = () => ({
  knowledge: 42,
  practised: 80,
  mCountries: 30,
  mCapitals: 25,
  mFlags: 40,
  mShapes: 10,
  continents: [50, 40, 30, 20, 10, 5],
  skills: [60, 50, 40, 30, 20, 10, 0, 0],
  days: [0, 10, 20, 0, 0, 30, 0, 0, 50, 0, 0, 0, 10, 20],
  dayEnd: '2026-12-02',
  avgMs: 4200,
  bestStreak: 7,
  perfect: 3,
  dailyCount: 12,
  dailyAvg: 76,
  updatedAt: serverTimestamp(),
});
test('detailed comparison stats: owner writes valid data, only accepted friends read it', async () => {
  await seed('accepted');
  const a = db('alice');
  await assertSucceeds(setDoc(doc(a, 'socialProfiles', 'alice', 'stats', 'detail'), detail()));
  await assertFails(setDoc(doc(a, 'socialProfiles', 'alice', 'stats', 'detail'), { ...detail(), email: 'x@example.com' }));
  await assertFails(setDoc(doc(a, 'socialProfiles', 'alice', 'stats', 'detail'), { ...detail(), knowledge: 140 }));
  await assertFails(setDoc(doc(a, 'socialProfiles', 'alice', 'stats', 'other'), detail()));
  await assertFails(setDoc(doc(db('eve'), 'socialProfiles', 'alice', 'stats', 'detail'), detail()));
  await assertSucceeds(getDoc(doc(db('bob'), 'socialProfiles', 'alice', 'stats', 'detail')));
  await assertFails(getDoc(doc(db('eve'), 'socialProfiles', 'alice', 'stats', 'detail')));
});
test('account deletion: a user can remove all of their own data, and nobody else can', async () => {
  await seed('accepted');
  const b = db('bob'), e = db('eve');
  await assertFails(deleteDoc(doc(e, 'users', 'bob')));
  await assertFails(deleteDoc(doc(e, 'socialProfiles', 'bob')));
  await assertFails(deleteDoc(doc(e, 'socialProfiles', 'bob', 'stats', 'current')));
  // Same steps as deleteSocialData() + deleting the progress document.
  const [sent, received] = await Promise.all([
    getDocs(query(collection(b, 'friendships'), where('from', '==', 'bob'))),
    getDocs(query(collection(b, 'friendships'), where('to', '==', 'bob'))),
  ]);
  await assertSucceeds(Promise.all([...sent.docs, ...received.docs].map((d) => deleteDoc(d.ref))));
  await assertSucceeds(deleteDoc(doc(b, 'socialProfiles', 'bob', 'stats', 'current')));
  await assertSucceeds(deleteDoc(doc(b, 'socialProfiles', 'bob', 'stats', 'detail')));
  await assertSucceeds(deleteDoc(doc(b, 'socialProfiles', 'bob')));
  await assertSucceeds(deleteDoc(doc(b, 'users', 'bob')));
  await env.withSecurityRulesDisabled(async (ctx) => {
    const s = ctx.firestore();
    for (const p of [['friendships', 'alice~bob'], ['socialProfiles', 'bob'], ['users', 'bob']]) {
      if ((await getDoc(doc(s, ...p))).exists()) throw new Error(`${p.join('/')} still exists`);
    }
  });
});
test('level scores: owner writes a small map, only accepted friends read it', async () => {
  await seed('accepted');
  const a = db('alice'), b = db('bob'), e = db('eve');
  const levels = (n = 3) => ({ levels: Object.fromEntries(Array.from({ length: n }, (_, i) => [`flags:${i + 1}`, 80])), updatedAt: serverTimestamp() });
  await assertSucceeds(setDoc(doc(a, 'socialProfiles', 'alice', 'stats', 'levels'), levels()));
  await assertFails(setDoc(doc(a, 'socialProfiles', 'alice', 'stats', 'levels'), levels(300)));
  await assertFails(setDoc(doc(a, 'socialProfiles', 'alice', 'stats', 'levels'), { ...levels(), email: 'x' }));
  await assertSucceeds(setDoc(doc(a, 'socialProfiles', 'alice', 'stats', 'levels'), { ...levels(), times: { 'flags:1': 42300 } }));
  await assertFails(setDoc(doc(a, 'socialProfiles', 'alice', 'stats', 'levels'), { ...levels(), times: 'fast' }));
  await assertFails(setDoc(doc(e, 'socialProfiles', 'alice', 'stats', 'levels'), levels()));
  await assertSucceeds(getDoc(doc(b, 'socialProfiles', 'alice', 'stats', 'levels')));
  await assertFails(getDoc(doc(e, 'socialProfiles', 'alice', 'stats', 'levels')));
  await assertSucceeds(deleteDoc(doc(a, 'socialProfiles', 'alice', 'stats', 'levels')));
});
test('daily history: owner writes a map of recent days, only accepted friends read it', async () => {
  await seed('accepted');
  const a = db('alice'), b = db('bob'), e = db('eve');
  const daily = (n = 3) => ({ days: Object.fromEntries(Array.from({ length: n }, (_, i) => [`2026-01-${String(i + 1).padStart(2, '0')}`, 70])), updatedAt: serverTimestamp() });
  await assertSucceeds(setDoc(doc(a, 'socialProfiles', 'alice', 'stats', 'daily'), daily()));
  await assertFails(setDoc(doc(a, 'socialProfiles', 'alice', 'stats', 'daily'), { days: Object.fromEntries(Array.from({ length: 121 }, (_, i) => [`d${i}`, 1])), updatedAt: serverTimestamp() }));
  await assertFails(setDoc(doc(a, 'socialProfiles', 'alice', 'stats', 'daily'), { ...daily(), email: 'x' }));
  await assertSucceeds(setDoc(doc(a, 'socialProfiles', 'alice', 'stats', 'daily'), { ...daily(), times: { '2026-01-01': 61000 } }));
  await assertFails(setDoc(doc(a, 'socialProfiles', 'alice', 'stats', 'daily'), { ...daily(), times: Object.fromEntries(Array.from({ length: 121 }, (_, i) => [`d${i}`, 1])) }));
  await assertFails(setDoc(doc(e, 'socialProfiles', 'alice', 'stats', 'daily'), daily()));
  await assertSucceeds(getDoc(doc(b, 'socialProfiles', 'alice', 'stats', 'daily')));
  await assertFails(getDoc(doc(e, 'socialProfiles', 'alice', 'stats', 'daily')));
  await assertSucceeds(deleteDoc(doc(a, 'socialProfiles', 'alice', 'stats', 'daily')));
});
test('profile look: owner writes short ids, only accepted friends read it', async () => {
  await seed('accepted');
  const a = db('alice'), b = db('bob'), e = db('eve');
  const look = { avatar: 'globe', frame: 'gold', banner: 'night', title: 'night-owl', badges: ['first-quiz'], updatedAt: serverTimestamp() };
  await assertSucceeds(setDoc(doc(a, 'socialProfiles', 'alice', 'stats', 'look'), look));
  await assertFails(setDoc(doc(a, 'socialProfiles', 'alice', 'stats', 'look'), { ...look, badges: ['a', 'b', 'c', 'd'] }));
  await assertFails(setDoc(doc(a, 'socialProfiles', 'alice', 'stats', 'look'), { ...look, title: 'x'.repeat(41) }));
  await assertFails(setDoc(doc(a, 'socialProfiles', 'alice', 'stats', 'look'), { ...look, bio: 'hi' }));
  await assertFails(setDoc(doc(e, 'socialProfiles', 'alice', 'stats', 'look'), look));
  await assertSucceeds(getDoc(doc(b, 'socialProfiles', 'alice', 'stats', 'look')));
  await assertFails(getDoc(doc(e, 'socialProfiles', 'alice', 'stats', 'look')));
  await assertSucceeds(deleteDoc(doc(a, 'socialProfiles', 'alice', 'stats', 'look')));
});
test('travel map: owner writes two lists of country ids, only accepted friends read it', async () => {
  await seed('accepted');
  const a = db('alice'), b = db('bob'), e = db('eve');
  const travel = { been: ['NLD', 'FRA'], wish: ['JPN'], updatedAt: serverTimestamp() };
  await assertSucceeds(setDoc(doc(a, 'socialProfiles', 'alice', 'stats', 'travel'), travel));
  await assertFails(setDoc(doc(a, 'socialProfiles', 'alice', 'stats', 'travel'), { ...travel, been: Array.from({ length: 251 }, (_, i) => `C${i}`) }));
  await assertFails(setDoc(doc(a, 'socialProfiles', 'alice', 'stats', 'travel'), { ...travel, home: 'Utrecht' }));
  await assertFails(setDoc(doc(a, 'socialProfiles', 'alice', 'stats', 'travel'), { been: ['NLD'], updatedAt: serverTimestamp() }));
  await assertFails(setDoc(doc(e, 'socialProfiles', 'alice', 'stats', 'travel'), travel));
  await assertSucceeds(getDoc(doc(b, 'socialProfiles', 'alice', 'stats', 'travel')));
  await assertFails(getDoc(doc(e, 'socialProfiles', 'alice', 'stats', 'travel')));
  await assertSucceeds(deleteDoc(doc(a, 'socialProfiles', 'alice', 'stats', 'travel')));
});
test('match invites: only to accepted friends, from a lobby you are in; readable and removable by both', async () => {
  await seed('accepted');
  await env.withSecurityRulesDisabled(async (ctx) => {
    const s = ctx.firestore();
    await setDoc(doc(s, 'multiplayer', 'ABC234'), { host: 'alice', status: 'lobby' });
    await setDoc(doc(s, 'multiplayer', 'ABC234', 'players', 'alice'), { name: 'Alice' });
    await setDoc(doc(s, 'multiplayer', 'ABC234', 'players', 'eve'), { name: 'Eve' });
  });
  const a = db('alice'), b = db('bob'), e = db('eve');
  const invite = (from, to, extra = {}) => ({ from, to, fromName: 'Alice', code: 'ABC234', mode: 'flags', createdAt: serverTimestamp(), ...extra });
  await assertSucceeds(setDoc(doc(a, 'invites', 'ABC234~bob'), invite('alice', 'bob')));
  await assertFails(setDoc(doc(a, 'invites', 'ABC234~eve'), invite('alice', 'eve'))); // not friends
  await assertFails(setDoc(doc(e, 'invites', 'ABC234~bob'), invite('eve', 'bob'))); // eve is not bob's friend
  await assertFails(setDoc(doc(a, 'invites', 'XYZ234~bob'), invite('alice', 'bob', { code: 'XYZ234' }))); // no such room
  await assertFails(setDoc(doc(a, 'invites', 'other'), invite('alice', 'bob'))); // wrong id
  await assertFails(setDoc(doc(a, 'invites', 'ABC234~bob'), invite('alice', 'bob', { note: 'hi' })));
  await assertSucceeds(getDocs(query(collection(b, 'invites'), where('to', '==', 'bob'))));
  await assertFails(getDocs(query(collection(e, 'invites'), where('to', '==', 'bob'))));
  await assertFails(deleteDoc(doc(e, 'invites', 'ABC234~bob')));
  await assertSucceeds(deleteDoc(doc(b, 'invites', 'ABC234~bob')));
});
test('friend challenges: only to accepted friends; only the receiver adds a score, once', async () => {
  await seed('accepted');
  const a = db('alice'), b = db('bob'), e = db('eve');
  const challenge = (from, to, extra = {}) => ({ from, to, fromName: 'Alice', toName: 'Bob', quiz: 'mode=flags&count=10&seed=c:abc', fromCorrect: 8, fromTotal: 10, fromScore: 80, fromMs: 42000, createdAt: serverTimestamp(), ...extra });
  await assertSucceeds(setDoc(doc(a, 'challenges', 'c1'), challenge('alice', 'bob')));
  await assertFails(setDoc(doc(a, 'challenges', 'c2'), challenge('alice', 'eve'))); // not friends
  await assertFails(setDoc(doc(e, 'challenges', 'c3'), challenge('eve', 'bob')));
  await assertFails(setDoc(doc(a, 'challenges', 'c4'), challenge('alice', 'bob', { fromCorrect: 11 })));
  await assertFails(setDoc(doc(a, 'challenges', 'c5'), challenge('alice', 'bob', { toScore: 10 })));
  await assertSucceeds(getDocs(query(collection(b, 'challenges'), where('to', '==', 'bob'))));
  await assertFails(getDocs(query(collection(e, 'challenges'), where('to', '==', 'bob'))));
  const answer = { toCorrect: 9, toTotal: 10, toScore: 90, toMs: 50000, playedAt: serverTimestamp() };
  await assertFails(updateDoc(doc(a, 'challenges', 'c1'), answer)); // the sender cannot answer
  await assertFails(updateDoc(doc(b, 'challenges', 'c1'), { ...answer, toTotal: 5 }));
  await assertFails(updateDoc(doc(b, 'challenges', 'c1'), { ...answer, fromScore: 0 }));
  await assertSucceeds(updateDoc(doc(b, 'challenges', 'c1'), answer));
  await assertFails(updateDoc(doc(b, 'challenges', 'c1'), { ...answer, toScore: 100 })); // only once
  await assertFails(deleteDoc(doc(e, 'challenges', 'c1')));
  await assertSucceeds(deleteDoc(doc(a, 'challenges', 'c1')));
});

test('player names: owner lists the profile name or hides; only participants search, a few at a time', async () => {
  await seed();
  const entry = (uid, as = uid) => doc(db(as), 'playerNames', uid);
  const listed = (name) => ({ name, key: name.toLowerCase(), updatedAt: serverTimestamp() });
  const search = (uid, max = 20) => getDocs(query(collection(db(uid), 'playerNames'), where('key', '>=', 'al'), where('key', '<=', 'al\uf8ff'), limit(max)));
  await assertSucceeds(setDoc(entry('alice'), listed('alice')));
  await assertFails(setDoc(entry('alice'), listed('Someone else')));
  await assertFails(setDoc(entry('alice'), { ...listed('alice'), email: 'private@example.com' }));
  await assertFails(setDoc(entry('alice', 'eve'), listed('alice')));
  await assertFails(deleteDoc(entry('alice', 'eve')));
  if ((await assertSucceeds(search('bob'))).size !== 1) throw new Error('alice should be found');
  await assertFails(search('bob', 21));
  await assertFails(getDocs(collection(db('bob'), 'playerNames')));
  await assertFails(search('stranger'));
  await assertFails(getDocs(query(collection(env.unauthenticatedContext().firestore(), 'playerNames'), limit(5))));
  // hiding removes the entry, so that no query at all can return this player
  const hidden = (as) => doc(db(as), 'playerNames', 'alice', 'private', 'hidden');
  await assertFails(setDoc(hidden('eve'), { updatedAt: serverTimestamp() }));
  await assertFails(setDoc(hidden('alice'), { name: 'alice', updatedAt: serverTimestamp() }));
  await assertSucceeds(setDoc(hidden('alice'), { updatedAt: serverTimestamp() }));
  await assertFails(setDoc(entry('alice'), listed('alice')));
  await assertSucceeds(deleteDoc(entry('alice')));
  await assertFails(getDoc(hidden('bob')));
  await assertFails(getDocs(query(collection(db('bob'), 'playerNames', 'alice', 'private'), limit(5))));
  if ((await getDocs(query(collection(db('bob'), 'playerNames'), limit(20)))).size) throw new Error('hidden players must not be found');
  await assertSucceeds(deleteDoc(hidden('alice')));
  await assertSucceeds(setDoc(entry('alice'), listed('alice')));
  await assertSucceeds(updateDoc(doc(db('alice'), 'socialProfiles', 'alice'), { active: false, updatedAt: serverTimestamp() }));
  await assertFails(setDoc(entry('alice'), listed('alice')));
  await assertSucceeds(deleteDoc(entry('alice')));
});
