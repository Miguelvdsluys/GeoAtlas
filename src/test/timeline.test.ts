import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { Blob as NodeBlob, File as NodeFile } from 'node:buffer';
import { deflateRawSync } from 'node:zlib';
import { parseLatLng, parseTime, readTimelineJson, detectFormat, RecordsScanner } from '@/lib/timeline/parse';
import { Aggregator } from '@/lib/timeline/aggregate';
import { Geocoder, type CityRow } from '@/lib/timeline/geocode';
import { geoPlaces } from '@/lib/timeline/places';
import { readFiles, readStream, zipEntries } from '@/lib/timeline/read';
import { applyImport, mergeCities, stripTravelDetails, timelineStats } from '@/lib/travel';
import { loadTestAtlas } from './fixtures';

const atlas = loadTestAtlas();
const cities = (JSON.parse(readFileSync('public/data/cities.json', 'utf8')) as { rows: CityRow[] }).rows;
const geo = new Geocoder(geoPlaces(atlas), cities);
const H = 3_600_000;

describe('timeline coordinates and times', () => {
  it('reads degree strings, geo: URIs and timestamps', () => {
    expect(parseLatLng('52.3731°, 4.8922°')).toEqual([52.3731, 4.8922]);
    expect(parseLatLng('geo:-33.86,151.21')).toEqual([-33.86, 151.21]);
    expect(parseLatLng('nonsense')).toBeNull();
    expect(parseLatLng('0°, 0°')).toBeNull();
    expect(parseLatLng('37,9715°, 23,7257°')).toEqual([37.9715, 23.7257]);
    expect(parseTime('2024-03-01T10:00:00.000+01:00')).toBe(Date.parse('2024-03-01T09:00:00Z'));
    expect(parseTime('1709283600000')).toBe(1709283600000);
    expect(parseTime(1709283600)).toBe(1709283600000);
  });
});

