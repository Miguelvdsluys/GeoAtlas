/**
 * Import of a Google Maps Timeline export or a Google Photos Takeout into "Mijn reizen". The file is read and geocoded in a Web Worker on the
 * device (src/lib/timeline); only a summary of countries and towns comes back, which the user reviews before anything
 * is stored. See docs/TIMELINE_IMPORT.md for the privacy design.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { FileUp, Lock, MapPin, ShieldCheck } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { Modal, ProgressBar, toast } from '@/components/ui';
import { Flag } from '@/components/map/Silhouette';
import { travelPlaceById } from '@/lib/overseas';
import { cityLabel, geoPlaces, loadCities, townCountry } from '@/lib/timeline/places';
import { Geocoder, type CityRow } from '@/lib/timeline/geocode';
import { csvPlaces, csvSummary, looksLikeCsv, parseCsv } from '@/lib/csvImport';
import { loadShard, searchPlaces, shardOf, type PlaceRow } from '@/lib/placeSearch';
import { travelPlaces } from '@/lib/overseas';
import type { ImportSummary } from '@/lib/timeline/aggregate';
import type { WorkerOut } from '@/lib/timeline/worker';

type Phase =
  | { k: 'intro' }
  | { k: 'reading'; pct: number; points: number }
  | { k: 'geocoding'; points: number }
  | { k: 'review'; summary: ImportSummary & { wish?: string[]; unknown?: number; csv?: boolean } }
  | { k: 'error'; code: string };

const ERRORS: Record<string, 'tl.errorEmpty' | 'tl.errorJson' | 'tl.errorBig' | 'tl.errorZip' | 'tl.errorData' | 'tl.errorTgz' | 'csv.error' | 'csv.empty'> = {
  tgz: 'tl.errorTgz', csv: 'csv.error', csvEmpty: 'csv.empty', empty: 'tl.errorEmpty', json: 'tl.errorJson', tooBig: 'tl.errorBig', zip: 'tl.errorZip', data: 'tl.errorData',
};

/**
 * A CSV (or other plain-text list) rather than a Timeline/Takeout file. Phones often hand over files with another
 * name or type (text/comma-separated-values, application/octet-stream, no extension), so the start is sniffed too.
 */
async function isCsvFile(f: File): Promise<boolean> {
  if (/\.(csv|tsv|txt)$/i.test(f.name) || /csv|comma-separated|tab-separated|text\/plain/i.test(f.type)) return true;
  if (/\.(json|zip|tgz|gz)$/i.test(f.name) || f.size > 20_000_000) return false;
  try {
    const head = await f.slice(0, 2048).text();
    return looksLikeCsv(head);
  } catch {
    return false;
  }
}

