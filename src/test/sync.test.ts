import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyProgress, mergeProgress, type ProgressData, type QuizRecord } from '@/state/progress';

// An in-memory stand-in for the cloud progress document.
const cloud = vi.hoisted(() => ({ docs: {} as Record<string, Record<string, unknown> | undefined>, writes: 0, fail: false, uid: 'u1' }));
const fbAuth = vi.hoisted(() => ({ currentUser: null as unknown, cb: null as null | ((u: unknown) => void) }));
const account = (uid: string) => ({ uid, email: `${uid}@example.com`, displayName: uid, photoURL: null, providerData: [] });
const signInAs = (uid: string | null) => { fbAuth.currentUser = uid ? account(uid) : null; if (uid) cloud.uid = uid; fbAuth.cb?.(fbAuth.currentUser); };

vi.mock('@/lib/native', () => ({ isNative: false, nativeGoogleAvailable: false, platform: 'web', openExternal: () => {} }));
vi.mock('@/state/social', () => ({ publishSocialStats: async () => {} }));
vi.mock('firebase/app', () => ({ initializeApp: () => ({}) }));
vi.mock('firebase/auth', () => ({
  getAuth: () => fbAuth,
  onAuthStateChanged: (_auth: unknown, cb: (u: unknown) => void) => { fbAuth.cb = cb; void cb(fbAuth.currentUser); return () => {}; },
  signOut: async () => signInAs(null),
}));
vi.mock('firebase/firestore/lite', () => ({
  getFirestore: () => ({}),
  doc: (_db: unknown, _col: string, uid: string) => uid,
  serverTimestamp: () => 'now',
  getDoc: async (uid: string) => ({ exists: () => !!cloud.docs[uid], data: () => cloud.docs[uid] }),
  runTransaction: async (_db: unknown, fn: (tx: unknown) => Promise<void>) => {
    if (cloud.fail) throw Object.assign(new Error('offline'), { code: 'unavailable' });
    return fn({
      get: async (uid: string) => ({ exists: () => !!cloud.docs[uid], data: () => cloud.docs[uid] }),
      set: (uid: string, data: Record<string, unknown>) => { cloud.docs[uid] = data; cloud.writes++; },
    });
  },
}));

const quiz = (id: string, mistakes = 0): QuizRecord => ({
  id, mode: 'capitals', region: 'world', difficulty: 'medium', gameMode: 'normal', ts: Number(id.replace(/\D/g, '')) || 1, day: '2026-12-01',
  questions: 10, correct: 10 - mistakes, score: 1, points: 1000, xp: 50, durationMs: 60000,
  mistakes: Array.from({ length: mistakes }, (_, i) => ({ key: `cap:C${i}`, prompt: 'p', given: 'g', expected: 'e' })),
});
const cloudProgress = (uid = 'u1') => JSON.parse(cloud.docs[uid]!.progress as string) as ProgressData;
const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

describe('cloud sync', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    vi.stubEnv('VITE_FIREBASE_API_KEY', 'key');
    vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'project');
    vi.stubEnv('VITE_FIREBASE_APP_ID', 'app');
    cloud.docs = {};
    cloud.writes = 0;
    cloud.fail = false;
    fbAuth.currentUser = account('u1');
    fbAuth.cb = null;
    localStorage.clear();
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

  it('saves a changed setting, also when the app was closed before it reached the cloud', async () => {
    cloud.docs.u1 = { progress: JSON.stringify(emptyProgress()), settings: { theme: 'light', weeklyGoalXp: 750 } };
    const start = async () => {
      vi.resetModules();
      const { useAuth } = await import('@/state/auth');
      const { useSettings } = await import('@/state/settings');
      useAuth.getState().init();
      await vi.waitFor(() => expect(useAuth.getState().sync).toBe('synced'));
      await flush();
      return { useAuth, useSettings };
    };
    const first = await start();
    expect(first.useSettings.getState().theme).toBe('light');
    cloud.fail = true;
    first.useSettings.getState().set({ theme: 'dark' });
    await vi.advanceTimersByTimeAsync(4000);
    cloud.fail = false;
    const second = await start();
    expect(second.useSettings.getState().theme).toBe('dark');
    expect((cloud.docs.u1!.settings as { theme: string }).theme).toBe('dark');
  });

  it('saves at once when the app goes to the background, and retries when it comes back', async () => {
    const { useAuth } = await import('@/state/auth');
    const { useProgress } = await import('@/state/progress');
    useProgress.getState().reset();
    useAuth.getState().init();
    await vi.waitFor(() => expect(useAuth.getState().sync).toBe('synced'));
    await flush();
    const visible = vi.spyOn(document, 'visibilityState', 'get');
    const go = (v: 'hidden' | 'visible') => { visible.mockReturnValue(v); document.dispatchEvent(new Event('visibilitychange')); };
    useProgress.getState().addXp(40);
    go('hidden');
    await vi.waitFor(() => expect(cloudProgress().xp).toBe(40));
    cloud.fail = true;
    useProgress.getState().addXp(5);
    go('hidden');
    await vi.waitFor(() => expect(useAuth.getState().sync).toBe('error'));
    cloud.fail = false;
    go('visible');
    await vi.waitFor(() => expect(cloudProgress().xp).toBe(45));
    visible.mockRestore();
  });

  it('keeps progress another device saved in the meantime', async () => {
    const { useAuth } = await import('@/state/auth');
    const { useProgress } = await import('@/state/progress');
    useProgress.getState().reset();
    cloud.docs.u1 = { progress: JSON.stringify({ ...emptyProgress(), xp: 100, quizzes: [quiz('q1')] }) };
    useAuth.getState().init();
    await vi.waitFor(() => expect(useAuth.getState().sync).toBe('synced'));
    expect(useProgress.getState().xp).toBe(100);

    // the phone saves a new quiz while this device stays open
    cloud.docs.u1 = { progress: JSON.stringify({ ...emptyProgress(), xp: 160, quizzes: [quiz('q2'), quiz('q1')] }) };
    // ...and this device then plays too, and saves automatically
    useProgress.getState().finishQuiz(quiz('q3'));
    await vi.advanceTimersByTimeAsync(4000);
    await flush();

    const ids = cloudProgress().quizzes.map((q) => q.id).sort();
    expect(ids).toEqual(['q1', 'q2', 'q3']);
    expect(cloudProgress().xp).toBe(160);
    // the phone's quiz also shows up locally
    expect(useProgress.getState().quizzes.map((q) => q.id).sort()).toEqual(['q1', 'q2', 'q3']);

    // the next save has nothing new from the cloud: it does not merge again (no endless save loop)
    const writes = cloud.writes;
    await vi.advanceTimersByTimeAsync(4000);
    await flush();
    expect(cloud.writes).toBe(writes + 1);
    await vi.advanceTimersByTimeAsync(10000);
    await flush();
    expect(cloud.writes).toBe(writes + 1);
  });
});

