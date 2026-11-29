import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Shuffle, Maximize, Minimize, Mountain, Waves, Lock, Network, Split, Palmtree, MapPin, Thermometer, Lightbulb, ArrowRight, Loader2 } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import type { Country } from '@/data/types';
import { useT } from '@/i18n';
import { Globe, type GlobeHandle } from '@/components/map/Globe';
import { WorldMap, type CountryMark, type MapMarker } from '@/components/map/WorldMap';
import { Flag } from '@/components/map/Silhouette';
import { PageHeader } from '@/components/ui';
import { ENCLAVES, FACTS, SPECIAL_PLACES } from '@/data/curated';
import { mainClimateGroup, koppenColor } from '@/lib/geo';
import { countryFacts } from '@/lib/facts';
import { useReducedMotion } from '@/state/settings';

type Item = { key: string; title: string; sub?: string; value?: string; flag?: string | null; href: string; country?: string; point?: [number, number] };
type CollectionId = 'largest' | 'smallest' | 'peaks' | 'rivers' | 'landlocked' | 'neighbors' | 'borders' | 'islands' | 'places' | 'climate' | 'facts';
const ICONS: Record<CollectionId, React.ReactNode> = {
  largest: <Maximize className="h-5 w-5" />, smallest: <Minimize className="h-5 w-5" />, peaks: <Mountain className="h-5 w-5" />, rivers: <Waves className="h-5 w-5" />,
  landlocked: <Lock className="h-5 w-5" />, neighbors: <Network className="h-5 w-5" />, borders: <Split className="h-5 w-5" />, islands: <Palmtree className="h-5 w-5" />,
  places: <MapPin className="h-5 w-5" />, climate: <Thermometer className="h-5 w-5" />, facts: <Lightbulb className="h-5 w-5" />,
};

