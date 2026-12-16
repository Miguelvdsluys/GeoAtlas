/**
 * Reads Google Maps Timeline exports. Everything here runs on the device (in a Web Worker); nothing is sent anywhere.
 *
 * Supported formats:
 * - On-device Timeline export (Android "Tijdlijngegevens exporteren", Timeline.json): `semanticSegments`, `rawSignals`,
 *   `userLocationProfile`, coordinates as "52.3731°, 4.8922°".
 * - iPhone / older on-device export (location-history.json): an array of segments with `visit`, `activity` and
 *   `timelinePath`, coordinates as "geo:52.3731,4.8922".
 * - Google Takeout Semantic Location History (2024_MARCH.json): `timelineObjects` with `placeVisit` / `activitySegment`.
 * - Google Takeout Records.json: `locations` with `latitudeE7` / `longitudeE7` (read as a stream, see RecordsScanner,
 *   because it can be hundreds of MB).
 *
 * `userLocationProfile` (home, work) is skipped on purpose: it is not needed and is the most sensitive part.
 */

/** A point from the export. `visit` marks a stop at a place (not a point on a route). Time in ms since 1970, or null. */
export type Emit = (lat: number, lng: number, time: number | null, visit: boolean) => void;

export type TimelineFormat = 'device' | 'device-array' | 'semantic' | 'records' | 'photos' | 'unknown';

const valid = (lat: number, lng: number) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);

/**
 * "52.3731°, 4.8922°", "geo:52.3731,4.8922", "52.3731,4.8922" and, as some phones write it in their own language,
 * "52,3731°, 4,8922°" → [lat, lng].
 */
export function parseLatLng(v: unknown): [number, number] | null {
  if (typeof v !== 'string') return null;
  const deg = /(-?\d{1,3}(?:[.,]\d+)?)\s*°\s*[,;]?\s*(-?\d{1,3}(?:[.,]\d+)?)\s*°/.exec(v);
  const m = deg ?? /(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)/.exec(v.replace(/^geo:/, ''));
  if (!m) return null;
  const lat = Number(m[1].replace(',', '.')), lng = Number(m[2].replace(',', '.'));
  return valid(lat, lng) ? [lat, lng] : null;
}

function fromE7(lat: unknown, lng: unknown): [number, number] | null {
  const a = Number(lat) / 1e7, b = Number(lng) / 1e7;
  if (lat == null || lng == null || lat === '' || lng === '') return null;
  return valid(a, b) ? [a, b] : null;
}

function fromDeg(lat: unknown, lng: unknown): [number, number] | null {
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  return valid(lat, lng) ? [lat, lng] : null;
}

/** ISO string, ms or s as number or string → ms. */
export function parseTime(v: unknown): number | null {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return v > 1e11 ? v : v * 1000;
  if (typeof v !== 'string') return null;
  if (/^\d+$/.test(v)) { const n = Number(v); return n > 1e11 ? n : n * 1000; }
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : null;
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null);

export function detectFormat(json: unknown): TimelineFormat {
  const o = obj(json);
  if (o) {
    if (Array.isArray(o.semanticSegments) || Array.isArray(o.rawSignals)) return 'device';
    if (Array.isArray(o.timelineObjects)) return 'semantic';
    if (Array.isArray(o.locations)) return 'records';
    if (isPhotoMeta(o)) return 'photos';
    return 'unknown';
  }
  if (Array.isArray(json) && json.some((s) => { const x = obj(s); return !!x && ('visit' in x || 'activity' in x || 'timelinePath' in x); })) return 'device-array';
  return 'unknown';
}

/** A Google Photos sidecar from Takeout (IMG_1234.jpg.json / .supplemental-metadata.json). */
const isPhotoMeta = (o: Obj) => !!(obj(o.geoData) || obj(o.geoDataExif)) && !!(obj(o.photoTakenTime) || obj(o.creationTime));

/**
 * Where and when a photo was taken. Only the place (geoData, else the camera's own geoDataExif) and the time are
 * used; title, description, people, album and link are ignored. A photo counts as a stop: you were there.
 */
function photoPoint(o: Obj, emit: Emit) {
  const g = obj(o.geoData), x = obj(o.geoDataExif);
  const ll = (g && fromDeg(g.latitude, g.longitude)) ?? (x && fromDeg(x.latitude, x.longitude));
  if (ll) emit(ll[0], ll[1], parseTime(obj(o.photoTakenTime)?.timestamp) ?? parseTime(obj(o.creationTime)?.timestamp), true);
}

/** Left out on purpose: home/work (userLocationProfile), Wi-Fi scans and the alternative guesses of a visit. */
const SKIP = new Set(['userLocationProfile', 'frequentPlaces', 'wifiScan', 'otherCandidateLocations', 'candidates']);
const VISIT_KEYS = new Set(['visit', 'placeVisit', 'childVisits']);
const MOVE_KEYS = new Set(['activity', 'activitySegment', 'timelinePath', 'waypointPath', 'simplifiedRawPath', 'transitPath']);
const START_KEYS = ['startTime', 'startTimestamp', 'startTimestampMs', 'time', 'timestamp', 'timestampMs'];
const END_KEYS = ['endTime', 'endTimestamp', 'endTimestampMs'];
const firstTime = (o: Obj | null, keys: string[]) => { if (o) for (const k of keys) { const t = parseTime(o[k]); if (t != null) return t; } return null; };

