import type { FirebaseApp } from 'firebase/app';
import { initializeFirestore, type Firestore } from 'firebase/firestore';

// Private progress uses firestore/lite for REST-only sync on Android. Realtime
// friends need their own full-SDK instance: a Lite instance is not compatible
// with full-SDK doc(), query(), writeBatch() or onSnapshot().
const databases = new WeakMap<FirebaseApp, Firestore>();
export function socialDatabase(app: FirebaseApp, native = false): Firestore {
  let db = databases.get(app);
  if (!db) {
    db = initializeFirestore(app, native ? { experimentalForceLongPolling: true } : {});
    databases.set(app, db);
  }
  return db;
}
