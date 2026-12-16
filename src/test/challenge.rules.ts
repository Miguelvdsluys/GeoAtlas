// Friend challenges end to end with two real clients; executed ONLY inside the Firestore emulator (npm run test:rules).
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { answerChallenge, deleteChallenge, deleteSocialData, sendChallenge, watchChallenges } from '@/state/social';
import { challengeConfig, challengeOutcome, challengeQuiz, type Challenge } from '@/lib/challenge';
import { nextQuestion } from '@/lib/quiz/engine';
import { makeT } from '@/i18n';
import { seeded } from '@/lib/random';
import type { QuizConfig } from '@/lib/quiz/types';
import { loadTestAtlas } from './fixtures';

const current = vi.hoisted(() => ({ uid: 'alice', db: null as unknown }));
vi.mock('@/state/auth', () => ({
  firebaseServices: async () => ({ app: {}, auth: { currentUser: { uid: current.uid } } }),
  useAuth: { getState: () => ({ user: { uid: current.uid } }) },
}));
vi.mock('@/state/socialFirebase', () => ({ socialDatabase: () => current.db }));
vi.mock('@/lib/native', () => ({ isNative: false }));
vi.mock('@/data/atlas', async (orig) => ({ ...(await orig<typeof import('@/data/atlas')>()), loadAtlas: async () => (await import('./fixtures')).loadTestAtlas() }));

let env: RulesTestEnvironment;
const atlas = loadTestAtlas();
const as = (uid: string) => { current.uid = uid; current.db = env.authenticatedContext(uid).firestore(); };
const until = <T,>(uid: string, pick: (l: Challenge[]) => T | undefined) => new Promise<T>((ok, fail) => {
  const timer = setTimeout(() => fail(new Error('timeout')), 10000);
  const stop = watchChallenges(uid, (l) => { const v = pick(l); if (v !== undefined) { clearTimeout(timer); setTimeout(() => stop(), 0); ok(v); } });
});
function questions(cfg: QuizConfig) {
  const ctx = { atlas, physGeoms: null, items: {}, mistakes: [], tx: makeT('nl'), rng: seeded(cfg.seed ?? ''), cfg, used: new Set<string>(), index: 0 };
  return Array.from({ length: cfg.count }, () => { const q = nextQuestion(ctx); ctx.index++; return q && { title: q.title, items: q.items, answer: 'answer' in q ? q.answer : null }; });
}

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-geoatlas', firestore: { host: '127.0.0.1', port: 8185, rules: readFileSync('firestore.rules', 'utf8') } });
});
afterAll(async () => env?.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const s = ctx.firestore();
    for (const id of ['alice', 'bob', 'eve']) await setDoc(doc(s, 'socialProfiles', id), { name: id, active: true, updatedAt: serverTimestamp() });
    await setDoc(doc(s, 'friendships', 'alice~bob'), { from: 'alice', to: 'bob', status: 'accepted', createdAt: serverTimestamp() });
  });
});

describe('friend challenges with the real API', () => {
  it('Alice challenges Bob, Bob gets the same questions, plays once and both see who won', async () => {
    const cfg: QuizConfig = { mode: 'capitals', variant: 'capital-of', region: 'europe', difficulty: 'medium', gameMode: 'normal', count: 10, timeLimit: 90, input: 'choice', seed: 'c:e2e' };
    as('alice');
    await sendChallenge('bob', { from: 'Alice', to: 'Bob' }, challengeQuiz(cfg, cfg.seed!), { correct: 7, total: 10, score: 0.72, ms: 41000 });
    const sent = await until('alice', (l) => l[0]);
    expect(challengeOutcome(sent, 'alice')).toBe('waiting');

    as('bob');
    const received = await until('bob', (l) => l.find((c) => c.to === 'bob'));
    expect(received).toMatchObject({ fromName: 'Alice', toName: 'Bob', fromCorrect: 7, fromScore: 72 });
    const bobCfg = challengeConfig(received)!;
    expect(bobCfg.challenge).toBe(received.id);
    expect(questions(bobCfg)).toEqual(questions(cfg)); // exactly the same quiz

    await answerChallenge(received.id, { correct: 8, total: 10, score: 0.8, ms: 50000 });
    await answerChallenge(received.id, { correct: 10, total: 10, score: 1, ms: 1000 }); // a second attempt does not count
    const played = await until('bob', (l) => l.find((c) => c.toScore !== undefined));
    expect(played).toMatchObject({ toCorrect: 8, toScore: 80 });
    expect(challengeOutcome(played, 'bob')).toBe('won');

    as('alice');
    const result = await until('alice', (l) => l.find((c) => c.toScore !== undefined));
    expect(challengeOutcome(result, 'alice')).toBe('lost');
    await deleteChallenge(result.id);
    expect(await until('alice', (l) => (l.length === 0 ? l : undefined))).toEqual([]);
  });
  it('cannot challenge someone who is not your friend; deleting your account removes your challenges', async () => {
    as('alice');
    await expect(sendChallenge('eve', { from: 'Alice', to: 'Eve' }, 'mode=flags&seed=c:x', { correct: 1, total: 2, score: 0.5, ms: 1 })).rejects.toThrow();
    await sendChallenge('bob', { from: 'Alice', to: 'Bob' }, 'mode=flags&seed=c:x', { correct: 1, total: 2, score: 0.5, ms: 1 });
    await until('alice', (l) => l[0]);
    await deleteSocialData();
    as('bob');
    expect(await until('bob', (l) => (l.length === 0 ? l : undefined))).toEqual([]);
  });
});
