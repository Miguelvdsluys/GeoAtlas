import type { TKey } from '@/i18n';

export function syncErrorKey(code: string): TKey {
  switch (code.replace('firestore/', '')) {
    case 'permission-denied': return 'syncErr.permission';
    case 'unauthenticated': return 'syncErr.auth';
    case 'unavailable':
    case 'deadline-exceeded': return 'syncErr.network';
    case 'not-found':
    case 'failed-precondition': return 'syncErr.database';
    default: return 'syncErr.other';
  }
}
