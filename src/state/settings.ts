import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Lang } from '@/data/types';

export type ThemePref = 'system' | 'light' | 'dark';
export type MotionPref = 'system' | 'reduce' | 'full';
export type ProjectionId = 'naturalEarth' | 'equalEarth' | 'mercator' | 'robinson' | 'winkel3' | 'mollweide' | 'equirectangular' | 'orthographic';

export interface SettingsState {
  lang: Lang;
  theme: ThemePref;
  motion: MotionPref;
  sound: boolean;
  projection: ProjectionId;
  showLabels: boolean;
  showCapitals: boolean;
  sidebarCollapsed: boolean;
  weeklyGoalXp: number;
  /** App only: an afternoon notification when the daily challenge is still open. */
  dailyReminder: boolean;
  set: (p: Partial<Omit<SettingsState, 'set'>>) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      lang: 'nl',
      theme: 'system',
      motion: 'system',
      sound: true,
      projection: 'naturalEarth',
      showLabels: true,
      showCapitals: false,
      sidebarCollapsed: false,
      weeklyGoalXp: 750,
      dailyReminder: true,
      set: (p) => set(p),
    }),
    { name: 'geoatlas-settings', version: 1 },
  ),
);

export function prefersReducedMotion(pref: MotionPref): boolean {
  if (pref === 'reduce') return true;
  if (pref === 'full') return false;
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}
export function useReducedMotion(): boolean {
  const m = useSettings((s) => s.motion);
  return prefersReducedMotion(m);
}
