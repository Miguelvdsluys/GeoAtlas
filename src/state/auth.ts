import { create } from 'zustand';
import type { FirebaseApp } from 'firebase/app';
import type { Auth, User } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore/lite';
import { compactForSync, mergeProgress, progressSnapshot, useProgress, type ProgressData } from './progress';
import { useSettings } from './settings';
import { isNative, nativeGoogleAvailable } from '@/lib/native';

const env = import.meta.env;
export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: env.VITE_FIREBASE_APP_ID as string | undefined,
};
export const cloudEnabled = !!(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);

interface FB { app: FirebaseApp; auth: Auth; db: Firestore }
let fbPromise: Promise<FB> | null = null;
async function fb(): Promise<FB> {
  if (!cloudEnabled) throw new Error('cloud-disabled');
  if (!fbPromise) {
    fbPromise = (async () => {
      const [{ initializeApp }, authMod, { getFirestore }] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore/lite')]);
      const app = initializeApp(firebaseConfig as Record<string, string>);
      // In the native app WebView the default persistence detection can hang; use IndexedDB explicitly.
      const auth = isNative ? authMod.initializeAuth(app, { persistence: authMod.indexedDBLocalPersistence }) : authMod.getAuth(app);
      return { app, auth, db: getFirestore(app) };
    })();
  }
  // a failed start (no connection) must not block every later attempt until the app restarts
  fbPromise.catch(() => { fbPromise = null; });
  return fbPromise;
}

export { fb as firebaseServices };

export interface AuthUser { uid: string; email: string | null; name: string | null; photo: string | null; password: boolean }
interface AuthState {
  user: AuthUser | null;
  status: 'idle' | 'loading' | 'ready';
  sync: 'off' | 'syncing' | 'synced' | 'error';
  lastSync: number | null;
  error: string | null;
  init: () => void;
  signUp: (email: string, password: string, name: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signInGoogle: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  syncNow: () => Promise<void>;
  updateName: (name: string) => Promise<void>;
  /** Permanently deletes the account and all its cloud data (asks to confirm the sign-in first). */
  deleteAccount: (o: { password?: string; wipeLocal: boolean }) => Promise<void>;
}

const toUser = (u: User): AuthUser => ({ uid: u.uid, email: u.email, name: u.displayName, photo: u.photoURL, password: u.providerData.some((p) => p.providerId === 'password') });
function errCode(e: unknown): string {
  const code = (e as { code?: string })?.code ?? (e as Error)?.message ?? 'unknown';
  return code.replace('auth/', '');
}

let pushTimer: ReturnType<typeof setTimeout> | null = null;
/** The progress text this device last wrote to (or read from) the cloud, per account. */
let lastCloud: { uid: string; progress: string } | null = null;

/**
 * Which account the local progress belongs to. Guest progress has no owner and is merged into the account that
 * signs in; an account's progress is cleared on sign-out, so the next account on this device does not take it over.
 */
const OWNER_KEY = 'geoatlas-progress-owner';
/** Progress of an account that could not be saved before someone else signed in; merged when it signs in again. */
const pendingKey = (uid: string) => `geoatlas-progress-pending-${uid}`;
function store(): Storage | null {
  try { return localStorage; } catch { return null; }
}
function storeSet(key: string, value: string | null) {
  try {
    if (value === null) store()?.removeItem(key);
    else store()?.setItem(key, value);
  } catch { /* storage full or blocked: only the guard against mixing accounts is lost */ }
}
let unsubProgress: (() => void) | null = null;
function stopAutosave() { unsubProgress?.(); unsubProgress = null; }

/** Settings that travel with the account. */
function syncedSettings() {
  const { lang, theme, motion, sound, projection, showLabels, showCapitals, weeklyGoalXp } = useSettings.getState();
  return { lang, theme, motion, sound, projection, showLabels, showCapitals, weeklyGoalXp };
}
/** Set while a changed setting is not in the cloud yet: the older cloud settings must not undo it on the next start. */
const SETTINGS_KEY = 'geoatlas-settings-unsaved';
let applyingCloudSettings = false;

/** Saves shortly after the last change. */
function schedulePush() {
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => { pushTimer = null; void push(); }, 4000);
}
let listening = false;
/** Saves right away when the app goes to the background, and tries again when it comes back after a failed sync. */
function listenForPauses() {
  if (listening || typeof document === 'undefined') return;
  listening = true;
  const retry = () => { if (useAuth.getState().user && useAuth.getState().sync === 'error') void useAuth.getState().syncNow(); };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') { retry(); return; }
    if (!pushTimer) return;
    clearTimeout(pushTimer);
    pushTimer = null;
    void push();
  });
  window.addEventListener('online', retry);
}

