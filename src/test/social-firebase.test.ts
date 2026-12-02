import { afterEach, describe, expect, it } from 'vitest';
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import { getFirestore as liteFirestore } from 'firebase/firestore/lite';
import { collection, doc, Firestore, query, serverTimestamp, terminate, where, writeBatch } from 'firebase/firestore';
import { socialDatabase } from '@/state/socialFirebase';

const apps: FirebaseApp[] = [];
afterEach(async () => {
  for (const app of apps.splice(0)) {
    await terminate(socialDatabase(app));
    await deleteApp(app);
  }
});
function app() {
  const a = initializeApp({ projectId: 'demo-geoatlas', apiKey: 'demo-key', appId: 'demo-app' }, `social-test-${Math.random()}`);
  apps.push(a); return a;
}
describe('friends Firebase SDK compatibility', () => {
  it('uses a full instance while private progress keeps its separate Lite instance', () => {
    const a = app(); const lite = liteFirestore(a);
    // This is the actual invalid-argument error seen on phones before the fix.
    expect(() => doc(lite as unknown as Firestore, 'socialProfiles', 'alice')).toThrow();
    const db = socialDatabase(a, true);
    expect(db).toBeInstanceOf(Firestore);
    expect(db).not.toBe(lite);
    expect(doc(db, 'socialProfiles', 'alice').path).toBe('socialProfiles/alice');
    expect(() => query(collection(db, 'friendships'), where('from', '==', 'alice'))).not.toThrow();
    const batch = writeBatch(db);
    expect(() => batch.set(doc(db, 'socialProfiles', 'alice'), { name: 'Alice', active: true, updatedAt: serverTimestamp() })).not.toThrow();
  });
  it('reuses the initialized full instance for subscriptions, writes and retries', () => {
    const a = app();
    expect(socialDatabase(a, true)).toBe(socialDatabase(a, true));
    const b = app(); expect(socialDatabase(b)).not.toBe(socialDatabase(a, true));
  });
});
