/**
 * Google Play Games achievements (android/.../PlayGamesPlugin.java). Badges earned in GeoAtlas are also unlocked
 * in Play Games; badges earned before Play Games was linked are sent the first time the player is signed in.
 * Does nothing on the web, on iOS and in app builds without the plugin.
 */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { PLAY_GAMES_IDS } from './playGamesIds';

interface PlayGamesPlugin {
  isAuthenticated(): Promise<{ authenticated: boolean }>;
  signIn(): Promise<{ authenticated: boolean }>;
  unlock(o: { id: string }): Promise<void>;
  showAchievements(): Promise<void>;
}
const PlayGames = registerPlugin<PlayGamesPlugin>('PlayGames');
const KEY = 'geoatlas:playGamesReported';

export const playGamesAvailable = () => Capacitor.getPlatform() === 'android' && Capacitor.isPluginAvailable('PlayGames');

function reported(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(KEY) || '[]') as string[]); } catch { return new Set(); }
}
function saveReported(s: Set<string>) {
  try { localStorage.setItem(KEY, JSON.stringify([...s])); } catch { /* storage full or blocked: report again next time */ }
}

/** Badge ids that still have to be sent to Play Games. */
export function pendingBadges(earned: string[], done: Set<string>): string[] {
  return earned.filter((id) => PLAY_GAMES_IDS[id] && !done.has(id));
}

let busy: Promise<void> | null = null;
/** Sends every earned badge that Play Games does not have yet. Safe to call often. */
export function syncPlayGames(earned: string[]): Promise<void> {
  if (!playGamesAvailable()) return Promise.resolve();
  const run = async () => {
    const done = reported();
    const todo = pendingBadges(earned, done);
    if (!todo.length) return;
    const { authenticated } = await PlayGames.isAuthenticated();
    if (!authenticated) return; // try again later; nothing is marked as sent
    for (const id of todo) {
      await PlayGames.unlock({ id: PLAY_GAMES_IDS[id] });
      done.add(id);
    }
    saveReported(done);
  };
  busy = (busy ?? Promise.resolve()).then(run, run).catch(() => {});
  return busy;
}

/** Opens the Play Games achievements screen; signs in first if needed. Returns false when that is not possible. */
export async function openPlayGamesAchievements(): Promise<boolean> {
  if (!playGamesAvailable()) return false;
  try {
    let { authenticated } = await PlayGames.isAuthenticated();
    if (!authenticated) ({ authenticated } = await PlayGames.signIn());
    if (!authenticated) return false;
    await PlayGames.showAchievements();
    return true;
  } catch {
    return false;
  }
}
