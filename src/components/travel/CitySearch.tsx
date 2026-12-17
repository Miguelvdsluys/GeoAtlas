/**
 * Search (almost) every town in the world and mark it as visited in "Mijn reizen". Towns are private: they are stored
 * in your own progress only and never shared with friends. Adding a town also colours in its country.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Loader2, MapPin } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import type { Country } from '@/data/types';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { toast } from '@/components/ui';
import { Flag } from '@/components/map/Silhouette';
import { travelPlaceById } from '@/lib/overseas';
import { loadShard, placeKey, searchPlaces, shardOf, type PlaceRow } from '@/lib/placeSearch';
import { townCountry } from '@/lib/timeline/places';
import type { CityRow } from '@/lib/timeline/geocode';

export function CitySearch({ dropUp = false, onPicked, autoFocus }: {
  dropUp?: boolean;
  /** After adding a town (to show it on the map). */
  onPicked?: (town: { lat: number; lng: number }) => void;
  autoFocus?: boolean;
}) {
  const atlas = useAtlas();
  const { t, name, lang, compact } = useT();
  const cities = useProgress((s) => s.cities);
  const importTravel = useProgress((s) => s.importTravel);
  const removeCity = useProgress((s) => s.removeCity);
  const places = travelPlaceById(atlas);
  const byCc = useMemo(() => {
    const m = new Map<string, Country>();
    for (const c of atlas.countries) if (c.cca2 && !m.has(c.cca2.toUpperCase())) m.set(c.cca2.toUpperCase(), c);
    return m;
  }, [atlas]);
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<PlaceRow[]>([]);
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const key = shardOf(q);
    if (!key || placeKey(q).trim().length < 2) { setRows([]); setState('idle'); return; }
    let alive = true;
    setState('loading');
    const timer = setTimeout(() => {
      loadShard(key)
        .then((index) => {
          if (!alive) return;
          const names = (cc: string) => { const c = byCc.get(cc); return c ? [c.name.nl, c.name.en, ...c.alt] : []; };
          setRows(searchPlaces(index, q, names, 8));
          setActive(0);
          setState('idle');
        })
        .catch(() => alive && setState('error'));
    }, 120);
    return () => { alive = false; clearTimeout(timer); };
  }, [q, byCc]);

  const label = (r: PlaceRow) => (lang === 'nl' && r[6] ? r[6] : r[1]);
  const visited = (r: PlaceRow) => cities?.[String(r[0])]?.s === 'been';
  const pick = (r: PlaceRow) => {
    const id = String(r[0]);
    if (visited(r)) {
      removeCity(id);
      toast({ title: t('city.removed', { name: label(r) }) });
      return;
    }
    const country = townCountry(atlas, r.slice(0, 6) as CityRow);
    const known = country && places.has(country) ? country : null;
    importTravel({ countries: known ? [{ id: known }] : [], cities: [{ id, n: r[1], c: known ?? country ?? '', lat: r[3], lng: r[4], pop: r[5] }] });
    toast({ title: t('city.added', { name: label(r) }), tone: 'success' });
    setQ('');
    setRows([]);
    input.current?.blur(); // closes the keyboard so the map is visible again
    onPicked?.({ lat: r[3], lng: r[4] });
  };

  return (
    <div className="relative">
      <input
        ref={input}
        className="input"
        value={q}
        autoFocus={autoFocus}
        placeholder={t('city.placeholder')}
        aria-label={t('city.placeholder')}
        enterKeyHint="search"
        autoComplete="off" autoCorrect="off" spellCheck={false}
        data-testid="city-search"
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(rows.length - 1, a + 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
          else if (e.key === 'Enter' && rows[active]) { e.preventDefault(); pick(rows[active]); }
          else if (e.key === 'Escape') setQ('');
        }}
      />
      {state === 'loading' && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted" />}
      {q.trim().length >= 2 && (rows.length > 0 || state !== 'loading') && (
        <ul className={`absolute z-20 max-h-80 w-full overflow-y-auto rounded-xl border border-line bg-surface shadow-lift ${dropUp ? 'bottom-full right-0 mb-1 min-w-[min(20rem,calc(100vw-2.5rem))]' : 'mt-1'}`} role="listbox">
          {state === 'error' && <li className="px-3 py-2 text-sm text-bad">{t('city.error')}</li>}
          {state !== 'error' && !rows.length && <li className="px-3 py-2 text-sm text-muted">{t('city.none')}</li>}
          {rows.map((r, i) => {
            const c = byCc.get(r[2]);
            const been = visited(r);
            return (
              <li key={r[0]} role="option" aria-selected={i === active}>
                <button type="button" className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm ${i === active ? 'bg-raised' : ''}`}
                  onMouseDown={(e) => { e.preventDefault(); pick(r); }}>
                  <Flag code={r[2]} className="h-3.5 w-5 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{label(r)}</span>
                    <span className="block truncate text-xs text-muted">{[c ? name(c) : r[2], r[5] ? t('city.pop', { n: compact(r[5]) }) : null].filter(Boolean).join(' · ')}</span>
                  </span>
                  {been
                    ? <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-good"><Check className="h-4 w-4" />{t('city.been')}</span>
                    : <MapPin className="h-4 w-4 shrink-0 text-muted" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
