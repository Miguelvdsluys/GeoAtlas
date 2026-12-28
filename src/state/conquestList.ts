import { create } from 'zustand';
import type { ConquestGame } from '@/lib/conquest';

/**
 * Your games of "Verover de wereld". Filled by one live query in the app shell (ConquestSync), so the invitation banner,
 * the cards and the page share it. Kept apart from state/conquest, which needs the (large) Firebase library.
 */
interface ConquestList {
  /** 'unavailable': the server refused, e.g. because the Firestore rules for this game are not published yet */
  status: 'idle' | 'loading' | 'ready' | 'unavailable';
  games: ConquestGame[];
}
export const useConquestList = create<ConquestList>(() => ({ status: 'idle', games: [] }));
