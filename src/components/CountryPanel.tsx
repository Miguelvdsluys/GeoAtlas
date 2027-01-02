import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, MapPinned, X, Play, Plane, Heart, Users, Maximize, Mountain, Clock, Languages, MapPin, Landmark, Sparkles, Compass, Flag as FlagIcon, Info, Thermometer, Navigation, Camera } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import type { Country, PhysFeature } from '@/data/types';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { countryMastery, itemKey, strength, COUNTRY_SKILLS } from '@/lib/srs';
import { formatOffset, koppenColor } from '@/lib/geo';
import { countryFacts, relativeLocation } from '@/lib/facts';
import { FLAG_MEANINGS } from '@/data/curated';
import { Flag, Silhouette } from './map/Silhouette';
import { WikiImage } from './quiz/WikiImage';
import { countryPhoto } from '@/lib/photos';
import { Ring } from './ui';
import { quizUrl } from '@/lib/quiz/url';
import { MASTERY_COLORS } from '@/lib/mapUtil';
import { travelState } from '@/lib/travel';
import { regionCountry } from '@/lib/regions';

export interface PanelActions {
  onSelectCountry: (id: string) => void;
  onFeature: (f: PhysFeature) => void;
  onPoint: (lng: number, lat: number, label: string) => void;
  onClose: () => void;
  /** Set when there is something to go back to: the previous country, or the page that linked here. */
  onBack?: () => void;
}

function Section({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section className="border-t border-line px-5 py-4">
      <h3 className="label mb-3 flex items-center gap-2 text-muted">{icon}{title}</h3>
      {children}
    </section>
  );
}
function Row({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1 text-sm">
      <dt className="shrink-0 text-muted">{k}</dt>
      <dd className="text-right font-semibold">{v}</dd>
    </div>
  );
}
function Chip({ children, onClick, title }: { children: ReactNode; onClick?: () => void; title?: string }) {
  return onClick ? (
    <button type="button" onClick={onClick} title={title} className="chip transition hover:border-accent/60 hover:bg-accent/10 hover:text-accent">{children}</button>
  ) : <span className="chip">{children}</span>;
}

