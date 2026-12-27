// Finding friends by name with the real API; executed ONLY inside the Firestore emulator (npm run test:rules).
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { deleteSocialData, isFindable, publishSocialStats, saveSocialProfile, searchPlayers, sendFriendRequest, setFindable, stopSharing } from '@/state/social';
import { friendCode } from '@/lib/social';

const current = vi.hoisted(() => ({ uid: 'alice', db: null as unknown }));
vi.mock('@/state/auth', () => ({
  firebaseServices: async () => ({ app: {}, auth: { currentUser: { uid: current.uid } } }),
  useAuth: { getState: () => ({ user: { uid: current.uid } }) },
}));
vi.mock('@/state/socialFirebase', () => ({ socialDatabase: () => current.db }));
vi.mock('@/lib/native', () => ({ isNative: false }));
vi.mock('@/data/atlas', async (orig) => ({ ...(await orig<typeof import('@/data/atlas')>()), loadAtlas: async () => (await import('./fixtures')).loadTestAtlas() }));

let env: RulesTestEnvironment;
const as = (uid: string) => { current.uid = uid; current.db = env.authenticatedContext(uid).firestore(); };
const names = async (text: string) => (await searchPlayers(text)).map((p) => p.name);

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-geoatlas', firestore: { host: '127.0.0.1', port: 8185, rules: readFileSync('firestore.rules', 'utf8') } });
});
afterAll(async () => env?.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  as('bob');
  await saveSocialProfile('Bob');
});

describe('finding friends by name', () => {
  it('finds a player regardless of capitals and accents, and sends a request', async () => {
    as('alice');
    await saveSocialProfile('Zoë de Vries');
    expect(await names('zo')).toEqual([]); // not yourself
    as('bob');
    const [found] = await searchPlayers('ZOE de');
    expect(found).toEqual({ uid: 'alice', name: 'Zoë de Vries' });
    await sendFriendRequest(friendCode(found.uid));
    expect(await names('vries')).toEqual([]);
  });
  it('lists an existing player at the next sync and follows a new name', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'socialProfiles', 'alice'), { name: 'Alice', active: true, updatedAt: serverTimestamp() });
    });
    expect(await names('alice')).toEqual([]);
    as('alice');
    await publishSocialStats();
    as('bob');
    expect(await names('alice')).toEqual(['Alice']);
    as('alice');
    await saveSocialProfile('Marco');
    as('bob');
    expect(await names('alice')).toEqual([]);
    expect(await names('marco')).toEqual(['Marco']);
  });
  it('keeps you hidden through syncs, a new name and rejoining, until you turn it on again', async () => {
    as('alice');
    await saveSocialProfile('Alice');
    await setFindable(false);
    await publishSocialStats();
    await stopSharing();
    await saveSocialProfile('Alicia');
    expect(await isFindable()).toBe(false);
    as('bob');
    expect(await names('ali')).toEqual([]);
    as('alice');
    await setFindable(true);
    expect(await isFindable()).toBe(true);
    as('bob');
    expect(await names('ali')).toEqual(['Alicia']);
  });
  it('removes the name when sharing stops or the account is deleted', async () => {
    for (const leave of [stopSharing, deleteSocialData]) {
      as('alice');
      await saveSocialProfile('Alice');
      as('bob');
      expect(await names('alice')).toEqual(['Alice']);
      as('alice');
      await leave();
      as('bob');
      expect(await names('alice')).toEqual([]);
    }
  });
});
