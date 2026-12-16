/// <reference lib="webworker" />
/**
 * Web Worker for the Google Maps Timeline import. Reads the chosen files, reverse-geocodes them with data that ships
 * with the app and posts back only the summary (countries and towns with day counts and years). It makes no network
 * requests. The page terminates the worker afterwards, which frees everything that was read.
 */
import { Aggregator } from './aggregate';
import { Geocoder, type CityRow, type GeoPlace } from './geocode';
import { ImportError, readFiles } from './read';

export type WorkerIn = { files: File[]; places: GeoPlace[]; cities: CityRow[] };
export type WorkerOut =
  | { type: 'progress'; done: number; total: number; points: number }
  | { type: 'done'; summary: import('./aggregate').ImportSummary; formats: string[] }
  | { type: 'error'; code: string };

const post = (m: WorkerOut) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m);

self.onmessage = async (ev: MessageEvent<WorkerIn>) => {
  const { files, places, cities } = ev.data;
  const agg = new Aggregator();
  const total = files.reduce((a, f) => a + f.size, 0);
  let done = 0, lastPost = 0;
  try {
    const formats = await readFiles(files, (lat, lng, t, v) => agg.add(lat, lng, t, v), (n) => {
      done += n;
      const now = Date.now();
      if (now - lastPost > 150) { lastPost = now; post({ type: 'progress', done, total, points: agg.points }); }
    });
    if (!formats.length || !agg.points) throw new ImportError('empty');
    post({ type: 'progress', done: total, total, points: agg.points });
    const summary = agg.summarize(new Geocoder(places, cities));
    agg.clear();
    post({ type: 'done', summary, formats: [...new Set(formats)] });
  } catch (e) {
    agg.clear();
    post({ type: 'error', code: e instanceof ImportError ? e.code : 'json' });
  }
};