describe('timeline formats', () => {
  const collect = (json: unknown) => {
    const pts: [number, number, number | null, boolean][] = [];
    const f = readTimelineJson(json, (a, b, t, v) => pts.push([a, b, t, v]));
    return { f, pts };
  };
  it('on-device export (semanticSegments, rawSignals) and skips the location profile', () => {
    const { f, pts } = collect({
      semanticSegments: [
        { startTime: '2024-05-01T10:00:00.000+02:00', endTime: '2024-05-01T14:00:00.000+02:00', visit: { topCandidate: { placeLocation: { latLng: '48.8566°, 2.3522°' } } } },
        { startTime: '2024-05-01T14:00:00.000+02:00', endTime: '2024-05-01T15:00:00.000+02:00', timelinePath: [{ point: '48.9°, 2.4°', time: '2024-05-01T14:10:00.000+02:00' }] },
        { startTime: '2024-05-01T15:00:00.000+02:00', endTime: '2024-05-01T16:00:00.000+02:00', activity: { start: { latLng: '48.9°, 2.4°' }, end: { latLng: '49°, 2.5°' } } },
      ],
      rawSignals: [{ position: { LatLng: '50.1°, 4.1°', timestamp: '2024-05-02T08:00:00.000+02:00' } }, { wifiScan: {} }],
      userLocationProfile: { frequentPlaces: [{ placeLocation: '52.0°, 5.0°', label: 'HOME' }] },
    });
    expect(f).toBe('device');
    expect(pts.filter((p) => p[3])).toHaveLength(2);
    expect(pts).toHaveLength(6);
    expect(pts.some((p) => p[0] === 52)).toBe(false);
  });
  it('iPhone array export with geo: strings', () => {
    const json = [
      { startTime: '2023-07-01T10:00:00.000Z', endTime: '2023-07-01T12:00:00.000Z', visit: { topCandidate: { placeLocation: 'geo:41.9028,12.4964' } } },
      { startTime: '2023-07-01T12:00:00.000Z', endTime: '2023-07-01T13:00:00.000Z', timelinePath: [{ point: 'geo:41.95,12.5', durationMinutesOffsetFromStartTime: '30' }] },
    ];
    expect(detectFormat(json)).toBe('device-array');
    const { pts } = collect(json);
    expect(pts).toHaveLength(3);
    expect(pts[2][2]).toBe(Date.parse('2023-07-01T12:30:00.000Z'));
  });
  it('Takeout Semantic Location History', () => {
    const { f, pts } = collect({ timelineObjects: [
      { placeVisit: { location: { latitudeE7: 523731000, longitudeE7: 48922000, name: 'Secret' }, duration: { startTimestamp: '2019-01-05T10:00:00Z', endTimestamp: '2019-01-05T12:00:00Z' } } },
      { activitySegment: { startLocation: { latitudeE7: 523731000, longitudeE7: 48922000 }, endLocation: { latitudeE7: 520907000, longitudeE7: 51214000 }, duration: { startTimestampMs: '1546686000000', endTimestampMs: '1546689600000' }, waypointPath: { waypoints: [{ latE7: 522000000, lngE7: 50000000 }] } } },
    ] });
    expect(f).toBe('semantic');
    expect(pts).toHaveLength(5);
    expect(pts[0]).toEqual([52.3731, 4.8922, Date.parse('2019-01-05T10:00:00Z'), true]);
  });
  it('streams Records.json in arbitrary pieces', () => {
    const doc = JSON.stringify({ locations: [
      { latitudeE7: 523731000, longitudeE7: 48922000, accuracy: 10, timestamp: '2020-01-01T10:00:00Z' },
      { latitudeE7: 523741000, longitudeE7: 48932000, timestampMs: '1577876400000', activity: [{ timestampMs: '1577876500000' }] },
      { latitudeE7: -338600000, longitudeE7: 1512100000, timestamp: '2020-02-01T10:00:00Z' },
    ] });
    for (const size of [1, 7, 50, 10_000]) {
      const pts: number[][] = [];
      const sc = new RecordsScanner((a, b, t) => pts.push([a, b, t ?? -1]));
      for (let i = 0; i < doc.length; i += size) sc.push(doc.slice(i, i + size));
      sc.end();
      expect(pts).toEqual([[52.3731, 4.8922, Date.parse('2020-01-01T10:00:00Z')], [52.3741, 4.8932, 1577876400000], [-33.86, 151.21, Date.parse('2020-02-01T10:00:00Z')]]);
    }
  });
  it('reads a stream and a stored zip', async () => {
    const doc = JSON.stringify([{ startTime: '2023-07-01T10:00:00.000Z', endTime: '2023-07-01T12:00:00.000Z', visit: { topCandidate: { placeLocation: 'geo:41.9028,12.4964' } } }]);
    const pts: number[][] = [];
    const f = await readStream(new ReadableStream<Uint8Array>({ start(c) { const b = new TextEncoder().encode(doc); c.enqueue(b.slice(0, 20)); c.enqueue(b.slice(20)); c.close(); } }), (a, b) => pts.push([a, b]), () => undefined);
    expect(f).toBe('device-array');
    expect(pts).toHaveLength(2);
    // a zip with one stored (uncompressed) entry
    const name = new TextEncoder().encode('Takeout/Location History/Records.json');
    const data = new TextEncoder().encode(doc);
    const local = new Uint8Array(30 + name.length); const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint32(18, data.length, true); lv.setUint32(22, data.length, true); lv.setUint16(26, name.length, true); local.set(name, 30);
    const cd = new Uint8Array(46 + name.length); const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true); cv.setUint16(28, name.length, true); cv.setUint32(42, 0, true); cd.set(name, 46);
    const end = new Uint8Array(22); const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, 1, true); ev.setUint16(10, 1, true); ev.setUint32(12, cd.length, true); ev.setUint32(16, local.length + data.length, true);
    const entries = await zipEntries(new NodeBlob([local, data, cd, end]) as unknown as Blob);
    expect(entries.map((e) => e.name)).toEqual(['Takeout/Location History/Records.json']);
  });
});