export const useAuth = create<AuthState>((set, get) => ({
  user: null, status: 'idle', sync: 'off', lastSync: null, error: null,
  init: () => {
    if (get().status !== 'idle') return; // already initialising or initialised
    if (!cloudEnabled) { set({ status: 'ready' }); return; }
    set({ status: 'loading' });
    fb().then(async ({ auth }) => {
      const { onAuthStateChanged } = await import('firebase/auth');
      onAuthStateChanged(auth, async (u) => {
        set({ user: u ? toUser(u) : null, status: 'ready' });
        stopAutosave();
        if (u) {
          await get().syncNow();
          if (get().user?.uid !== u.uid) return; // signed out (or switched) while syncing
          // auto-save: debounce pushes after local changes
          stopAutosave();
          const offProgress = useProgress.subscribe(schedulePush);
          let known = JSON.stringify(syncedSettings());
          const offSettings = useSettings.subscribe(() => {
            const now = JSON.stringify(syncedSettings());
            if (now === known) return;
            known = now;
            if (applyingCloudSettings) return;
            storeSet(SETTINGS_KEY, u.uid);
            schedulePush();
          });
          unsubProgress = () => { offProgress(); offSettings(); };
          listenForPauses();
        } else set({ sync: 'off' });
      });
    }).catch((e) => set({ status: 'ready', error: errCode(e) }));
  },
  signUp: async (email, password, name) => {
    set({ error: null });
    try {
      const { auth } = await fb();
      const { createUserWithEmailAndPassword, updateProfile } = await import('firebase/auth');
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      if (name) await updateProfile(cred.user, { displayName: name });
      set({ user: toUser(cred.user) });
    } catch (e) { set({ error: errCode(e) }); throw e; }
  },
  signIn: async (email, password) => {
    set({ error: null });
    try {
      const { auth } = await fb();
      const { signInWithEmailAndPassword } = await import('firebase/auth');
      await signInWithEmailAndPassword(auth, email, password);
    } catch (e) { set({ error: errCode(e) }); throw e; }
  },
  signInGoogle: async () => {
    set({ error: null });
    try {
      const { auth } = await fb();
      const { GoogleAuthProvider, signInWithPopup, signInWithCredential } = await import('firebase/auth');
      if (isNative) {
        // Pop-ups are blocked inside the app WebView: use the native Google account picker,
        // then hand the Google ID token to the Firebase JS SDK.
        if (!nativeGoogleAvailable) throw Object.assign(new Error('google-unavailable'), { code: 'google-unavailable' });
        const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
        const res = await FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true });
        const idToken = res.credential?.idToken;
        if (!idToken) throw Object.assign(new Error('no-id-token'), { code: 'popup-closed-by-user' });
        await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
      } else {
        await signInWithPopup(auth, new GoogleAuthProvider());
      }
    } catch (e) { set({ error: errCode(e) }); throw e; }
  },
  resetPassword: async (email) => {
    const { auth } = await fb();
    const { sendPasswordResetEmail } = await import('firebase/auth');
    await sendPasswordResetEmail(auth, email);
  },
  signOut: async () => {
    const { auth } = await fb();
    const { signOut } = await import('firebase/auth');
    const saved = await push();
    await signOut(auth);
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = null;
    // The progress is safe in the cloud: clear it here so the next account on this device starts with its own.
    // If saving failed it stays (still marked as this account's) and is set aside when someone else signs in.
    if (saved) {
      useProgress.getState().reset();
      useProgress.setState({ updatedAt: 0 }); // an empty start is never "newer" than the account that signs in next
      storeSet(OWNER_KEY, null);
    }
    if (nativeGoogleAvailable) {
      try { const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication'); await FirebaseAuthentication.signOut(); } catch { /* not signed in natively */ }
    }
  },
  updateName: async (name) => {
    const { auth } = await fb();
    const { updateProfile } = await import('firebase/auth');
    if (auth.currentUser) { await updateProfile(auth.currentUser, { displayName: name }); set({ user: toUser(auth.currentUser) }); }
  },
  deleteAccount: async ({ password, wipeLocal }) => {
    set({ error: null });
    try {
      const { auth, db } = await fb();
      const user = auth.currentUser;
      if (!user) throw Object.assign(new Error('no-user'), { code: 'no-current-user' });
      const authMod = await import('firebase/auth');
      // Deleting an account needs a recent sign-in: confirm it first, so nothing is removed if that fails.
      if (user.providerData.some((p) => p.providerId === 'password')) {
        await authMod.reauthenticateWithCredential(user, authMod.EmailAuthProvider.credential(user.email ?? '', password ?? ''));
      } else if (isNative) {
        if (!nativeGoogleAvailable) throw Object.assign(new Error('google-unavailable'), { code: 'google-unavailable' });
        const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
        const res = await FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true });
        const idToken = res.credential?.idToken;
        if (!idToken) throw Object.assign(new Error('no-id-token'), { code: 'popup-closed-by-user' });
        await authMod.reauthenticateWithCredential(user, authMod.GoogleAuthProvider.credential(idToken));
      } else {
        await authMod.reauthenticateWithPopup(user, new authMod.GoogleAuthProvider());
      }
      // Stop saving, then remove the friend data, the progress document and finally the account itself.
      stopAutosave();
      if (pushTimer) clearTimeout(pushTimer);
      pushTimer = null;
      await (await import('./social')).deleteSocialData();
      const { doc, deleteDoc } = await import('firebase/firestore/lite');
      await deleteDoc(doc(db, 'users', user.uid));
      await authMod.deleteUser(user);
      if (nativeGoogleAvailable) {
        try { const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication'); await FirebaseAuthentication.signOut(); } catch { /* not signed in natively */ }
      }
      if (wipeLocal) useProgress.getState().reset();
      storeSet(OWNER_KEY, null); // kept progress is now guest progress
      set({ user: null, sync: 'off', lastSync: null });
    } catch (e) { set({ error: errCode(e) }); throw e; }
  },
  /** Pull remote progress, merge with local (guest progress is kept), then push the merged result. */
  syncNow: async () => {
    const u = get().user;
    if (!u) return;
    set({ sync: 'syncing', error: null });
    try {
      const owner = store()?.getItem(OWNER_KEY);
      if (owner && owner !== u.uid) {
        // left behind by another account that could not save it: keep it for that account, not this one
        storeSet(pendingKey(owner), JSON.stringify(progressSnapshot()));
        useProgress.getState().reset();
      }
      const pending = store()?.getItem(pendingKey(u.uid));
      if (pending) useProgress.getState().replace(mergeProgress(progressSnapshot(), JSON.parse(pending) as ProgressData));
      storeSet(OWNER_KEY, u.uid);
      const { db } = await fb();
      const { doc, getDoc } = await import('firebase/firestore/lite');
      const snap = await getDoc(doc(db, 'users', u.uid));
      if (snap.exists()) {
        const data = snap.data() as { progress?: string; settings?: Record<string, unknown> };
        if (data.progress) {
          const remote = JSON.parse(data.progress) as ProgressData;
          useProgress.getState().replace(mergeProgress(progressSnapshot(), remote));
          lastCloud = { uid: u.uid, progress: data.progress };
        }
        if (data.settings && store()?.getItem(SETTINGS_KEY) !== u.uid) {
          applyingCloudSettings = true;
          try { useSettings.getState().set(data.settings as never); } finally { applyingCloudSettings = false; }
        }
      }
      if (await push() && pending) storeSet(pendingKey(u.uid), null);
    } catch (e) { set({ sync: 'error', error: errCode(e) }); }
  },
}));

