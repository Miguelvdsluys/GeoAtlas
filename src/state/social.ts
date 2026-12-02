import { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { firebaseServices, useAuth } from '@/state/auth';
import { progressSnapshot } from '@/state/progress';
import {
  parseFriendCode,
  socialStats,
  type Friendship,
  type SocialProfile,
  type SocialStats,
} from '@/lib/social';

import { socialDatabase } from '@/state/socialFirebase';
import { isNative } from '@/lib/native';

async function socialServices() {
  const services = await firebaseServices();
  return { ...services, db: socialDatabase(services.app, isNative) };
}

async function context() {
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
}
export async function stopSharing() {
  const { db, uid } = await context();
  const batch = writeBatch(db);
  batch.update(doc(db, 'socialProfiles', uid), {
    active: false,
    updatedAt: serverTimestamp(),
  });
  batch.delete(doc(db, 'socialProfiles', uid, 'stats', 'current'));
  await batch.commit();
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
export async function removeFriendship(id: string) {
  const { db } = await context();
  await deleteDoc(doc(db, 'friendships', id));
}
export interface SocialPerson {
  profile?: SocialProfile;
  stats?: SocialStats;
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
            let watchingStats = false;
            unsubs.push(() => stopStats?.());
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
                    watchingStats = false;
                    patch(id, { stats: undefined });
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