export function CountryPanel({ id, actions, onScrollTop, compact = false }: { id: string; actions: PanelActions; onScrollTop?: (top: number) => void; compact?: boolean }) {
  const atlas = useAtlas();
  const tx = useT();
  const { t, name, lang } = tx;
  const items = useProgress((s) => s.items);
  const c = atlas.byId.get(id) as Country | undefined;
  const facts = useMemo(() => (c ? countryFacts(atlas, c, tx) : []), [atlas, c, tx]);
  const rel = useMemo(() => (c ? relativeLocation(atlas, c) : []), [atlas, c]);
  const [photoFailed, setPhotoFailed] = useState(false);
  if (!c) return null;
  if (c.status === 'special') {
    return (
      <div className="p-5">
        <div className="flex items-start justify-between"><h2 className="h-display text-2xl">{c.name[lang]}</h2><button onClick={actions.onClose} className="btn-ghost h-9 w-9 p-0" aria-label={t('common.close')}><X className="h-5 w-5" /></button></div>
        <p className="mt-2 text-sm text-muted">{t('panel.specialArea')}</p>
      </div>
    );
  }
  const m = countryMastery(items, c.id);
  const feat = (fid: string) => atlas.featureById.get(fid);
  const fchips = (ids: string[]) => ids.map(feat).filter(Boolean).map((f) => (
    <Chip key={f!.id} onClick={() => actions.onFeature(f!)} title={tx.kind(f!.kind)}>{tx.fname(f)}</Chip>
  ));
  const regions = regionCountry(c.id);
  const photo = countryPhoto(c);
  const hero = (
    <div className="topo-bg relative h-full w-full">
      <div className="absolute inset-0 grid place-items-center p-6 text-sand/40"><Silhouette id={c.id} size={200} /></div>
    </div>
  );
  const zones = c.timezones.map((o) => formatOffset(o));
  const meaning = FLAG_MEANINGS[c.id];
  const sovereignNote = c.status === 'territory' ? t('panel.territory') : c.status === 'partial' ? t('panel.partial') : c.status === 'observer' ? t('panel.observer') : null;

  return (
    <article className="flex h-full flex-col" aria-label={name(c)}>
      <div className={`relative shrink-0 overflow-hidden bg-navy transition-[height] duration-300 ${compact ? 'h-28' : 'h-44 sm:h-52'}`}>
        {photo ? (
          <WikiImage key={photo.file} title={photo.en} photo={photo} className="h-full w-full" alt={photo[lang]} hideCaption onError={() => setPhotoFailed(true)} fallback={hero} />
        ) : hero}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-navy via-navy/30 to-transparent" />
        {actions.onBack && <button type="button" onClick={actions.onBack} className="absolute left-3 top-3 z-10 flex h-9 items-center gap-0.5 rounded-full bg-black/40 pl-2 pr-3.5 text-sm font-bold text-white backdrop-blur hover:bg-black/60" data-testid="panel-back"><ChevronLeft className="h-5 w-5" />{t('common.back')}</button>}
        <button onClick={actions.onClose} className="absolute right-3 top-3 z-10 grid h-9 w-9 place-items-center rounded-full bg-black/40 text-white backdrop-blur hover:bg-black/60" aria-label={t('common.close')}><X className="h-5 w-5" /></button>
        <div className="absolute inset-x-0 bottom-0 flex items-end gap-3 p-4">
          <Flag code={c.cca2} className="h-11 w-16 shrink-0 shadow-lift" alt={t('panel.flagOf', { country: name(c) })} />
          <div className="min-w-0 text-white">
            <h2 className="h-display truncate text-2xl leading-tight sm:text-[1.75rem]">{name(c)}</h2>
            <div className="truncate text-xs text-white/70">{c.official[lang]}</div>
            {photo && !photoFailed && !compact && (
              <a href={photo.page} target="_blank" rel="noreferrer" className="mt-0.5 flex items-center gap-1 text-[10px] text-white/75 hover:underline">
                <Camera className="h-3 w-3 shrink-0" /><span className="truncate">{photo[lang]} · {t('img.credit')}</span>
              </a>
            )}
          </div>
        </div>
      </div>

      <div className="thin-scroll flex-1 overflow-y-auto overscroll-contain" onScroll={onScrollTop ? (e) => onScrollTop(e.currentTarget.scrollTop) : undefined}>
        <div className="flex items-center gap-4 px-5 py-4">
          <Ring value={m.value} size={58} stroke={6} color={MASTERY_COLORS[m.level]}><span className="text-xs font-bold">{m.attempts ? `${Math.round(m.value * 100)}%` : '—'}</span></Ring>
          <div className="min-w-0 flex-1">
            <div className="label">{t('panel.mastery')}</div>
            <div className="text-sm font-semibold">{t(`mastery.${m.level}` as never)}</div>
            <div className="mt-1 flex flex-wrap gap-1">
              {COUNTRY_SKILLS.map((s) => { const st = items[itemKey(s, c.id)]; return st?.n ? <span key={s} className="rounded-md bg-raised px-1.5 py-0.5 text-[10px] font-bold text-muted" title={t(`skill.${s}` as never)}>{t(`skillShort.${s}` as never)} {Math.round(strength(st) * 100)}</span> : null; })}
            </div>
          </div>
          <Link to={quizUrl({ mode: 'master', focusIds: [c.id, ...c.borders], region: 'world', count: 8, difficulty: 'medium' })} className="btn-primary shrink-0 px-3.5"><Play className="h-4 w-4" />{t('panel.quiz')}</Link>
        </div>
        {regions && <Link to={`/regions?c=${c.id}`} className="mx-5 mb-3 flex items-center gap-2 rounded-xl bg-accent/10 p-3 text-sm font-semibold text-accent hover:bg-accent/15" data-testid="panel-regions"><MapPinned className="h-4 w-4 shrink-0" /><span className="flex-1">{t('regions.panel', { n: regions.n, kind: t(`regions.kind.${regions.kind}` as never) })}</span><ChevronRight className="h-4 w-4" /></Link>}
        {atlas.playable.includes(c) && <TravelButtons id={c.id} />}
        {sovereignNote && <div className="mx-5 mb-3 flex gap-2 rounded-xl bg-raised p-3 text-xs text-muted"><Info className="h-4 w-4 shrink-0" />{sovereignNote}</div>}

        <div className="grid grid-cols-2 gap-px bg-line">
          {[
            [<Landmark key="i" className="h-4 w-4" />, t('panel.capital'), c.capitals.length ? c.capitals.map((cap) => tx.capital(cap)).join(' · ') : '—'],
            [<Users key="i" className="h-4 w-4" />, t('panel.population'), c.population ? tx.compact(c.population.value) : '—'],
            [<Maximize key="i" className="h-4 w-4" />, t('panel.area'), tx.km2(c.area)],
            [<Mountain key="i" className="h-4 w-4" />, t('panel.highest'), c.highest ? `${tx.num(c.highest.elevation)} m` : '—'],
          ].map(([icon, k, v], i) => (
            <div key={i} className="bg-surface px-5 py-3">
              <div className="label flex items-center gap-1.5">{icon}{k}</div>
              <div className="mt-1 truncate font-display text-lg font-semibold">{v}</div>
            </div>
          ))}
        </div>

        <Section title={t('panel.general')} icon={<Compass className="h-3.5 w-3.5" />}>
          <dl>
            <Row k={t('panel.officialName')} v={c.official[lang]} />
            <Row k={t('panel.capital')} v={c.capitals.length ? <span className="flex flex-wrap justify-end gap-1">{c.capitals.map((cap) => <Chip key={cap.en} onClick={() => actions.onPoint(cap.lng, cap.lat, tx.capital(cap))}>{tx.capital(cap)}</Chip>)}</span> : '—'} />
            <Row k={t('panel.continent')} v={tx.continent(c.continent)} />
            <Row k={t('panel.region')} v={c.subregion ? t(`sub.${c.subregion}` as never) : '—'} />
            <Row k={t('panel.area')} v={tx.km2(c.area)} />
            <Row k={t('panel.population')} v={c.population ? <span>{tx.people(c.population.value)} <span className="text-[10px] font-normal text-faint">({c.population.source === 'wb' ? 'World Bank' : c.population.source === 'ne' ? 'Natural Earth' : t('panel.officialFigure')}, {c.population.year})</span></span> : '—'} />
            <Row k={t('panel.density')} v={tx.density(c.density)} />
            <Row k={t('panel.timezones')} v={zones.length > 4 ? `${zones[0]} … ${zones[zones.length - 1]} (${zones.length})` : zones.join(', ') || '—'} />
            <Row k={t('panel.languages')} v={c.languages.map((l) => tx.language(l.code, l.en)).join(', ') || '—'} />
            <Row k={t('panel.currency')} v={c.currencies.map((x) => `${tx.currency(x.code, x.name)} (${x.symbol ?? x.code})`).join(', ') || '—'} />
          </dl>
          <div className="mt-3">
            <div className="mb-1.5 text-xs font-semibold text-muted">{t('panel.neighbors')} ({c.borders.length})</div>
            <div className="flex flex-wrap gap-1.5">
              {c.borders.length ? c.borders.map((b) => <Chip key={b} onClick={() => actions.onSelectCountry(b)}><Flag code={atlas.byId.get(b)?.cca2} className="h-3 w-4" />{name(atlas.byId.get(b))}</Chip>) : <span className="text-sm text-muted">{c.landlocked ? '—' : t('panel.noLandBorders')}</span>}
            </div>
          </div>
          {c.seas.length > 0 && (
            <div className="mt-3">
              <div className="mb-1.5 text-xs font-semibold text-muted">{t('panel.seas')}</div>
              <div className="flex flex-wrap gap-1.5">{fchips(c.seas)}</div>
            </div>
          )}
        </Section>

        <Section title={t('panel.physical')} icon={<Mountain className="h-3.5 w-3.5" />}>
          <dl className="mb-2">
            <Row k={t('panel.highest')} v={c.highest ? `${c.highest.name} (${tx.num(c.highest.elevation)} m)` : '—'} />
            <Row k={t('panel.landlocked')} v={c.landlocked ? t('common.yes') : t('common.no')} />
          </dl>
          {c.climate.length > 0 && (
            <div className="mb-3">
              <div className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-muted"><Thermometer className="h-3.5 w-3.5" />{t('panel.climate')}</div>
              <div className="flex h-2.5 overflow-hidden rounded-full">{c.climate.map((k) => <span key={k.k} style={{ width: `${k.p * 100}%`, background: koppenColor(k.k) }} title={`${k.k} ${Math.round(k.p * 100)}%`} />)}</div>
              <ul className="mt-2 space-y-0.5 text-xs">{c.climate.map((k) => <li key={k.k} className="flex justify-between"><span><span className="font-mono font-bold">{k.k}</span> · {tx.koppen(k.k)}</span><span className="text-muted">{Math.round(k.p * 100)}%</span></li>)}</ul>
            </div>
          )}
          {c.peaks.length > 0 && <Group label={t('panel.peaks')}>{c.peaks.map(feat).filter(Boolean).map((f) => <Chip key={f!.id} onClick={() => actions.onPoint(f!.lng, f!.lat, tx.fname(f))}>{tx.fname(f)} · {tx.num(f!.elevation ?? 0)} m</Chip>)}</Group>}
          {c.ranges.length > 0 && <Group label={t('panel.ranges')}>{fchips(c.ranges)}</Group>}
          {c.rivers.length > 0 && <Group label={t('panel.rivers')}>{fchips(c.rivers)}</Group>}
          {c.lakes.length > 0 && <Group label={t('panel.lakes')}>{fchips(c.lakes)}</Group>}
          {c.landscapes.length > 0 && <Group label={t('panel.landscapes')}>{fchips(c.landscapes)}</Group>}
          {c.islands.length > 0 && <Group label={t('panel.islands')}>{c.islands.map(feat).filter(Boolean).map((f) => <Chip key={f!.id} onClick={() => (f!.point ? actions.onPoint(f!.lng, f!.lat, tx.fname(f)) : actions.onFeature(f!))}>{tx.fname(f)}</Chip>)}</Group>}
          {c.landmarks.length > 0 && <Group label={t('panel.landmarks')}>{c.landmarks.map((l) => <Chip key={l.wiki} onClick={() => actions.onPoint(l.lng, l.lat, lang === 'nl' ? l.nl : l.en)}>{lang === 'nl' ? l.nl : l.en}</Chip>)}</Group>}
        </Section>

        <Section title={t('panel.extra')} icon={<Sparkles className="h-3.5 w-3.5" />}>
          <div className="mb-4 flex gap-4">
            <div className="h-24 w-24 shrink-0 rounded-xl bg-raised p-2 text-ocean"><Silhouette id={c.id} size={100} title={t('panel.silhouette')} /></div>
            <div className="min-w-0 text-sm">
              <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-muted"><FlagIcon className="h-3.5 w-3.5" />{t('panel.flag')}</div>
              <p className="text-muted">{t('panel.flagColors')}: <span className="font-semibold text-ink">{c.flagColors.map((k) => t(`color.${k}` as never)).join(', ') || '—'}</span></p>
              {meaning && <p className="mt-1">{meaning[lang]}</p>}
            </div>
          </div>
          {c.cities.length > 0 && <Group label={t('panel.cities')}>{c.cities.map((ci) => <Chip key={ci.name} title={ci.popYear ? `${ci.popSource} ${ci.popYear}` : 'GeoNames'} onClick={() => actions.onPoint(ci.lng, ci.lat, tx.city(ci))}><MapPin className="h-3 w-3" />{tx.city(ci)}{ci.pop ? <span className="font-normal text-faint">{tx.compact(ci.pop)}</span> : null}</Chip>)}</Group>}
          {rel.length > 0 && (
            <Group label={t('panel.relative')}>
              {rel.map((r) => <Chip key={r.id} onClick={() => actions.onSelectCountry(r.id)}><Navigation className="h-3 w-3" style={{ transform: `rotate(${['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].indexOf(r.dir) * 45}deg)` }} />{t('panel.dirOf', { country: name(atlas.byId.get(r.id)), dir: t(`dir.${r.dir}` as never) })}</Chip>)}
            </Group>
          )}
          {facts.length > 0 && (
            <div className="mt-3">
              <div className="mb-1.5 text-xs font-semibold text-muted">{t('panel.facts')}</div>
              <ul className="space-y-1.5 text-sm">{facts.map((f) => <li key={f} className="flex gap-2"><Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sand" />{f}</li>)}</ul>
            </div>
          )}
          <p className="mt-4 flex items-center gap-1.5 text-[11px] text-faint"><Clock className="h-3 w-3" /><Languages className="h-3 w-3" />{t('panel.sources')}</p>
        </Section>
        <div className="h-6" />
      </div>
    </article>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="mt-3">
      <div className="mb-1.5 text-xs font-semibold text-muted">{label}</div>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

/** "I've been here" and "wish list" toggles for Mijn reizen. */
function TravelButtons({ id }: { id: string }) {
  const { t } = useT();
  const state = useProgress((s) => travelState(s.travel, id));
  const set = useProgress((s) => s.setTravel);
  const btn = (on: boolean) => `flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-semibold transition ${on ? 'border-accent bg-accent/10 text-accent' : 'border-line text-muted hover:border-accent/50'}`;
  return (
    <div className="mx-5 mb-3 flex gap-2" data-testid="travel-buttons">
      <button type="button" className={btn(state === 'been')} aria-pressed={state === 'been'} onClick={() => set(id, state === 'been' ? 'none' : 'been')}><Plane className="h-4 w-4" />{t('travel.been')}</button>
      <button type="button" className={btn(state === 'wish')} aria-pressed={state === 'wish'} onClick={() => set(id, state === 'wish' ? 'none' : 'wish')}><Heart className="h-4 w-4" />{t('travel.wish')}</button>
    </div>
  );
}
