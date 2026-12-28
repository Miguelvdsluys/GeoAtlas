import { useEffect, useState } from 'react';
import {
  addDoc,
  type DocumentData,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  getDocs,
  limit,
  orderBy,
  runTransaction,
  where,
  writeBatch,
  type DocumentReference,
  type Firestore,
} from 'firebase/firestore';
import { firebaseServices, useAuth } from '@/state/auth';
import { progressSnapshot } from '@/state/progress';
import {
  NAME_SEARCH_LIMIT,
  NAME_SEARCH_MIN,
  nameKey,
  parseFriendCode,
  socialDaily,
  socialDetail,
  socialLevels,
  socialStats,
  type Friendship,
  type SocialDaily,
  type SocialDetail,
  type SocialLevels,
  type SocialProfile,
  type SocialStats,
} from '@/lib/social';

import { socialDatabase } from '@/state/socialFirebase';
import { isNative } from '@/lib/native';
import { loadAtlas } from '@/data/atlas';
import { sharedLook, type Look } from '@/lib/cosmetics';
import { socialCities, socialTravel, type SharedTown, type SocialTravel } from '@/lib/travel';
import { CHALLENGE_TTL, compareScores, toStored, type Challenge, type ChallengeScore } from '@/lib/challenge';

export async function socialServices() {
  const services = await firebaseServices();
  return { ...services, db: socialDatabase(services.app, isNative) };
}

export async function context() {
  const services = await socialServices();
  const uid = services.auth.currentUser?.uid;
  if (!uid || useAuth.getState().user?.uid !== uid)
    throw new Error('unauthenticated');
  return { ...services, uid };
}
export async function publishSocialStats() {
  const { db, uid, auth } = await context();
  const profile = await getDoc(doc(db, 'socialProfiles', uid));
  if (!profile.data()?.active || auth.currentUser?.uid !== uid) return;
  await setDoc(doc(db, 'socialProfiles', uid, 'stats', 'current'), {
    ...socialStats(progressSnapshot()),
    updatedAt: serverTimestamp(),
  });
  await publishName();
  await publishDetail();
}
/** A player others can find by name. */
export interface FoundPlayer { uid: string; name: string }
const hiddenRef = (db: Firestore, uid: string) => doc(db, 'playerNames', uid, 'private', 'hidden');
/**
 * Puts your player name in the list that others search (playerNames/{uid}), unless you chose not to be findable. That
 * choice is a separate document only you can read. `force` makes a hidden player findable again.
 */
async function listName(db: Firestore, uid: string, force = false) {
  const ref = doc(db, 'playerNames', uid);
  await runTransaction(db, async (tx) => {
    const profile = (await tx.get(doc(db, 'socialProfiles', uid))).data();
    const entry = (await tx.get(ref)).data();
    const hidden = (await tx.get(hiddenRef(db, uid))).exists();
    if (!profile?.active || (hidden && !force)) return;
    if (hidden) tx.delete(hiddenRef(db, uid));
    const key = nameKey(profile.name);
    if (entry?.name === profile.name && entry?.key === key) return;
    tx.set(ref, { name: profile.name, key, updatedAt: serverTimestamp() });
  });
}
async function publishName() {
  try {
    const { db, uid } = await context();
    await listName(db, uid);
  } catch {
    /* rules not published yet, or offline */
  }
}
/** Whether others can find you by name; null when that is unknown (rules not published yet, or offline). */
export async function isFindable(): Promise<boolean | null> {
  try {
    const { db, uid } = await context();
    return !(await getDoc(hiddenRef(db, uid))).exists();
  } catch {
    return null;
  }
}
export async function setFindable(on: boolean) {
  const { db, uid } = await context();
  if (on) return listName(db, uid, true);
  const batch = writeBatch(db);
  batch.set(hiddenRef(db, uid), { updatedAt: serverTimestamp() });
  batch.delete(doc(db, 'playerNames', uid));
  await batch.commit();
}
/** Players whose name starts with `text` (capitals and accents don't matter), without yourself. */
export async function searchPlayers(text: string): Promise<FoundPlayer[]> {
  const key = nameKey(text);
  if (key.length < NAME_SEARCH_MIN) return [];
  const { db, uid } = await context();
  const found = await getDocs(query(
    collection(db, 'playerNames'),
    where('key', '>=', key), where('key', '<=', `${key}\uf8ff`), orderBy('key'), limit(NAME_SEARCH_LIMIT),
  ));
  return found.docs.filter((d) => d.id !== uid).map((d) => ({ uid: d.id, name: d.data().name as string }));
}
/**
 * The detailed statistics for comparisons live in their own document, written on a best-effort basis: until the
 * Firestore rules that allow it are published, this write is refused without affecting the rest of Friends.
 */