export function TimelineImport({ open, onClose }: { open: boolean; onClose: () => void }) {
  const atlas = useAtlas();
  const tx = useT();
  const { t, name, num, lang } = tx;
  const travel = useProgress((s) => s.travel);
  const importTravel = useProgress((s) => s.importTravel);
  const setTravel = useProgress((s) => s.setTravel);
  const places = travelPlaceById(atlas);
  const [phase, setPhase] = useState<Phase>({ k: 'intro' });
  const [pickedCountries, setPickedCountries] = useState<Set<string>>(new Set());
  const [pickedCities, setPickedCities] = useState<Set<string>>(new Set());
  const [keepDetails, setKeepDetails] = useState(true);
  const [filter, setFilter] = useState('');
  const worker = useRef<Worker | null>(null);
  const input = useRef<HTMLInputElement>(null);

  /** Stops the worker (which frees the file it read) and forgets the result. */
  const stop = () => {
    worker.current?.terminate();
    worker.current = null;
    if (input.current) input.current.value = '';
  };
  const reset = () => { stop(); setPhase({ k: 'intro' }); setPickedCountries(new Set()); setPickedCities(new Set()); setFilter(''); };
  const close = () => { reset(); onClose(); };
  useEffect(() => () => stop(), []);

  /** A CSV (e.g. an export of the Been app): small, so read here on the device without a worker. */
  const startCsv = async (files: File[]) => {
    setPhase({ k: 'geocoding', points: 0 });
    try {
      const items = (await Promise.all(files.map(async (f) => csvPlaces(parseCsv(await f.text()))))).flat();
      if (!items.length) { setPhase({ k: 'error', code: 'csvEmpty' }); return; }
      const needsPoints = items.some((i) => i.lat != null);
      const geo = needsPoints ? new Geocoder(geoPlaces(atlas), await loadCities()) : null;
      const findTowns = async (n: string): Promise<PlaceRow[]> => {
        const key = shardOf(n);
        return key ? searchPlaces(await loadShard(key), n, undefined, 30) : [];
      };
      const s = await csvSummary(travelPlaces(atlas), items, {
        townCountry: (row) => townCountry(atlas, row.slice(0, 6) as CityRow),
        findTowns,
        ...(geo ? { at: (lat: number, lng: number) => { const town = geo.cityAt(lat, lng); return { country: geo.countryAt(lat, lng), town: town as PlaceRow | null }; } } : {}),
      });
      const summary = { ...s, countries: s.countries.filter((c) => places.has(c.id)), wish: s.wish.filter((id) => places.has(id)), csv: true };
      if (!summary.countries.length && !summary.cities.length && !summary.wish.length) { setPhase({ k: 'error', code: 'csvEmpty' }); return; }
      setPickedCountries(new Set(summary.countries.map((c) => c.id)));
      setPickedCities(new Set(summary.cities.map((c) => c.id)));
      setPhase({ k: 'review', summary });
    } catch {
      setPhase({ k: 'error', code: 'csv' });
    }
  };

  const start = async (files: File[]) => {
    if (!files.length) return;
    stop();
    if ((await Promise.all(files.map(isCsvFile))).every(Boolean)) { await startCsv(files); return; }
    setPhase({ k: 'reading', pct: 0, points: 0 });
    let cities;
    try { cities = await loadCities(); } catch { setPhase({ k: 'error', code: 'data' }); return; }
    const w = new Worker(new URL('../../lib/timeline/worker.ts', import.meta.url), { type: 'module' });
    worker.current = w;
    w.onmessage = (ev: MessageEvent<WorkerOut>) => {
      if (worker.current !== w) return;
      const m = ev.data;
      if (m.type === 'progress') {
        setPhase(m.done >= m.total ? { k: 'geocoding', points: m.points } : { k: 'reading', pct: m.total ? m.done / m.total : 0, points: m.points });
      } else if (m.type === 'done') {
        stop();
        const s = { ...m.summary, countries: m.summary.countries.filter((c) => places.has(c.id)) };
        setPickedCountries(new Set(s.countries.filter((c) => c.stayed).map((c) => c.id)));
        setPickedCities(new Set(s.cities.map((c) => c.id)));
        setPhase({ k: 'review', summary: s });
      } else {
        stop();
        setPhase({ k: 'error', code: m.code });
      }
    };
    w.onerror = () => { stop(); setPhase({ k: 'error', code: 'json' }); };
    w.postMessage({ files, places: geoPlaces(atlas), cities });
  };

  const save = () => {
    if (phase.k !== 'review') return;
    const s = phase.summary;
    const det = (x: { days: number; y0: number | null; y1: number | null }) => (keepDetails ? { d: x.days || undefined, y0: x.y0 ?? undefined, y1: x.y1 ?? undefined } : {});
    const countries = s.countries.filter((c) => pickedCountries.has(c.id)).map((c) => ({ id: c.id, ...det(c) }));
    const cities = s.cities.filter((c) => pickedCities.has(c.id)).map((c) => ({ id: c.id, n: c.name, c: c.country, lat: c.lat, lng: c.lng, pop: c.pop, ...det(c) }));
    importTravel({ countries, cities });
    // "want to go" rows of a CSV: on the wish list, unless you have been there already
    const wish = (s.wish ?? []).filter((id) => !countries.some((c) => c.id === id) && travel?.[id]?.s !== 'been');
    for (const id of wish) setTravel(id, 'wish');
    toast({ title: t('tl.added'), text: t('tl.addedText', { c: countries.length, s: cities.length }) + (wish.length ? ` ${t('csv.wishAdded', { n: wish.length })}` : ''), tone: 'success' });
    close();
  };

  const toggle = (set: Set<string>, id: string, upd: (s: Set<string>) => void) => {
    const n = new Set(set);
    if (n.has(id)) n.delete(id); else n.add(id);
    upd(n);
  };
  const days = (n: number) => (n === 1 ? t('tl.day') : t('tl.days', { n: num(n) }));
  const years = (a: number | null, b: number | null) => (a == null ? '' : a === b ? String(a) : `${a}–${b}`);

  const shownCities = useMemo(() => {
    if (phase.k !== 'review') return [];
    const f = filter.trim().toLowerCase();
    return phase.summary.cities.filter((c) => !f || c.name.toLowerCase().includes(f) || cityLabel(atlas, lang, { n: c.name, lat: c.lat, lng: c.lng }).toLowerCase().includes(f) || (places.get(c.country) && name(places.get(c.country)!).toLowerCase().includes(f)));
  }, [phase, filter, places, name, atlas, lang]);

  return (
    <Modal open={open} onClose={close} title={t('tl.title')} wide>
      {phase.k === 'intro' && (
        <div className="space-y-4" data-testid="timeline-intro">
          <p className="text-sm text-muted">{t('tl.intro')}</p>
          <div className="rounded-2xl border border-good/40 bg-good/10 p-4 text-sm">
            <div className="mb-2 flex items-center gap-2 font-semibold"><ShieldCheck className="h-5 w-5 text-good" />{t('tl.privacyTitle')}</div>
            <ul className="list-disc space-y-1 pl-5 text-muted">
              <li>{t('tl.privacy1')}</li>
              <li>{t('tl.privacy2')}</li>
              <li>{t('tl.privacy3')}</li>
              <li>{t('tl.privacy4')}</li>
            </ul>
          </div>
          <details className="rounded-2xl border border-line p-4 text-sm">
            <summary className="cursor-pointer font-semibold">{t('tl.howTitle')}</summary>
            <ul className="mt-2 space-y-2 text-muted">
              <li>{t('tl.howAndroid')}</li>
              <li>{t('tl.howIos')}</li>
              <li>{t('tl.howPhotos')}</li>
              <li>{t('tl.howTakeout')}</li>
              <li>{t('csv.how')}</li>
            </ul>
          </details>
          <input ref={input} type="file" multiple accept=".json,.zip,.tgz,.gz,.csv,.tsv,.txt,application/json,application/zip,application/gzip,text/csv,text/plain" className="hidden" data-testid="timeline-file"
            onChange={(e) => void start([...(e.target.files ?? [])])} />
          <button className="btn-primary w-full sm:w-auto" onClick={() => input.current?.click()}><FileUp className="h-4 w-4" />{t('tl.pick')}</button>
        </div>
      )}

      {(phase.k === 'reading' || phase.k === 'geocoding') && (
        <div className="space-y-4 py-4" data-testid="timeline-reading">
          <div className="flex items-center gap-2 font-semibold"><Lock className="h-4 w-4 text-good" />{phase.k === 'reading' ? t('tl.reading') : t('tl.geocoding')}</div>
          <ProgressBar value={phase.k === 'reading' ? phase.pct : 1} color="bg-good" />
          <div className="text-sm tabular-nums text-muted">{t('tl.readProgress', { pct: phase.k === 'reading' ? Math.round(phase.pct * 100) : 100, n: num(phase.points) })}</div>
          <button className="btn-secondary" onClick={reset}>{t('tl.cancel')}</button>
        </div>
      )}

      {phase.k === 'error' && (
        <div className="space-y-4" data-testid="timeline-error">
          <p className="text-sm text-bad">{t(ERRORS[phase.code] ?? 'tl.errorJson')}</p>
          <button className="btn-primary" onClick={reset}>{t('tl.tryAgain')}</button>
        </div>
      )}

      {phase.k === 'review' && (() => {
        const s = phase.summary;
        return (
          <div className="space-y-5" data-testid="timeline-review">
            <div>
              <div className="h-display text-xl">{s.y0 != null ? t('tl.foundYears', { c: s.countries.length, s: s.cities.length, y0: s.y0, y1: s.y1 ?? s.y0 }) : t('tl.found', { c: s.countries.length, s: s.cities.length })}</div>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-muted"><Lock className="h-3.5 w-3.5 text-good" />{s.csv ? t('csv.readNote', { n: num(s.points) }) : t('tl.readNote', { n: num(s.points) })}</p>
              {!!s.unknown && <p className="mt-1 text-xs text-warn">{t('csv.unknown', { n: num(s.unknown) })}</p>}
              {!!s.wish?.length && <p className="mt-1 text-xs text-muted">{t('csv.wish', { n: num(s.wish.length) })}</p>}
            </div>

            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">{t('tl.countries', { n: s.countries.length })}</h3>
                <div className="flex gap-1">
                  <button className="btn-ghost h-7 px-2 text-xs" onClick={() => setPickedCountries(new Set(s.countries.map((c) => c.id)))}>{t('tl.all')}</button>
                  <button className="btn-ghost h-7 px-2 text-xs" onClick={() => setPickedCountries(new Set())}>{t('tl.none')}</button>
                </div>
              </div>
              <ul className="thin-scroll max-h-64 space-y-1 overflow-y-auto rounded-2xl border border-line p-2">
                {s.countries.map((c) => {
                  const p = places.get(c.id)!;
                  const already = travel?.[c.id]?.s === 'been';
                  return (
                    <li key={c.id}>
                      <label className="flex cursor-pointer items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-raised">
                        <input type="checkbox" checked={pickedCountries.has(c.id)} onChange={() => toggle(pickedCountries, c.id, setPickedCountries)} />
                        <Flag code={p.cca2} className="h-4 w-6 rounded-sm" />
                        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{name(p)}</span>
                        {already && <span className="rounded-full bg-good/15 px-2 text-[11px] text-good">{t('tl.already')}</span>}
                        {!c.stayed && <span className="rounded-full bg-warn/15 px-2 text-[11px] text-warn">{t('tl.transit')}</span>}
                        <span className="shrink-0 text-xs tabular-nums text-muted">{[c.days ? days(c.days) : '', years(c.y0, c.y1)].filter(Boolean).join(' · ')}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              {s.countries.some((c) => !c.stayed) && <p className="text-xs text-faint">{t('tl.transitHint')}</p>}
            </section>

            {s.cities.length > 0 && (
              <section className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold">{t('tl.cities', { n: s.cities.length })}</h3>
                  <div className="flex gap-1">
                    <button className="btn-ghost h-7 px-2 text-xs" onClick={() => setPickedCities(new Set(s.cities.map((c) => c.id)))}>{t('tl.all')}</button>
                    <button className="btn-ghost h-7 px-2 text-xs" onClick={() => setPickedCities(new Set())}>{t('tl.none')}</button>
                  </div>
                </div>
                {s.cities.length > 12 && <input className="input h-9 w-full text-sm" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={t('tl.filter')} />}
                <ul className="thin-scroll max-h-72 space-y-1 overflow-y-auto rounded-2xl border border-line p-2">
                  {shownCities.slice(0, 500).map((c) => {
                    const p = places.get(c.country);
                    return (
                      <li key={c.id}>
                        <label className="flex cursor-pointer items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-raised">
                          <input type="checkbox" checked={pickedCities.has(c.id)} onChange={() => toggle(pickedCities, c.id, setPickedCities)} />
                          <MapPin className="h-4 w-4 shrink-0 text-muted" />
                          <span className="min-w-0 flex-1 truncate text-sm"><span className="font-semibold">{cityLabel(atlas, lang, { n: c.name, lat: c.lat, lng: c.lng })}</span>{p && <span className="text-muted"> · {name(p)}</span>}</span>
                          <span className="shrink-0 text-xs tabular-nums text-muted">{[c.days ? days(c.days) : '', years(c.y0, c.y1)].filter(Boolean).join(' · ')}</span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            <label className="flex cursor-pointer items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={keepDetails} onChange={(e) => setKeepDetails(e.target.checked)} data-testid="timeline-keep-details" />
              <span>{t('tl.keepDetails')}</span>
            </label>
            <p className="flex items-start gap-1.5 text-xs text-muted"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-good" />{t('tl.privacy4')}</p>

            <div className="flex flex-wrap gap-2">
              <button className="btn-primary" onClick={save} disabled={!pickedCountries.size && !pickedCities.size && !s.wish?.length} data-testid="timeline-save">{t('tl.add', { c: pickedCountries.size, s: pickedCities.size })}</button>
              <button className="btn-secondary" onClick={close}>{t('tl.cancel')}</button>
            </div>
          </div>
        );
      })()}
    </Modal>
  );
}