describe('Takeout zip', () => {
  it('reads a deflated Records.json and a Semantic Location History month from one zip', async () => {
    const files: [string, string][] = [
      ['Takeout/Location History (Timeline)/Records.json', JSON.stringify({ locations: [{ latitudeE7: 523731000, longitudeE7: 48922000, timestamp: '2020-01-01T10:00:00Z' }] })],
      ['Takeout/Location History (Timeline)/Semantic Location History/2019/2019_JANUARY.json', JSON.stringify({ timelineObjects: [{ placeVisit: { location: { latitudeE7: 488566000, longitudeE7: 23522000 }, duration: { startTimestamp: '2019-01-05T10:00:00Z', endTimestamp: '2019-01-05T12:00:00Z' } } }] })],
      ['Takeout/archive_browser.html', '<html></html>'],
    ];
    const parts: Uint8Array[] = [], cds: Uint8Array[] = [];
    let off = 0;
    for (const [n, text] of files) {
      const name = new TextEncoder().encode(n), comp = new Uint8Array(deflateRawSync(Buffer.from(text)));
      const lh = new Uint8Array(30 + name.length); const lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true); lv.setUint16(8, 8, true); lv.setUint32(18, comp.length, true); lv.setUint16(26, name.length, true); lh.set(name, 30);
      const cd = new Uint8Array(46 + name.length); const cv = new DataView(cd.buffer);
      cv.setUint32(0, 0x02014b50, true); cv.setUint16(10, 8, true); cv.setUint32(20, comp.length, true); cv.setUint16(28, name.length, true); cv.setUint32(42, off, true); cd.set(name, 46);
      parts.push(lh, comp); cds.push(cd); off += lh.length + comp.length;
    }
    const cdLen = cds.reduce((a, c) => a + c.length, 0);
    const end = new Uint8Array(22); const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true); ev.setUint32(12, cdLen, true); ev.setUint32(16, off, true);
    const zip = new NodeFile([...parts, ...cds, end], 'takeout.zip') as unknown as File;
    const pts: number[][] = [];
    const formats = await readFiles([zip], (a, b) => pts.push([a, b]), () => undefined);
    expect(formats.sort()).toEqual(['records', 'semantic']);
    expect(pts).toEqual([[52.3731, 4.8922], [48.8566, 2.3522], [48.8566, 2.3522]]);
  });
});

