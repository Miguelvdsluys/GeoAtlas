/**
 * World puzzle: a blank map of one continent where you drag every country (as a puzzle piece) to its place.
 * A piece snaps into place when you drop it close enough to where it belongs; otherwise it goes back to the tray
 * and counts as a mistake. The best time per continent (and per variant: with or without names) is a record.
 */
import { geoAzimuthalEqualArea, type GeoProjection } from 'd3-geo';
import type { AtlasData, Country } from '@/data/types';
import { fame } from '@/lib/quiz/engine';
import { shuffle, type RNG } from '@/lib/random';

export type PuzzleRegion = 'europe' | 'africa' | 'asia' | 'north-america' | 'south-america' | 'oceania';
export const PUZZLE_REGIONS: PuzzleRegion[] = ['europe', 'south-america', 'africa', 'north-america', 'asia', 'oceania'];

/** The part of the world every puzzle shows: [west, south, east, north] in degrees. */
export const PUZZLE_FRAME: Record<PuzzleRegion, [number, number, number, number]> = {
  europe: [-25, 34, 60, 71],
  africa: [-19, -36, 52, 38],
  asia: [25, -11, 148, 56],
  'north-america': [-168, 7, -52, 72],
  'south-america': [-82, -56, -34, 13],
  oceania: [112, -48, 180, 0],
};

/** Countries smaller than this (km²) are too small to drag on a phone and are left out. */
export const MIN_PIECE_AREA = 2000;

export function puzzlePieces(atlas: AtlasData, region: PuzzleRegion): Country[] {
  return atlas.playable
    .filter((c) => c.continent === region && (c.area ?? 0) >= MIN_PIECE_AREA && atlas.shapeById.has(c.id))
    .sort((a, b) => a.id.localeCompare(b.id));
}

/** Order of the pieces in the tray: well-known countries first (shuffled in small groups), the rest after them. */
export function pieceOrder(pieces: Country[], rng: RNG): Country[] {
  const sorted = pieces.slice().sort((a, b) => fame(b) - fame(a) || a.id.localeCompare(b.id));
  const out: Country[] = [];
  for (let i = 0; i < sorted.length; i += 6) out.push(...shuffle(sorted.slice(i, i + 6), rng));
  return out;
}

/** An equal-area projection centred on the region that fits its frame into a width × height box. */
export function puzzleProjection(region: PuzzleRegion, width: number, height: number, pad = 8): GeoProjection {
  const [w, s, e, n] = PUZZLE_FRAME[region];
  const cx = (w + e) / 2, cy = (s + n) / 2;
  const outline = {
    type: 'MultiPoint' as const,
    coordinates: [[w, s], [e, s], [e, n], [w, n], [cx, s], [cx, n], [w, cy], [e, cy]],
  };
  return geoAzimuthalEqualArea().rotate([-cx, -cy]).fitExtent([[pad, pad], [width - pad, height - pad]], outline);
}

/** Width/height ratio of the map for a region. */
export const PUZZLE_ASPECT: Record<PuzzleRegion, number> = {
  europe: 1.25, africa: 0.95, asia: 1.35, 'north-america': 1.1, 'south-america': 0.75, oceania: 1.3,
};

/**
 * How far (in map units) a piece may be dropped from its place and still snap: a share of the piece's size, but
 * never less than a fingertip (22 px on screen) and never more than 90 px. `pxPerUnit` is the current screen scale.
 */
export function snapTolerance(pieceW: number, pieceH: number, pxPerUnit = 1): number {
  const size = Math.sqrt(Math.max(0, pieceW * pieceH));
  return Math.max(22 / pxPerUnit, Math.min(90 / pxPerUnit, size * 0.3));
}

/**
 * The point of a piece that follows the finger and must land on its place: the middle of the part of the piece
 * that lies on the board (Russia's centroid, for example, is far east of the Europe board).
 */
export function pieceAnchor(b: [[number, number], [number, number]], width: number, height: number): [number, number] {
  const [[x0, y0], [x1, y1]] = b;
  const cx0 = Math.max(0, Math.min(width, x0)), cx1 = Math.max(0, Math.min(width, x1));
  const cy0 = Math.max(0, Math.min(height, y0)), cy1 = Math.max(0, Math.min(height, y1));
  return [(cx0 + cx1) / 2, (cy0 + cy1) / 2];
}

export const isSnap = (dx: number, dy: number, tol: number) => Math.hypot(dx, dy) <= tol;

/** Stars for a finished puzzle: 3 with at most 10% mistakes, 2 with at most 30%, otherwise 1. */
export function puzzleStars(pieces: number, mistakes: number): number {
  if (pieces <= 0) return 0;
  const r = mistakes / pieces;
  return r <= 0.1 ? 3 : r <= 0.3 ? 2 : 1;
}

/** XP for a finished puzzle: 4 per piece plus 15 per star; the harder variant without names gets 50% more. */
export function puzzleXp(pieces: number, mistakes: number, names: boolean): number {
  const base = pieces * 4 + puzzleStars(pieces, mistakes) * 15;
  return Math.round(names ? base : base * 1.5);
}

export const puzzleRecordKey = (region: PuzzleRegion, names: boolean) => `puzzle:${region}:${names ? 'names' : 'shapes'}`;