describe('signing out and in with another account', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('VITE_FIREBASE_API_KEY', 'key');
    vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'project');
    vi.stubEnv('VITE_FIREBASE_APP_ID', 'app');
    cloud.docs = {};
    cloud.fail = false;
    fbAuth.currentUser = account('u1');
    fbAuth.cb = null;
    localStorage.clear();
  });
  afterEach(() => vi.unstubAllEnvs());

  it('clears the progress on sign-out once it is saved, so the next account does not take it over', async () => {
    const { useAuth } = await import('@/state/auth');
    const { useProgress } = await import('@/state/progress');
    useProgress.getState().reset();
    useProgress.getState().addXp(300);
    useAuth.getState().init();
    await vi.waitFor(() => expect(useAuth.getState().sync).toBe('synced'));
    await useAuth.getState().signOut();
    expect(cloudProgress('u1').xp).toBe(300);
    expect(useProgress.getState().xp).toBe(0);

    signInAs('u2');
    await vi.waitFor(() => expect(cloud.docs.u2).toBeDefined());
    expect(cloudProgress('u2').xp).toBe(0);
    expect(useProgress.getState().xp).toBe(0);
  });

  it('keeps unsaved progress for its own account instead of giving it to the next one', async () => {
    const { useAuth } = await import('@/state/auth');
    const { useProgress } = await import('@/state/progress');
    useProgress.getState().reset();
    useAuth.getState().init();
    await vi.waitFor(() => expect(useAuth.getState().sync).toBe('synced'));
    cloud.fail = true; // offline
    useProgress.getState().addXp(120);
    await useAuth.getState().signOut();
    expect(useProgress.getState().xp).toBe(120); // not saved yet: not thrown away

    cloud.fail = false;
    signInAs('u2');
    await vi.waitFor(() => expect(cloud.docs.u2).toBeDefined());
    expect(cloudProgress('u2').xp).toBe(0);
    expect(useProgress.getState().xp).toBe(0);

    await useAuth.getState().signOut();
    signInAs('u1');
    await vi.waitFor(() => expect(cloudProgress('u1').xp).toBe(120));
    expect(useProgress.getState().xp).toBe(120);
  });

  it('still adds guest progress to the account that signs in', async () => {
    const { useAuth } = await import('@/state/auth');
    const { useProgress } = await import('@/state/progress');
    useProgress.getState().reset();
    useProgress.getState().addXp(40);
    useAuth.getState().init();
    await vi.waitFor(() => expect(useAuth.getState().sync).toBe('synced'));
    expect(cloudProgress('u1').xp).toBe(40);
  });
});

describe('mergeProgress', () => {
  it('keeps the mistakes of a quiz when the cloud copy has them trimmed', () => {
    const local = { ...emptyProgress(), quizzes: [quiz('q1', 3)] };
    const remote = { ...emptyProgress(), quizzes: [{ ...quiz('q1', 3), mistakes: [] }] };
    expect(mergeProgress(local, remote).quizzes[0].mistakes).toHaveLength(3);
    expect(mergeProgress(remote, local).quizzes[0].mistakes).toHaveLength(3);
  });
});