describe('Google Photos Takeout', () => {
  it('reads where and when a photo was taken from its sidecar, and nothing else', () => {
    const pts: [number, number, number | null, boolean][] = [];
    const f = readTimelineJson({
      title: 'IMG_1234.jpg', description: 'secret', people: [{ name: 'Someone' }], url: 'https://photos.google.com/x',
      creationTime: { timestamp: '1700000000' }, photoTakenTime: { timestamp: '1690000000', formatted: '22 jul 2023' },
      geoData: { latitude: 37.9715, longitude: 23.7257, altitude: 80, latitudeSpan: 0, longitudeSpan: 0 },
      geoDataExif: { latitude: 37.9715, longitude: 23.7257, altitude: 80 },
    }, (a, b, t, v) => pts.push([a, b, t, v]));
    expect(f).toBe('photos');
    expect(pts).toEqual([[37.9715, 23.7257, 1690000000000, true]]);
    // no location (0,0) in geoData: fall back on the camera's EXIF location; none at all: nothing
    const more: number[][] = [];
    readTimelineJson({ photoTakenTime: { timestamp: '1690000000' }, geoData: { latitude: 0, longitude: 0 }, geoDataExif: { latitude: 35.34, longitude: 25.13 } }, (a, b) => more.push([a, b]));
    readTimelineJson({ photoTakenTime: { timestamp: '1690000000' }, geoData: { latitude: 0, longitude: 0 }, geoDataExif: { latitude: 0, longitude: 0 } }, (a, b) => more.push([a, b]));
    expect(more).toEqual([[35.34, 25.13]]);
  });
  it('reads only the .json files from a Zip64 archive, skipping the photos', async () => {
    const enc = new TextEncoder();
    const files: [string, Uint8Array][] = [
      ['Takeout/Google Foto\'s/Vakantie/IMG_1.jpg', new Uint8Array(5000).fill(255)],
      ['Takeout/Google Foto\'s/Vakantie/IMG_1.jpg.supplemental-metadata.json', enc.encode(JSON.stringify({ photoTakenTime: { timestamp: '1690000000' }, geoData: { latitude: 37.9715, longitude: 23.7257 } }))],
      ['Takeout/Google Foto\'s/Vakantie/metadata.json', enc.encode(JSON.stringify({ title: 'Vakantie' }))],
    ];
    const parts: Uint8Array[] = [], cds: Uint8Array[] = [];
    let off = 0;
    for (const [n, data] of files) {
      const name = enc.encode(n);
      const lh = new Uint8Array(30 + name.length); const lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true); lv.setUint32(18, data.length, true); lv.setUint32(22, data.length, true); lv.setUint16(26, name.length, true); lh.set(name, 30);
      // central directory entry with every size and the offset moved to the Zip64 extra field
      const cd = new Uint8Array(46 + name.length + 28); const cv = new DataView(cd.buffer);
      cv.setUint32(0, 0x02014b50, true); cv.setUint32(20, 0xffffffff, true); cv.setUint32(24, 0xffffffff, true); cv.setUint16(28, name.length, true); cv.setUint16(30, 28, true); cv.setUint32(42, 0xffffffff, true); cd.set(name, 46);
      const x = 46 + name.length;
      cv.setUint16(x, 1, true); cv.setUint16(x + 2, 24, true); cv.setBigUint64(x + 4, BigInt(data.length), true); cv.setBigUint64(x + 12, BigInt(data.length), true); cv.setBigUint64(x + 20, BigInt(off), true);
      parts.push(lh, data); cds.push(cd); off += lh.length + data.length;
    }
    const cdLen = cds.reduce((a, c) => a + c.length, 0);
    const z = new Uint8Array(56); const zv = new DataView(z.buffer);
    zv.setUint32(0, 0x06064b50, true); zv.setBigUint64(32, BigInt(files.length), true); zv.setBigUint64(40, BigInt(cdLen), true); zv.setBigUint64(48, BigInt(off), true);
    const loc = new Uint8Array(20); const locv = new DataView(loc.buffer);
    locv.setUint32(0, 0x07064b50, true); locv.setBigUint64(8, BigInt(off + cdLen), true);
    const end = new Uint8Array(22); const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, 0xffff, true); ev.setUint16(10, 0xffff, true); ev.setUint32(12, 0xffffffff, true); ev.setUint32(16, 0xffffffff, true);
    const zip = new NodeFile([...parts, ...cds, z, loc, end], 'takeout-001.zip') as unknown as File;
    expect((await zipEntries(zip)).map((e) => e.name.split('/').pop())).toEqual(['IMG_1.jpg.supplemental-metadata.json', 'metadata.json']);
    const pts: number[][] = [];
    let progress = 0;
    const formats = await readFiles([zip], (a, b) => pts.push([a, b]), (n) => { progress += n; });
    expect(formats).toEqual(['photos']);
    expect(pts).toEqual([[37.9715, 23.7257]]);
    expect(progress).toBe(zip.size);
  });
});

describe('offline geocoding', () => {
  it('finds countries, overseas places, UK countries and towns', () => {
    expect(geo.placeAt(52.3731, 4.8922)).toBe('NLD');
    expect(geo.placeAt(48.8566, 2.3522)).toBe('FRA');
    expect(geo.placeAt(55.9533, -3.1883)).toBe('SCT');
    expect(geo.placeAt(51.5074, -0.1278)).toBe('ENG');
    expect(geo.countryAt(12.15, -68.27)).toBe('BES');
    expect(geo.countryAt(-21.115, 55.536)).toBe('REU');
    expect(geo.placeAt(-29.6, 28.2)).toBe('LSO');
    expect(geo.placeAt(45, -30)).toBeNull();
    expect(geo.countryAt(45, -30)).toBeNull();
    // a small Greek island beach, off the simplified coastline
    expect(geo.countryAt(36.3932, 25.4615)).toBe('GRC');
    expect(geo.cityAt(52.37, 4.9)?.[1]).toBe('Amsterdam');
    expect(geo.cityAt(48.86, 2.35)?.[1]).toBe('Paris');
    expect(geo.cityAt(45, -30)).toBeNull();
  });
});

