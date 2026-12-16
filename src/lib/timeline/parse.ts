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

export type TimelineFormat = 'device' | 'device-array' | 'semantic' | 'records' | 'unknown';

const valid = (lat: number, lng: number) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);

/** "52.3731°, 4.8922°", "geo:52.3731,4.8922" or "52.3731,4.8922" → [lat, lng]. */
export function parseLatLng(v: unknown): [number, number] | null {
  if (typeof v !== 'string') return null;
  const m = /(-?\d+(?:\.\d+)?)\s*°?\s*,\s*(-?\d+(?:\.\d+)?)/.exec(v.replace(/^geo:/, ''));
  if (!m) return null;
  const lat = Number(m[1]), lng = Number(m[2]);
  return valid(lat, lng) ? [lat, lng] : null;
}

function fromE7(lat: unknown, lng: unknown): [number, number] | null {
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  const a = lat / 1e7, b = lng / 1e7;
  return valid(a, b) ? [a, b] : null;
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
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

export function detectFormat(json: unknown): TimelineFormat {
  const o = obj(json);
  if (o) {
    if (Array.isArray(o.semanticSegments) || Array.isArray(o.rawSignals)) return 'device';
    if (Array.isArray(o.timelineObjects)) return 'semantic';
    if (Array.isArray(o.locations)) return 'records';
    return 'unknown';
  }
  if (Array.isArray(json) && json.some((s) => { const x = obj(s); return !!x && ('visit' in x || 'activity' in x || 'timelinePath' in x); })) return 'device-array';
  return 'unknown';
}

/** A segment of the on-device formats (both the object and the array variant). */
function deviceSegment(s: Obj, emit: Emit) {
  const start = parseTime(s.startTime), end = parseTime(s.endTime);
  const visit = obj(s.visit);
  if (visit) {
    const cand = obj(visit.topCandidate);
    const loc = cand ? (parseLatLng(obj(cand.placeLocation)?.latLng) ?? parseLatLng(cand.placeLocation)) : null;
    if (loc) { emit(loc[0], loc[1], start, true); if (end != null) emit(loc[0], loc[1], end, true); }
  }
  const act = obj(s.activity);
  if (act) {
    const a = parseLatLng(obj(act.start)?.latLng) ?? parseLatLng(act.start);
    const b = parseLatLng(obj(act.end)?.latLng) ?? parseLatLng(act.end);
    if (a) emit(a[0], a[1], start, false);
    if (b) emit(b[0], b[1], end, false);
  }
  for (const p of arr(s.timelinePath)) {
    const po = obj(p);
    const ll = po && parseLatLng(po.point);
    if (!po || !ll) continue;
    let t = parseTime(po.time);
    if (t == null && start != null && po.durationMinutesOffsetFromStartTime != null) t = start + Number(po.durationMinutesOffsetFromStartTime) * 60000;
    emit(ll[0], ll[1], t, false);
  }
}

function semanticObject(o: Obj, emit: Emit) {
  const pv = obj(o.placeVisit);
  if (pv) {
    const loc = obj(pv.location);
    const ll = loc && fromE7(loc.latitudeE7, loc.longitudeE7);
    const d = obj(pv.duration);
    if (ll) {
      emit(ll[0], ll[1], parseTime(d?.startTimestamp ?? d?.startTimestampMs), true);
      emit(ll[0], ll[1], parseTime(d?.endTimestamp ?? d?.endTimestampMs), true);
    }
    for (const c of arr(pv.childVisits)) semanticObject({ placeVisit: c }, emit);
  }
  const as = obj(o.activitySegment);
  if (as) {
    const d = obj(as.duration);
    const t0 = parseTime(d?.startTimestamp ?? d?.startTimestampMs), t1 = parseTime(d?.endTimestamp ?? d?.endTimestampMs);
    const a = obj(as.startLocation), b = obj(as.endLocation);
    const la = a && fromE7(a.latitudeE7, a.longitudeE7), lb = b && fromE7(b.latitudeE7, b.longitudeE7);
    if (la) emit(la[0], la[1], t0, false);
    if (lb) emit(lb[0], lb[1], t1, false);
    for (const w of arr(obj(as.waypointPath)?.waypoints)) {
      const wo = obj(w);
      const ll = wo && fromE7(wo.latE7, wo.lngE7);
      if (ll) emit(ll[0], ll[1], null, false);
    }
  }
}

/** Walks a parsed export and emits its points. Returns the format, or 'unknown' when nothing was recognised. */
export function readTimelineJson(json: unknown, emit: Emit): TimelineFormat {
  const f = detectFormat(json);
  if (f === 'device') {
    const o = json as Obj;
    for (const s of arr(o.semanticSegments)) { const so = obj(s); if (so) deviceSegment(so, emit); }
    for (const r of arr(o.rawSignals)) {
      const p = obj(obj(r)?.position);
      const ll = p && parseLatLng(p.LatLng ?? p.latLng);
      if (p && ll) emit(ll[0], ll[1], parseTime(p.timestamp), false);
    }
  } else if (f === 'device-array') {
    for (const s of json as unknown[]) { const so = obj(s); if (so) deviceSegment(so, emit); }
  } else if (f === 'semantic') {
    for (const o of arr((json as Obj).timelineObjects)) { const oo = obj(o); if (oo) semanticObject(oo, emit); }
  } else if (f === 'records') {
    for (const l of arr((json as Obj).locations)) {
      const lo = obj(l);
      const ll = lo && fromE7(lo.latitudeE7, lo.longitudeE7);
      if (lo && ll) emit(ll[0], ll[1], parseTime(lo.timestamp ?? lo.timestampMs), false);
    }
  }
  return f;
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
