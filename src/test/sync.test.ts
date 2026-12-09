import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyProgress, mergeProgress, type ProgressData, type QuizRecord } from '@/state/progress';

// An in-memory stand-in for the cloud progress document.
const cloud = vi.hoisted(() => ({ doc: undefined as Record<string, unknown> | undefined, writes: 0 }));
const user = { uid: 'u1', email: 'geo@example.com', displayName: 'Atlas', photoURL: null, providerData: [] };

vi.mock('@/lib/native', () => ({ isNative: false, nativeGoogleAvailable: false, platform: 'web', openExternal: () => {} }));
vi.mock('@/state/social', () => ({ publishSocialStats: async () => {} }));
vi.mock('firebase/app', () => ({ initializeApp: () => ({}) }));
vi.mock('firebase/auth', () => ({
  getAuth: () => ({ currentUser: user }),
  onAuthStateChanged: (_auth: unknown, cb: (u: unknown) => void) => { void cb(user); return () => {}; },
}));
vi.mock('firebase/firestore/lite', () => ({
  getFirestore: () => ({}),
  doc: () => ({}),
  serverTimestamp: () => 'now',
  getDoc: async () => ({ exists: () => !!cloud.doc, data: () => cloud.doc }),
  runTransaction: async (_db: unknown, fn: (tx: unknown) => Promise<void>) => fn({
    get: async () => ({ exists: () => !!cloud.doc, data: () => cloud.doc }),
    set: (_ref: unknown, data: Record<string, unknown>) => { cloud.doc = data; cloud.writes++; },
  }),
}));

const quiz = (id: string, mistakes = 0): QuizRecord => ({
  id, mode: 'capitals', region: 'world', difficulty: 'medium', gameMode: 'normal', ts: Number(id.replace(/\D/g, '')) || 1, day: '2026-12-01',
  questions: 10, correct: 10 - mistakes, score: 1, points: 1000, xp: 50, durationMs: 60000,
  mistakes: Array.from({ length: mistakes }, (_, i) => ({ key: `cap:C${i}`, prompt: 'p', given: 'g', expected: 'e' })),
});
const cloudProgress = () => JSON.parse(cloud.doc!.progress as string) as ProgressData;
const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

describe('cloud sync', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    vi.stubEnv('VITE_FIREBASE_API_KEY', 'key');
    vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'project');
    vi.stubEnv('VITE_FIREBASE_APP_ID', 'app');
    cloud.doc = undefined;
    cloud.writes = 0;
    localStorage.clear();
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

  it('keeps progress another device saved in the meantime', async () => {
    const { useAuth } = await import('@/state/auth');
    const { useProgress } = await import('@/state/progress');
    useProgress.getState().reset();
    cloud.doc = { progress: JSON.stringify({ ...emptyProgress(), xp: 100, quizzes: [quiz('q1')] }) };
    useAuth.getState().init();
    await vi.waitFor(() => expect(useAuth.getState().sync).toBe('synced'));
    expect(useProgress.getState().xp).toBe(100);

    // the phone saves a new quiz while this device stays open
    cloud.doc = { progress: JSON.stringify({ ...emptyProgress(), xp: 160, quizzes: [quiz('q2'), quiz('q1')] }) };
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

describe('mergeProgress', () => {
  it('keeps the mistakes of a quiz when the cloud copy has them trimmed', () => {
    const local = { ...emptyProgress(), quizzes: [quiz('q1', 3)] };
    const remote = { ...emptyProgress(), quizzes: [{ ...quiz('q1', 3), mistakes: [] }] };
    expect(mergeProgress(local, remote).quizzes[0].mistakes).toHaveLength(3);
    expect(mergeProgress(remote, local).quizzes[0].mistakes).toHaveLength(3);
  });
});
