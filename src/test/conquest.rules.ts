// "Verover de wereld" end to end with real clients; executed ONLY inside the Firestore emulator (npm run test:rules).
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { Timestamp, arrayUnion, collection, deleteDoc, deleteField, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { deleteSocialData } from '@/state/social';
import { finishAttack, inviteToConquest, joinConquest, leaveConquest, startAttack, startConquest, watchConquests } from '@/state/conquest';
import { useConquestList } from '@/state/conquestList';
import { CONQUEST_ATTACKS, type ConquestGame } from '@/lib/conquest';

const current = vi.hoisted(() => ({ uid: 'alice', db: null as unknown }));
vi.mock('@/state/auth', () => ({
  firebaseServices: async () => ({ app: {}, auth: { currentUser: { uid: current.uid } } }),
  useAuth: { getState: () => ({ user: { uid: current.uid } }) },
}));
vi.mock('@/state/socialFirebase', () => ({ socialDatabase: () => current.db }));
vi.mock('@/lib/native', () => ({ isNative: false }));

const DAY = 86_400_000;
let env: RulesTestEnvironment;
const db = (uid: string) => env.authenticatedContext(uid).firestore();
const as = (uid: string) => { current.uid = uid; current.db = db(uid); };
const admin = async <T,>(fn: (s: ReturnType<typeof db>) => Promise<T>) => { let r!: T; await env.withSecurityRulesDisabled(async (c) => { r = await fn(c.firestore() as never); }); return r; };
const read = (...path: [string, ...string[]]) => admin(async (s) => (await getDoc(doc(s, ...path))).data());
const game = async (id: string): Promise<ConquestGame> => { const v = (await read('conquests', id))!; return { id, host: v.host, hostName: v.hostName, members: v.members, joined: v.joined, startedAt: v.startedAt.toMillis(), questions: v.questions ?? 5 }; };
/** Moves the start of the game back, as if `ms` went by. */
const age = (id: string, ms: number) => admin((s) => updateDoc(doc(s, 'conquests', id), { startedAt: Timestamp.fromMillis(Date.now() - ms) }));
/** The attack started a minute ago, so an answering time below that is believable. */
const wait = (id: string, uid: string) => admin((s) => updateDoc(doc(s, 'conquests', id, 'players', uid), { landAt: Timestamp.fromMillis(Date.now() - 60_000) }));
async function play(id: string, uid: string, land: string, correct: number, ms: number) {
  as(uid);
  const g = await game(id);
  expect(await startAttack(g, land)).toMatchObject({ land });
  await wait(id, uid);
  return finishAttack(g, land, { correct, ms });
}
async function newGame() {
  as('alice');
  const { id, failed } = await startConquest('alice', ['bob', 'carol']);
  expect(failed).toEqual([]);
  as('bob');
  await joinConquest(id, 'bob');
  return id;
}

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-geoatlas', firestore: { host: '127.0.0.1', port: 8185, rules: readFileSync('firestore.rules', 'utf8') } });
});
afterAll(async () => env?.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await admin(async (s) => {
    for (const id of ['alice', 'bob', 'carol', 'eve']) await setDoc(doc(s, 'socialProfiles', id), { name: id, active: true, updatedAt: serverTimestamp() });
    await setDoc(doc(s, 'friendships', 'alice~bob'), { from: 'alice', to: 'bob', status: 'accepted', createdAt: serverTimestamp() });
    await setDoc(doc(s, 'friendships', 'carol~alice'), { from: 'carol', to: 'alice', status: 'accepted', createdAt: serverTimestamp() });
    await setDoc(doc(s, 'friendships', 'alice~eve'), { from: 'alice', to: 'eve', status: 'pending', createdAt: serverTimestamp() });
  });
});