/** Saves the progress to the cloud; true when it was saved. */
async function push(): Promise<boolean> {
  const u = useAuth.getState().user;
  if (!u) return false;
  try {
    useAuth.setState({ sync: 'syncing' });
    const { db } = await fb();
    const { doc, runTransaction, serverTimestamp } = await import('firebase/firestore/lite');
    const settings = syncedSettings();
    const ref = doc(db, 'users', u.uid);
    let fromCloud: ProgressData | null = null;
    let progress = '';
    await runTransaction(db, async (tx) => {
      // Another device may have saved since we last synced: merge its progress instead of overwriting it.
      const remote = (await tx.get(ref)).data()?.progress as string | undefined;
      const local = progressSnapshot();
      const changed = !!remote && (lastCloud?.uid !== u.uid || lastCloud.progress !== remote);
      fromCloud = changed ? (JSON.parse(remote) as ProgressData) : null;
      // stored as a JSON string to stay well within Firestore's field/nesting limits
      progress = compactForSync(fromCloud ? mergeProgress(local, fromCloud) : local);
      tx.set(ref, {
        progress,
        settings,
        updatedAt: serverTimestamp(), email: u.email ?? null,
      });
    });
    lastCloud = { uid: u.uid, progress };
    if (JSON.stringify(settings) === JSON.stringify(syncedSettings())) storeSet(SETTINGS_KEY, null);
    // merge with the current local state: answers given while saving are kept too
    if (fromCloud) useProgress.getState().replace(mergeProgress(progressSnapshot(), fromCloud));
    useAuth.setState({ sync: 'synced', lastSync: Date.now(), error: null });
    // Social sharing is opt-in and must never prevent private progress syncing.
    void import('./social').then(m => m.publishSocialStats()).catch(() => {});
    return true;
  } catch (e) { useAuth.setState({ sync: 'error', error: errCode(e) }); return false; }
}