async function publishDetail() {
  try {
    await publishLevels();
    const { db, uid } = await context();
    const atlas = await loadAtlas();
    await setDoc(doc(db, 'socialProfiles', uid, 'stats', 'detail'), {
      ...socialDetail(progressSnapshot(), atlas),
      updatedAt: serverTimestamp(),
    });
  } catch {
    /* rules not published yet, or offline */
  }
  try {
    const { db, uid } = await context();
    const atlas = await loadAtlas();
    await setDoc(doc(db, 'socialProfiles', uid, 'stats', 'look'), { ...sharedLook(progressSnapshot(), atlas), updatedAt: serverTimestamp() });
  } catch {
    /* rules not published yet, or offline */
  }
  await publishTravel();
}
/**
 * Your travel map for friends (countries and wish list; towns only with the separate "share my towns" switch; never
 * days or years), unless you turned sharing off in "Mijn reizen": then the shared copies are deleted.
 */
export async function publishTravel() {
  try {
    const { db, uid } = await context();
    const ref = doc(db, 'socialProfiles', uid, 'stats', 'travel');
    const towns = doc(db, 'socialProfiles', uid, 'stats', 'cities');
    const p = progressSnapshot();
    if (p.travelShare?.on === false) { await deleteDoc(ref); await deleteDoc(towns).catch(() => undefined); return; }
    const profile = await getDoc(doc(db, 'socialProfiles', uid));
    if (!profile.exists() || profile.data().active === false) return;
    const atlas = await loadAtlas();
    await setDoc(ref, { ...socialTravel(atlas, p.travel), updatedAt: serverTimestamp() });
    // towns only when you turned that on as well (separate document, refused until its rules are published)
    if (p.cityShare?.on) await setDoc(towns, { cities: socialCities(p.cities), updatedAt: serverTimestamp() }).catch(() => undefined);
    else await deleteDoc(towns).catch(() => undefined);
  } catch {
    /* rules not published yet, or offline */
  }
}
/** Level scores for friends (best effort, like the detail document). */
async function publishLevels() {
  try {
    const { db, uid } = await context();
    await withTimes(doc(db, 'socialProfiles', uid, 'stats', 'levels'), socialLevels(progressSnapshot()));
  } catch {
    /* rules not published yet, or offline */
  }
  try {
    const { db, uid } = await context();
    await withTimes(doc(db, 'socialProfiles', uid, 'stats', 'daily'), socialDaily(progressSnapshot()));
  } catch {
    /* rules not published yet, or offline */
  }
}
/** Writes a levels or daily document with its times; until the rules that allow `times` are published, without them. */
async function withTimes(ref: DocumentReference, data: { times?: Record<string, number> }) {
  try {
    await setDoc(ref, { ...data, updatedAt: serverTimestamp() });
  } catch (e) {
    if ((e as { code?: string }).code !== 'permission-denied' || !data.times) throw e;
    const { times: _times, ...rest } = data;
    await setDoc(ref, { ...rest, updatedAt: serverTimestamp() });
  }
}
export async function saveSocialProfile(name: string) {
  const trimmed = name.trim();
  if (trimmed.length < 2 || trimmed.length > 40)
    throw new Error('invalid-name');
  const { db, uid } = await context();
  const batch = writeBatch(db);
  batch.set(doc(db, 'socialProfiles', uid), {
    name: trimmed,
    active: true,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'socialProfiles', uid, 'stats', 'current'), {
    ...socialStats(progressSnapshot()),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
  await publishName();
  await publishDetail();
}
export async function stopSharing() {
  const { db, uid } = await context();
  const listed = await getDoc(doc(db, 'playerNames', uid)).then((d) => d.exists(), (e) => {
    if ((e as { code?: string }).code === 'permission-denied') return false; // rules not published yet: no entry either
    throw e;
  });
  await (await import('./conquest')).leaveAllConquests();
  const batch = writeBatch(db);
  if (listed) batch.delete(doc(db, 'playerNames', uid));
  batch.update(doc(db, 'socialProfiles', uid), {
    active: false,
    updatedAt: serverTimestamp(),
  });
  batch.delete(doc(db, 'socialProfiles', uid, 'stats', 'current'));
  await batch.commit();
  await deleteDoc(doc(db, 'socialProfiles', uid, 'stats', 'detail')).catch(() => undefined);
  await deleteDoc(doc(db, 'socialProfiles', uid, 'stats', 'levels')).catch(() => undefined);
  await deleteDoc(doc(db, 'socialProfiles', uid, 'stats', 'daily')).catch(() => undefined);
  await deleteDoc(doc(db, 'socialProfiles', uid, 'stats', 'look')).catch(() => undefined);
  await deleteDoc(doc(db, 'socialProfiles', uid, 'stats', 'travel')).catch(() => undefined);
  await deleteDoc(doc(db, 'socialProfiles', uid, 'stats', 'cities')).catch(() => undefined);
}
/** Account deletion: removes the friend profile, shared statistics and every friendship of this user. */
export async function deleteSocialData() {
  const { db, uid } = await context();
  await (await import('./conquest')).leaveAllConquests();
  const [sent, received] = await Promise.all([
    getDocs(query(collection(db, 'friendships'), where('from', '==', uid))),
    getDocs(query(collection(db, 'friendships'), where('to', '==', uid))),
  ]);
  await Promise.all([...sent.docs, ...received.docs].map((d) => deleteDoc(d.ref)));
  const invites = await Promise.all(['from', 'to'].map((f) => getDocs(query(collection(db, 'invites'), where(f, '==', uid))).catch(() => null)));
  await Promise.all(invites.flatMap((q) => q?.docs ?? []).map((d) => deleteDoc(d.ref).catch(() => undefined)));
  const challenges = await Promise.all(['from', 'to'].map((f) => getDocs(query(collection(db, 'challenges'), where(f, '==', uid))).catch(() => null)));
  await Promise.all(challenges.flatMap((q) => q?.docs ?? []).map((d) => deleteDoc(d.ref).catch(() => undefined)));
  await Promise.all(['current', 'detail', 'levels', 'daily', 'look'].map((id) => deleteDoc(doc(db, 'socialProfiles', uid, 'stats', id))));
  await deleteDoc(doc(db, 'socialProfiles', uid, 'stats', 'travel')).catch(() => undefined);
  await deleteDoc(doc(db, 'socialProfiles', uid, 'stats', 'cities')).catch(() => undefined);
  for (const ref of [doc(db, 'playerNames', uid), hiddenRef(db, uid)]) await deleteDoc(ref).catch((e) => {
    if ((e as { code?: string }).code !== 'permission-denied') throw e; // rules not published yet: no entry either
  });
  await deleteDoc(doc(db, 'socialProfiles', uid));
}
export async function sendFriendRequest(code: string) {
  const to = parseFriendCode(code);
  const { db, uid } = await context();
  if (uid === to) throw new Error('self-request');
  const profile = await getDoc(doc(db, 'socialProfiles', to));
  if (!profile.data()?.active) throw new Error('profile-not-found');
  await setDoc(doc(db, 'friendships', `${uid}~${to}`), {
    from: uid,
    to,
    status: 'pending',
    createdAt: serverTimestamp(),
  });
}
export async function acceptFriendRequest(id: string) {
  const { db } = await context();
  await updateDoc(doc(db, 'friendships', id), { status: 'accepted' });
}
/** An invitation from a friend to join a live match. */
export interface MatchInvite { id: string; from: string; to: string; fromName: string; code: string; mode: string; createdAt: number }
export const INVITE_TTL = 30 * 60_000;
/** Invites an accepted friend to the match `code` (you must be in its lobby). */
export async function sendMatchInvite(code: string, to: string, fromName: string, mode: string) {
  const { db, uid } = await context();
  await setDoc(doc(db, 'invites', `${code}~${to}`), { from: uid, to, fromName: fromName.trim().slice(0, 40), code, mode, createdAt: serverTimestamp() });
}
export async function deleteMatchInvite(id: string) {
  const { db } = await context();
  await deleteDoc(doc(db, 'invites', id)).catch(() => undefined);
}
/** Live list of recent invites sent to `uid` (newest first). Returns the unsubscribe function. */
export function watchMatchInvites(uid: string, onChange: (invites: MatchInvite[]) => void): () => void {
  let stop = () => {};
  let alive = true;
  void socialServices().then(({ db }) => {
    if (!alive) return;
    stop = onSnapshot(query(collection(db, 'invites'), where('to', '==', uid)), (snap) => {
      const now = Date.now();
      onChange(snap.docs
        .map((d) => { const v = d.data(); return { id: d.id, from: v.from, to: v.to, fromName: v.fromName, code: v.code, mode: v.mode, createdAt: v.createdAt?.toMillis?.() ?? now } as MatchInvite; })
        .filter((i) => now - i.createdAt < INVITE_TTL)
        .sort((a, b) => b.createdAt - a.createdAt));
    }, () => onChange([]));
  }).catch(() => onChange([]));
  return () => { alive = false; stop(); };
}
/** Sends a challenge: the friend `to` plays the same quiz later and tries to beat `result`. */
export async function sendChallenge(to: string, names: { from: string; to: string }, quiz: string, result: ChallengeScore) {
  const { db, uid } = await context();
  const s = toStored(result);
  await addDoc(collection(db, 'challenges'), {
    from: uid, to, fromName: names.from.trim().slice(0, 40), toName: names.to.trim().slice(0, 40), quiz,
    fromCorrect: s.correct, fromTotal: s.total, fromScore: s.score, fromMs: s.ms, createdAt: serverTimestamp(),
  });
}
/** Stores your score for a challenge you received (once). Returns true when you beat the sender. */
export async function answerChallenge(id: string, result: ChallengeScore): Promise<boolean> {
  const { db } = await context();
  const ref = doc(db, 'challenges', id);
  const cur = await getDoc(ref);
  const v = cur.data();
  if (!v || v.toScore !== undefined) return false;
  const s = toStored({ ...result, total: v.fromTotal });
  const mine = { correct: Math.min(s.correct, v.fromTotal), total: v.fromTotal, score: s.score, ms: s.ms };
  await updateDoc(ref, { toCorrect: mine.correct, toTotal: v.fromTotal, toScore: mine.score, toMs: mine.ms, playedAt: serverTimestamp() });
  return compareScores(mine, { correct: v.fromCorrect, total: v.fromTotal, score: v.fromScore, ms: v.fromMs }) > 0;
}
export async function deleteChallenge(id: string) {
  const { db } = await context();
  await deleteDoc(doc(db, 'challenges', id)).catch(() => undefined);
}
const toChallenge = (id: string, v: DocumentData): Challenge => ({
  id, from: v.from, to: v.to, fromName: v.fromName, toName: v.toName ?? '', quiz: v.quiz,
  fromCorrect: v.fromCorrect, fromTotal: v.fromTotal, fromScore: v.fromScore, fromMs: v.fromMs,
  ...(v.toScore !== undefined ? { toCorrect: v.toCorrect, toTotal: v.toTotal, toScore: v.toScore, toMs: v.toMs, playedAt: v.playedAt?.toMillis?.() ?? Date.now() } : {}),
  createdAt: v.createdAt?.toMillis?.() ?? Date.now(),
});
/** Live list of challenges you sent or received in the last two weeks (newest first). Returns the unsubscribe function. */
export function watchChallenges(uid: string, onChange: (list: Challenge[]) => void): () => void {
  const stops: (() => void)[] = [];
  let alive = true;
  const lists: Record<'from' | 'to', Challenge[]> = { from: [], to: [] };
  const emit = () => {
    const now = Date.now();
    onChange([...lists.from, ...lists.to].filter((c) => now - c.createdAt < CHALLENGE_TTL).sort((a, b) => b.createdAt - a.createdAt));
  };
  void socialServices().then(({ db }) => {
    if (!alive) return;
    for (const field of ['from', 'to'] as const) {
      stops.push(onSnapshot(query(collection(db, 'challenges'), where(field, '==', uid)), (snap) => {
        lists[field] = snap.docs.map((d) => toChallenge(d.id, d.data()));
        emit();
      }, () => { lists[field] = []; emit(); }));
    }
  }).catch(() => onChange([]));
  return () => { alive = false; stops.forEach((s) => s()); };
}
export async function removeFriendship(id: string) {
  const { db } = await context();
  await deleteDoc(doc(db, 'friendships', id));
}
export interface SocialPerson {
  profile?: SocialProfile;
  stats?: SocialStats;
  detail?: SocialDetail;
  levels?: SocialLevels['levels'];
  /** Time (ms) of the best attempt per level, missing on older app versions. */
  levelTimes?: SocialLevels['times'];
  daily?: SocialDaily['days'];
  dailyTimes?: SocialDaily['times'];
  look?: Look;
  travel?: SocialTravel;
  /** Towns, only when the friend chose to share them. */
  cities?: SharedTown[];
}
export function useSocialData(uid?: string) {
  const [revision, setRevision] = useState(0);
  const [profile, setProfile] = useState<SocialProfile | null>(null);
  const [outgoing, setOutgoing] = useState<Friendship[]>([]);
  const [incoming, setIncoming] = useState<Friendship[]>([]);
  const [people, setPeople] = useState<Record<string, SocialPerson>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    const unsubs: (() => void)[] = [];
    setProfile(null);
    setOutgoing([]);
    setIncoming([]);
    setPeople({});
    setError(null);
    setLoading(!!uid);
    if (uid)
      socialServices()
        .then(({ db }) => {
          if (!alive) return;
          const fail = (e: { code: string }) => {
            if (alive) {
              setError(e.code);
              setLoading(false);
            }
          };
          unsubs.push(
            onSnapshot(
              doc(db, 'socialProfiles', uid),
              (snap) => {
                if (alive) {
                  setProfile(
                    snap.exists() ? (snap.data() as SocialProfile) : null,
                  );
                  setLoading(false);
                }
              },
              fail,
            ),
          );
          const watch = (field: 'from' | 'to', setter: typeof setOutgoing) =>
            onSnapshot(
              query(collection(db, 'friendships'), where(field, '==', uid)),
              (snap) => {
                if (alive)
                  setter(
                    snap.docs.map(
                      (d) => ({ ...d.data(), id: d.id }) as Friendship,
                    ),
                  );
              },
              fail,
            );
          unsubs.push(watch('from', setOutgoing), watch('to', setIncoming));
        })
        .catch((e) => {
          if (alive) {
            setError(e.code || e.message);
            setLoading(false);
          }
        });
    return () => {
      alive = false;
      unsubs.forEach((u) => u());
    };
  }, [uid, revision]);
  const requests = [...outgoing, ...incoming];
  const peerKey = JSON.stringify(
    requests.map((r) => [r.from === uid ? r.to : r.from, r.status]).sort(),
  );
  useEffect(() => {
    let alive = true;
    const unsubs: (() => void)[] = [];
    setPeople({});
    if (uid && profile?.active)
      socialServices()
        .then(({ db }) => {
          if (!alive) return;
          const peers = new Map<string, string>(JSON.parse(peerKey));
          const patch = (id: string, value: Partial<SocialPerson>) => {
            if (alive)
              setPeople((old) => ({ ...old, [id]: { ...old[id], ...value } }));
          };
          peers.forEach((status, id) => {
            let stopStats: (() => void) | null = null;
            let stopDetail: (() => void) | null = null;
            let stopLevels: (() => void) | null = null;
            let stopDaily: (() => void) | null = null;
            let stopLook: (() => void) | null = null;
            let stopTravel: (() => void) | null = null;
            unsubs.push(() => stopTravel?.());
            let stopTowns: (() => void) | null = null;
            unsubs.push(() => stopTowns?.());
            unsubs.push(() => stopLevels?.());
            unsubs.push(() => stopDaily?.());
            unsubs.push(() => stopLook?.());
            let watchingStats = false;
            unsubs.push(() => stopStats?.());
            unsubs.push(() => stopDetail?.());
            unsubs.push(
              onSnapshot(
                doc(db, 'socialProfiles', id),
                (snap) => {
                  const peer = snap.exists()
                    ? (snap.data() as SocialProfile)
                    : undefined;
                  patch(id, { profile: peer });
                  if (!peer?.active) {
                    stopStats?.();
                    stopStats = null;
                    stopDetail?.();
                    stopDetail = null;
                    stopLevels?.();
                    stopLevels = null;
                    stopDaily?.();
                    stopDaily = null;
                    stopLook?.();
                    stopLook = null;
                    stopTravel?.();
                    stopTravel = null;
                    stopTowns?.();
                    stopTowns = null;
                    watchingStats = false;
                    patch(id, { stats: undefined, detail: undefined, levels: undefined, levelTimes: undefined, daily: undefined, dailyTimes: undefined, look: undefined, travel: undefined, cities: undefined });
                  } else if (status === 'accepted' && !watchingStats) {
                    watchingStats = true;
                    stopStats = onSnapshot(
                      doc(db, 'socialProfiles', id, 'stats', 'current'),
                      (stat) =>
                        patch(id, {
                          stats: stat.exists()
                            ? (stat.data() as SocialStats)
                            : undefined,
                        }),
                      (e) => {
                        watchingStats = false;
                        patch(id, { stats: undefined });
                        if (alive && e.code !== 'permission-denied')
                          setError(e.code);
                      },
                    );
                    // Optional: missing for friends on older app versions or before the rules are published.
                    stopDetail = onSnapshot(
                      doc(db, 'socialProfiles', id, 'stats', 'detail'),
                      (stat) =>
                        patch(id, {
                          detail: stat.exists()
                            ? (stat.data() as SocialDetail)
                            : undefined,
                        }),
                      () => patch(id, { detail: undefined }),
                    );
                    stopLevels = onSnapshot(
                      doc(db, 'socialProfiles', id, 'stats', 'levels'),
                      (stat) => patch(id, { levels: stat.exists() ? (stat.data() as SocialLevels).levels : undefined, levelTimes: stat.exists() ? (stat.data() as SocialLevels).times : undefined }),
                      () => patch(id, { levels: undefined, levelTimes: undefined }),
                    );
                    stopDaily = onSnapshot(
                      doc(db, 'socialProfiles', id, 'stats', 'daily'),
                      (stat) => patch(id, { daily: stat.exists() ? (stat.data() as SocialDaily).days : undefined, dailyTimes: stat.exists() ? (stat.data() as SocialDaily).times : undefined }),
                      () => patch(id, { daily: undefined, dailyTimes: undefined }),
                    );
                    stopLook = onSnapshot(
                      doc(db, 'socialProfiles', id, 'stats', 'look'),
                      (stat) => patch(id, { look: stat.exists() ? (stat.data() as Look) : undefined }),
                      () => patch(id, { look: undefined }),
                    );
                    stopTravel = onSnapshot(
                      doc(db, 'socialProfiles', id, 'stats', 'travel'),
                      (stat) => patch(id, { travel: stat.exists() ? (stat.data() as SocialTravel) : undefined }),
                      () => patch(id, { travel: undefined }),
                    );
                    stopTowns = onSnapshot(
                      doc(db, 'socialProfiles', id, 'stats', 'cities'),
                      (stat) => patch(id, { cities: stat.exists() ? (stat.data() as { cities: SharedTown[] }).cities : undefined }),
                      () => patch(id, { cities: undefined }),
                    );
                  }
                },
                (e) => {
                  if (alive) setError(e.code);
                },
              ),
            );
          });
        })
        .catch((e) => {
          if (alive) setError(e.code || e.message);
        });
    return () => {
      alive = false;
      unsubs.forEach((u) => u());
    };
  }, [uid, profile?.active, peerKey]);
  return {
    profile,
    requests,
    people,
    error,
    loading,
    retry: () => setRevision((n) => n + 1),
  };
}