describe('timeline summary', () => {
  it('counts stays, separates passing through and keeps only towns with a real stop', () => {
    const agg = new Aggregator(0);
    const t = Date.parse('2022-06-10T08:00:00Z');
    // two days in Paris (stops)
    agg.add(48.8566, 2.3522, t, true); agg.add(48.8566, 2.3522, t + 5 * H, true); agg.add(48.857, 2.35, t + 24 * H, true);
    // passing through Belgium on the motorway for an hour, near Brussels but no stop
    agg.add(50.85, 4.35, t + 30 * H, false); agg.add(50.9, 4.4, t + 30.5 * H, false);
    // Amsterdam a year later
    agg.add(52.3731, 4.8922, t + 365 * 24 * H, true);
    const s = agg.summarize(geo);
    const byId = Object.fromEntries(s.countries.map((c) => [c.id, c]));
    expect(byId.FRA).toMatchObject({ days: 2, stayed: true, y0: 2022, y1: 2022 });
    expect(byId.BEL).toMatchObject({ stayed: false });
    expect(byId.NLD).toMatchObject({ y0: 2023 });
    expect(s.cities.map((c) => c.name).sort()).toEqual(['Amsterdam', 'Paris']);
    expect(s.cities.find((c) => c.name === 'Paris')).toMatchObject({ country: 'FRA', days: 2 });
    expect(s.y0).toBe(2022);
    expect(s.y1).toBe(2023);
    // nothing in the summary is a raw coordinate from the input: towns carry their public centre
    expect(JSON.stringify(s)).not.toContain('48.8566,');
  });
});

describe('travel import data', () => {
  it('adds countries and towns, merges days and years, and strips details', () => {
    const before = { DEU: { s: 'wish' as const, ts: 1 }, FRA: { s: 'been' as const, ts: 1, d: 3, y0: 2015, y1: 2016 } };
    const { travel, cities } = applyImport(before, undefined, {
      countries: [{ id: 'DEU', d: 2, y0: 2020, y1: 2020 }, { id: 'FRA', d: 1, y0: 2019, y1: 2021 }],
      cities: [{ id: '2988507', n: 'Paris', c: 'FRA', lat: 48.85, lng: 2.35, pop: 2138551, d: 1, y0: 2019, y1: 2021 }],
    }, 10);
    expect(travel.DEU).toEqual({ s: 'been', ts: 10, d: 2, y0: 2020, y1: 2020 });
    expect(travel.FRA).toEqual({ s: 'been', ts: 10, d: 3, y0: 2015, y1: 2021 });
    expect(cities['2988507']).toMatchObject({ n: 'Paris', s: 'been', d: 1 });
    const st = timelineStats(travel, cities);
    expect(st.cities).toBe(1);
    expect(st.perYear[0]).toEqual({ year: 2015, countries: 1, cities: 0 });
    expect(st.perYear.find((y) => y.year === 2019)).toEqual({ year: 2019, countries: 0, cities: 1 });
    expect(st.extremes.north?.n).toBe('Paris');
    const stripped = stripTravelDetails(travel, cities, 20);
    expect(stripped.travel.FRA).toEqual({ s: 'been', ts: 20 });
    expect(stripped.cities['2988507'].d).toBeUndefined();
    expect(mergeCities({ a: { n: 'A', c: 'NLD', lat: 0, lng: 0, s: 'been', ts: 1 } }, { a: { n: 'A', c: 'NLD', lat: 0, lng: 0, s: 'none', ts: 2 } }).a.s).toBe('none');
  });
});