describe('conquer the world', () => {
  it('only a better result takes a country over', async () => {
    const id = await newGame();
    expect(await play(id, 'alice', 'FRA', 6, 9000)).toBe('missed');
    expect(await play(id, 'alice', 'FRA', 8, 20000)).toBe('taken');
    expect(await play(id, 'bob', 'FRA', 8, 25000)).toBe('held');
    expect(await play(id, 'bob', 'FRA', 8, 15000)).toBe('taken');
    expect(await read('conquests', id, 'lands', 'FRA')).toMatchObject({ owner: 'bob', from: 'alice', correct: 8, ms: 15000, takes: 2 });
    expect(await play(id, 'alice', 'FRA', 10, 50000)).toBe('taken');
    expect(await play(id, 'alice', 'FRA', 10, 30000)).toBe('taken'); // strengthening your own country
    expect(await read('conquests', id, 'players', 'alice')).toMatchObject({ day: 0, used: 4, land: '' });
  });
  it('a result that was already stored is reported as such when it is sent again', async () => {
    const id = await newGame();
    expect(await play(id, 'alice', 'ITA', 8, 20000)).toBe('taken');
    expect(await finishAttack(await game(id), 'ITA', { correct: 8, ms: 20000 })).toBe('taken');
    expect(await read('conquests', id, 'lands', 'ITA')).toMatchObject({ takes: 1 });
  });
  it('a week that started with five questions goes on with five', async () => {
    const id = await newGame();
    await admin((s) => updateDoc(doc(s, 'conquests', id), { questions: deleteField() }));
    expect(await play(id, 'alice', 'FRA', 2, 9000)).toBe('missed');
    expect(await play(id, 'alice', 'FRA', 3, 9000)).toBe('taken');
    as('bob');
    await startAttack(await game(id), 'FRA');
    await wait(id, 'bob');
    const b = db('bob');
    const batch = writeBatch(b);
    batch.set(doc(b, 'conquests', id, 'lands', 'FRA'), { owner: 'bob', from: 'alice', correct: 6, ms: 20000, takes: 2, at: serverTimestamp() });
    batch.update(doc(b, 'conquests', id, 'players', 'bob'), { land: '' });
    await assertFails(batch.commit());
  });
  it('the number of questions is five or ten and never changes', async () => {
    const id = await newGame();
    await assertFails(updateDoc(doc(db('alice'), 'conquests', id), { questions: 5 }));
    const make = (extra: object) => {
      const s = db('alice'), ref = doc(collection(s, 'conquests')), batch = writeBatch(s);
      batch.set(ref, { host: 'alice', hostName: 'alice', members: ['alice'], joined: ['alice'], startedAt: serverTimestamp(), ...extra });
      batch.set(doc(s, 'conquests', ref.id, 'players', 'alice'), { name: 'alice', day: 0, used: 0, land: '', landAt: serverTimestamp() });
      return batch.commit();
    };
    await assertFails(make({ questions: 1 }));
    await assertSucceeds(make({ questions: 10 }));
    await assertSucceeds(make({})); // an app that is not updated yet
  });
  it('ten attacks per game day, and new ones the next day', async () => {
    const id = await newGame();
    as('bob');
    for (let i = 0; i < CONQUEST_ATTACKS; i++) expect(await startAttack(await game(id), 'ESP')).not.toBeNull();
    expect(await startAttack(await game(id), 'ESP')).toBeNull();
    const mine = doc(db('bob'), 'conquests', id, 'players', 'bob');
    const attack = { land: 'ESP', landAt: serverTimestamp() };
    await assertFails(updateDoc(mine, { ...attack, used: 11 }));
    await assertFails(updateDoc(mine, { ...attack, used: 1 }));
    await assertFails(updateDoc(mine, { ...attack, day: 1, used: 1 })); // tomorrow's attacks
    await assertFails(setDoc(mine, { name: 'bob', day: 0, used: 0, land: '', landAt: serverTimestamp() }));
    await assertFails(deleteDoc(mine)); // starting over would reset the attacks
    await age(id, DAY + 60_000);
    expect(await startAttack(await game(id), 'ESP')).toMatchObject({ day: 1, used: 1 });
  });
  it('refuses forged conquests', async () => {
    const id = await newGame();
    as('bob');
    await startAttack(await game(id), 'DEU');
    await wait(id, 'bob');
    const b = db('bob');
    const land = (x: object = {}) => ({ owner: 'bob', from: '', correct: 10, ms: 20000, takes: 1, at: serverTimestamp(), ...x });
    const take = (code: string, v: object, finish = true) => {
      const batch = writeBatch(b);
      batch.set(doc(b, 'conquests', id, 'lands', code), v);
      if (finish) batch.update(doc(b, 'conquests', id, 'players', 'bob'), { land: '' });
      return batch.commit();
    };
    await assertFails(take('BEL', land())); // not the country under attack
    await assertFails(take('DEU', land(), false)); // the attack must be closed
    await assertFails(take('DEU', land({ correct: 11 })));
    await assertFails(take('DEU', land({ correct: 6 })));
    await assertFails(take('DEU', land({ ms: 10 })));
    await assertFails(take('DEU', land({ ms: 900000 })));
    await assertFails(take('DEU', land({ owner: 'alice' })));
    await assertFails(take('DEU', land({ from: 'alice' })));
    await assertFails(take('DEU', land({ note: 'hi' })));
    await assertSucceeds(take('DEU', land()));
    await assertFails(take('DEU', land())); // one attack, one conquest
    await assertFails(updateDoc(doc(db('alice'), 'conquests', id, 'players', 'bob'), { land: '' }));
    await assertFails(deleteDoc(doc(db('alice'), 'conquests', id, 'lands', 'DEU')));
    await assertFails(deleteDoc(doc(b, 'conquests', id, 'lands', 'DEU')));
  });
  it('only the host invites, and only accepted friends; outsiders see nothing', async () => {
    const id = await newGame();
    as('alice');
    expect(await inviteToConquest(id, ['eve'])).toEqual(['eve']); // friend request not accepted
    await assertFails(updateDoc(doc(db('bob'), 'conquests', id), { members: arrayUnion('eve') }));
    await assertFails(updateDoc(doc(db('alice'), 'conquests', id), { joined: arrayUnion('carol') }));
    await assertFails(updateDoc(doc(db('alice'), 'conquests', id), { members: ['alice'] }));
    await assertFails(updateDoc(doc(db('alice'), 'conquests', id), { startedAt: serverTimestamp() }));
    await assertFails(getDoc(doc(db('eve'), 'conquests', id)));
    await assertFails(getDocs(collection(db('eve'), 'conquests', id, 'players')));
    await assertFails(getDocs(collection(db('eve'), 'conquests')));
    // invited but not joined: may look, not play
    await assertSucceeds(getDocs(collection(db('carol'), 'conquests', id, 'lands')));
    await assertFails(setDoc(doc(db('carol'), 'conquests', id, 'players', 'carol'), { name: 'carol', day: 0, used: 0, land: '', landAt: serverTimestamp() }));
    as('carol');
    await expect(joinConquest(id, 'Someone else')).rejects.toThrow();
    await joinConquest(id, 'carol');
    expect((await game(id)).joined).toEqual(['alice', 'bob', 'carol']);
  });
  it('is over after a week', async () => {
    const id = await newGame();
    as('bob');
    await startAttack(await game(id), 'PRT');
    await wait(id, 'bob');
    await age(id, 7 * DAY + 1000);
    expect(await finishAttack(await game(id), 'PRT', { correct: 5, ms: 20000 })).toBe('over');
    await expect(startAttack(await game(id), 'PRT')).rejects.toThrow();
    as('carol');
    await expect(joinConquest(id, 'carol')).rejects.toThrow();
  });
  it('leaving frees your countries; the host leaving, or deleting the account, ends the game', async () => {
    const id = await newGame();
    await play(id, 'alice', 'FRA', 8, 20000);
    await play(id, 'bob', 'ESP', 8, 20000);
    as('carol');
    await leaveConquest(await game(id)); // declining
    as('bob');
    await leaveConquest(await game(id));
    expect(await game(id)).toMatchObject({ members: ['alice'], joined: ['alice'] });
    expect(await read('conquests', id, 'lands', 'ESP')).toBeUndefined();
    expect(await read('conquests', id, 'players', 'bob')).toBeUndefined();
    as('alice');
    // a full map is cleared completely
    await admin(async (s) => { const b = writeBatch(s); for (let i = 0; i < 197; i++) b.set(doc(s, 'conquests', id, 'lands', `X${String.fromCharCode(65 + Math.floor(i / 26), 65 + (i % 26))}`), { owner: 'bob' }); await b.commit(); });
    await deleteSocialData();
    expect(await read('conquests', id)).toBeUndefined();
    expect(await admin(async (s) => (await getDocs(collection(s, 'conquests', id, 'lands'))).size + (await getDocs(collection(s, 'conquests', id, 'players'))).size)).toBe(0);
  });
  it('lists your games live, and clears a result away after two weeks', async () => {
    const id = await newGame();
    as('alice');
    const stop = watchConquests('alice');
    await vi.waitFor(() => expect(useConquestList.getState()).toMatchObject({ status: 'ready', games: [{ id, hostName: 'alice' }] }), 10000);
    await age(id, 22 * DAY);
    await vi.waitFor(async () => { expect(useConquestList.getState().games).toEqual([]); expect(await read('conquests', id)).toBeUndefined(); }, 10000);
    stop();
  });
});