interface Ctx { t0: number | null; t1: number | null; visit: boolean }

/**
 * Walks any Timeline JSON and emits every coordinate in it, with the time of the nearest enclosing segment. This copes
 * with the formats above and with variants Google introduces later (other nesting, other key names, coordinates as
 * text in the phone's language), as long as coordinates look like coordinates.
 */
function walk(node: unknown, ctx: Ctx, emit: Emit, key: string, depth: number) {
  if (depth > 40) return;
  if (Array.isArray(node)) { for (const x of node) walk(x, ctx, emit, key, depth + 1); return; }
  const o = obj(node);
  if (!o) return;
  if (isPhotoMeta(o)) { photoPoint(o, emit); return; }
  const dur = obj(o.duration);
  let t0 = firstTime(o, START_KEYS) ?? firstTime(dur, START_KEYS);
  const t1 = firstTime(o, END_KEYS) ?? firstTime(dur, END_KEYS);
  if (t0 == null && ctx.t0 != null && o.durationMinutesOffsetFromStartTime != null) t0 = ctx.t0 + Number(o.durationMinutesOffsetFromStartTime) * 60_000;
  // a nested point with its own time (a point on a route) is a single moment; a segment keeps its start and end
  const here: Ctx = { t0: t0 ?? ctx.t0, t1: t0 != null ? t1 : t1 ?? ctx.t1, visit: VISIT_KEYS.has(key) ? true : MOVE_KEYS.has(key) ? false : ctx.visit };
  const out = (ll: [number, number] | null, end = false) => {
    if (!ll) return;
    if (end) { emit(ll[0], ll[1], here.t1 ?? here.t0, here.visit); return; }
    emit(ll[0], ll[1], here.t0, here.visit);
    if (here.visit && here.t1 != null && here.t1 !== here.t0) emit(ll[0], ll[1], here.t1, true);
  };
  const isEnd = key === 'end' || key === 'endLocation';
  out(fromE7(o.latitudeE7, o.longitudeE7) ?? fromE7(o.latE7, o.lngE7) ?? fromDeg(o.lat, o.lng) ?? fromDeg(o.latitude, o.longitude), isEnd);
  for (const [k, v] of Object.entries(o)) {
    if (SKIP.has(k)) continue;
    if (typeof v === 'string') {
      if (/lat.?lng|point|location|position|coordinates/i.test(k)) out(parseLatLng(v), isEnd || k === 'end');
    } else if (v && typeof v === 'object') walk(v, here, emit, k, depth + 1);
  }
}

/** Walks a parsed export and emits its points. Returns the format ('unknown' with points: an unrecognised variant). */
export function readTimelineJson(json: unknown, emit: Emit): TimelineFormat {
  walk(json, { t0: null, t1: null, visit: false }, emit, '', 0);
  return detectFormat(json);
}

/**
 * Streaming reader for Records.json, which can be far too large for JSON.parse on a phone. Feed it the text in pieces;
 * it picks out latitudeE7 / longitudeE7 / timestamp per location without building the whole document.
 */
export class RecordsScanner {
  private rest = '';
  private lat: number | null = null;
  private lng: number | null = null;
  private time: number | null = null;
  constructor(private emit: Emit) {}
  private static RE = /"(latitudeE7|longitudeE7|timestampMs|timestamp)"\s*:\s*(-?\d+|"[^"]*")/g;
  private flush() {
    if (this.lat != null && this.lng != null) {
      const ll = fromE7(this.lat, this.lng);
      if (ll) this.emit(ll[0], ll[1], this.time, false);
    }
    this.lat = this.lng = this.time = null;
  }
  push(text: string, final = false) {
    const s = this.rest + text;
    // keep the tail after the last complete key/value, so a token split over two pieces is not lost
    const cut = final ? Infinity : Math.max(0, s.length - 200);
    let last = 0;
    RecordsScanner.RE.lastIndex = 0;
    for (let m = RecordsScanner.RE.exec(s); m; m = RecordsScanner.RE.exec(s)) {
      if (m.index >= cut) break;
      last = RecordsScanner.RE.lastIndex;
      const v = m[2].startsWith('"') ? m[2].slice(1, -1) : m[2];
      if (m[1] === 'latitudeE7') { this.flush(); this.lat = Number(v); }
      else if (m[1] === 'longitudeE7') this.lng = Number(v);
      // nested activity entries also have a timestampMs: keep the first time of each location
      else if (this.time == null) this.time = parseTime(v);
    }
    this.rest = s.slice(last);
  }
  end() {
    this.push('', true);
    this.flush();
    this.rest = '';
  }
}