export default function Discover() {
  const atlas = useAtlas();
  const tx = useT();
  const { t, name, lang } = tx;
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const globeRef = useRef<GlobeHandle>(null);
  const [spinning, setSpinning] = useState(false);
  const [found, setFound] = useState<Country | null>(null);
  const [open, setOpen] = useState<CollectionId>('largest');

  const spin = async () => {
    if (spinning) return;
    setSpinning(true); setFound(null);
    const c = atlas.playable[Math.floor(Math.random() * atlas.playable.length)];
    await globeRef.current?.spinTo(c.id);
    setFound(c); setSpinning(false);
  };

  const ctry = (c: Country, value?: string): Item => ({ key: c.id, title: name(c), sub: tx.continent(c.continent), value, flag: c.cca2, href: `/atlas?c=${c.id}`, country: c.id });
  const collections = useMemo<Record<CollectionId, Item[]>>(() => {
    const P = atlas.playable;
    const byArea = P.filter((c) => c.area).sort((a, b) => b.area! - a.area!);
    const peaks = atlas.features.filter((f) => f.kind === 'peak' && f.elevation).sort((a, b) => b.elevation! - a.elevation!).slice(0, 15);
    const rivers = atlas.features.filter((f) => f.kind === 'river' && f.length).sort((a, b) => b.length! - a.length!).slice(0, 15);
    const doubly = P.filter((c) => c.landlocked && c.borders.length && c.borders.every((b) => atlas.byId.get(b)?.landlocked));
    const onlyOne = P.filter((c) => c.borders.length === 1 && !ENCLAVES[c.id]);
    const climateGroups = (['A', 'B', 'C', 'D', 'E'] as const).map((g) => {
      const cs = P.filter((c) => mainClimateGroup(c) === g);
      return { key: g, title: t(`koppenGroup.${g}` as never), sub: cs.slice(0, 6).map((c) => name(c)).join(', ') + (cs.length > 6 ? ' …' : ''), value: t('discover.nCountries', { n: cs.length }), href: `/atlas?layer=climate`, flag: null } as Item;
    });
    return {
      largest: byArea.slice(0, 15).map((c) => ctry(c, tx.km2(c.area))),
      smallest: byArea.slice(-15).reverse().map((c) => ctry(c, tx.km2(c.area))),
      peaks: peaks.map((f) => ({ key: f.id, title: tx.fname(f), sub: f.countries.map((id) => name(atlas.byId.get(id))).join(', '), value: `${tx.num(f.elevation!)} m`, href: `/atlas?lat=${f.lat}&lng=${f.lng}&label=${encodeURIComponent(tx.fname(f))}&layer=mountains`, point: [f.lng, f.lat] as [number, number] })),
      rivers: rivers.map((f) => ({ key: f.id, title: tx.fname(f), sub: f.countries.slice(0, 5).map((id) => name(atlas.byId.get(id))).join(', '), value: `${tx.num(f.length!)} km`, href: `/atlas?f=${f.id}&layer=water`, point: [f.lng, f.lat] as [number, number] })),
      landlocked: P.filter((c) => c.landlocked).sort((a, b) => (b.area ?? 0) - (a.area ?? 0)).map((c) => ctry(c, doubly.includes(c) ? t('discover.doubly') : tx.km2(c.area))),
      neighbors: P.slice().sort((a, b) => b.borders.length - a.borders.length).slice(0, 15).map((c) => ctry(c, t('discover.nNeighbors', { n: c.borders.length }))),
      borders: [
        ...Object.entries(ENCLAVES).map(([id, host]) => ({ ...ctry(atlas.byId.get(id)!), value: t('discover.enclaveIn', { host: name(atlas.byId.get(host)) }) })),
        ...doubly.map((c) => ({ ...ctry(c), key: `d${c.id}`, value: t('discover.doubly') })),
        ...onlyOne.slice(0, 10).map((c) => ({ ...ctry(c), key: `o${c.id}`, value: t('discover.onlyNeighbor', { n: name(atlas.byId.get(c.borders[0])) }) })),
        ...SPECIAL_PLACES.filter((s) => ['baarle', 'kazungula'].includes(s.id)).map((s) => ({ key: s.id, title: lang === 'nl' ? s.nl : s.en, sub: lang === 'nl' ? s.dnl : s.den, href: `/atlas?lat=${s.lat}&lng=${s.lng}&label=${encodeURIComponent(s.en)}`, point: [s.lng, s.lat] as [number, number] })),
      ],
      islands: SPECIAL_PLACES.filter((s) => ['tristan', 'pitcairn', 'easter', 'bouvet', 'kerguelen', 'helena'].includes(s.id)).map((s) => ({ key: s.id, title: lang === 'nl' ? s.nl : s.en, sub: lang === 'nl' ? s.dnl : s.den, href: `/atlas?lat=${s.lat}&lng=${s.lng}&label=${encodeURIComponent(lang === 'nl' ? s.nl : s.en)}`, point: [s.lng, s.lat] as [number, number] })),
      places: SPECIAL_PLACES.filter((s) => ['nemo', 'deadsea', 'challenger', 'everest', 'chimborazo', 'null'].includes(s.id)).map((s) => ({ key: s.id, title: lang === 'nl' ? s.nl : s.en, sub: lang === 'nl' ? s.dnl : s.den, href: `/atlas?lat=${s.lat}&lng=${s.lng}&label=${encodeURIComponent(lang === 'nl' ? s.nl : s.en)}`, point: [s.lng, s.lat] as [number, number] })),
      climate: climateGroups,
      facts: FACTS.slice(0, 20).map((f, i) => ({ key: `f${i}`, title: f[lang], href: f.link ? `/atlas?c=${f.link}` : '/atlas', country: f.link })),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [atlas, tx, lang]);

  const items = collections[open];
  const marks: Record<string, CountryMark> = {};
  const fills: Record<string, string> = {};
  if (open === 'climate') for (const c of atlas.playable) { const g = mainClimateGroup(c); if (g) fills[c.id] = koppenColor({ A: 'Af', B: 'BWh', C: 'Cfb', D: 'Dfb', E: 'ET' }[g]); }
  else items.forEach((i) => { if (i.country) marks[i.country] = 'chosen'; });
  const markers: MapMarker[] = items.filter((i) => i.point).map((i) => ({ lng: i.point![0], lat: i.point![1], kind: open === 'peaks' ? 'peak' : 'dot', label: undefined }));
  const foundFacts = found ? countryFacts(atlas, found, tx).slice(0, 2) : [];

  return (
    <div>
      <PageHeader eyebrow={t('nav.discover')} title={t('discover.title')} subtitle={t('discover.subtitle')} />
      <section className="card relative mb-8 overflow-hidden bg-navy text-white">
        <div className="topo-bg absolute inset-0 opacity-50" />
        <div className="relative grid items-center lg:grid-cols-[1.1fr_1fr]">
          <div className="h-[340px] sm:h-[420px]"><Globe ref={globeRef} autoRotate={!spinning && !found} selected={found?.id ?? null} interactive={!spinning} /></div>
          <div className="p-6 sm:p-8">
            <h2 className="h-display text-3xl">{t('discover.randomTitle')}</h2>
            <p className="mt-2 text-white/65">{t('discover.randomText')}</p>
            <button onClick={spin} disabled={spinning} className="btn-primary mt-5 px-5 py-3">{spinning ? <Loader2 className="h-5 w-5 animate-spin" /> : <Shuffle className="h-5 w-5" />}{t('discover.randomBtn')}</button>
            <AnimatePresence>
              {found && (
                <motion.div initial={reduced ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mt-6 rounded-2xl bg-white/[0.07] p-4 backdrop-blur">
                  <div className="flex items-center gap-3">
                    <Flag code={found.cca2} className="h-10 w-14" />
                    <div><div className="font-display text-2xl font-semibold">{name(found)}</div><div className="text-sm text-white/60">{tx.capitals(found)} · {tx.continent(found.continent)}</div></div>
                  </div>
                  {foundFacts.length > 0 && <ul className="mt-3 space-y-1 text-sm text-white/75">{foundFacts.map((f) => <li key={f}>• {f}</li>)}</ul>}
                  <button onClick={() => navigate(`/atlas?c=${found.id}`)} className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-accent hover:underline">{t('discover.openAtlas')}<ArrowRight className="h-4 w-4" /></button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </section>

      <div className="no-scrollbar -mx-4 mb-5 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
        {(Object.keys(ICONS) as CollectionId[]).map((id) => (
          <button key={id} onClick={() => setOpen(id)} className={`flex shrink-0 items-center gap-2 rounded-2xl border px-4 py-2.5 text-sm font-semibold transition ${open === id ? 'border-accent bg-accent/10 text-accent' : 'border-line bg-surface hover:border-accent/40'}`}>
            {ICONS[id]}{t(`coll.${id}` as never)}
          </button>
        ))}
      </div>
      <section className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
        <div className="card overflow-hidden">
          <div className="p-5 pb-3"><h2 className="h-display text-2xl">{t(`coll.${open}` as never)}</h2><p className="text-sm text-muted">{t(`coll.${open}.desc` as never)}</p></div>
          <div className="h-[360px]"><WorldMap layer={open === 'climate' ? 'plain' : 'political'} fills={open === 'climate' ? fills : undefined} marks={open === 'climate' ? undefined : marks} markers={markers} showLabels={false} onCountryClick={(id) => navigate(`/atlas?c=${id}`)} focusIds={null} /></div>
        </div>
        <ol className="card thin-scroll max-h-[480px] divide-y divide-line overflow-y-auto">
          {items.map((it, i) => (
            <li key={it.key}>
              <Link to={it.href} className="flex items-center gap-3 px-4 py-3 transition hover:bg-raised">
                <span className="w-6 shrink-0 text-right font-mono text-xs font-bold text-faint">{open === 'facts' || open === 'climate' ? '•' : i + 1}</span>
                {it.flag !== undefined && it.flag !== null && <Flag code={it.flag} className="h-5 w-7 shrink-0" />}
                <span className="min-w-0 flex-1"><span className={`block text-sm font-semibold ${open === 'facts' ? '' : 'truncate'}`}>{it.title}</span>{it.sub && <span className="block text-xs text-muted">{it.sub}</span>}</span>
                {it.value && <span className="shrink-0 text-right text-xs font-bold text-muted">{it.value}</span>}
              </Link>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
