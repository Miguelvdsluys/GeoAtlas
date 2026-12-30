/**
 * "Waar is deze foto?": you see a photo of a landscape, city or landmark and pin on the map where it was taken. The
 * closer, the more points; a pin in the right country always counts as correct.
 */
import { geoContains } from 'd3-geo';
import type { AtlasData } from '@/data/types';
import { PHOTO_SPOTS, type PhotoSpot, type SpotKind } from '@/data/photoSpots';
import { countryPhotoOf, localPhoto } from '@/lib/photos';
import type { Difficulty } from '@/lib/xp';
import type { QuizConfig } from '@/lib/quiz/types';
import { levelById } from '@/lib/levels';

/** Within this distance a pin earns full marks. */
export const PHOTO_BULLSEYE_KM = 50;
/** Within this distance a pin counts as correct, also outside the country. */
export const PHOTO_CORRECT_KM = 500;
/** The least a correct pin earns. */
export const PHOTO_CORRECT = 0.7;
// chosen so that the score is exactly PHOTO_CORRECT at PHOTO_CORRECT_KM
const FALLOFF = (PHOTO_CORRECT_KM - PHOTO_BULLSEYE_KM) / -Math.log(PHOTO_CORRECT);

/** Score 0..1 for a pin at `km` from the spot. */
export function photoScore(km: number, rightCountry: boolean): number {
  if (km <= PHOTO_BULLSEYE_KM) return 1;
  const s = Math.round(Math.exp(-(km - PHOTO_BULLSEYE_KM) / FALLOFF) * 1000) / 1000;
  // next to nothing is simply wrong, not "partly right (0%)"
  return rightCountry ? Math.max(PHOTO_CORRECT, s) : s < 0.05 ? 0 : s;
}

/** Whether a pin lies in the country of the spot. */
export function inCountry(atlas: AtlasData, id: string, point: [number, number]): boolean {
  const shape = atlas.shapeById.get(id);
  return !!shape && geoContains(shape, point);
}

/** The photo of a spot: its file on our own hosting and the page to credit; null when it is not there. */
export function spotPhoto(spot: Pick<PhotoSpot, 'wiki' | 'country'>): { file: string; page: string } | null {
  if (spot.wiki) return localPhoto(spot.wiki);
  const p = spot.country ? countryPhotoOf(spot.country) : null;
  return p && { file: p.file, page: p.page };
}

/** How well-known the photos are per difficulty when you play freely (levels have their own range, see PHOTO_LADDER). */
const FAME: Record<Difficulty, [number, number]> = { beginner: [1, 1], medium: [1, 2], advanced: [2, 4], expert: [3, 5], adaptive: [1, 4] };
export const fameRange = (cfg: Pick<QuizConfig, 'level' | 'difficulty'>): [number, number] => levelById(cfg.level)?.fame ?? FAME[cfg.difficulty];

const THEMES: Record<string, SpotKind | undefined> = { nature: 'nature', cities: 'city', landmark: 'landmark' };
/** All spots of a theme ('mixed' = every kind) that have a photo. */
export const spotsOf = (variant: string): PhotoSpot[] => PHOTO_SPOTS.filter((s) => (!THEMES[variant] || THEMES[variant] === s.kind) && spotPhoto(s));
