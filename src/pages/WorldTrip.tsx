import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CalendarClock, Check, Earth, Home, Image as ImageIcon, RotateCcw, Share2, Star, X } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT, type T } from '@/i18n';
import { useProgress } from '@/state/progress';
import { useGameScreen } from '@/hooks/useGameScreen';
import { useBackHandler } from '@/hooks/useBackHandler';
import { BackButton, Confetti, PageHeader, ProgressBar, toast } from '@/components/ui';
import { Flag } from '@/components/map/Silhouette';
import { WorldMap, type CountryMark, type MapLine, type MapMarker } from '@/components/map/WorldMap';
import { ChoiceQuestion } from '@/components/quiz/Questions';
import { checkAchievements } from '@/components/quiz/rewards';
import { distanceKm } from '@/lib/geo';
import { isNative } from '@/lib/native';
import { sfx } from '@/lib/sound';
import { APP_URL, shareText } from '@/lib/share';
import { shareImage, tripImage } from '@/lib/tripImage';
import type { ChoiceQ } from '@/lib/quiz/types';
import {
  STAKES, TRIP_BEST, TRIP_DAYS, TRIP_HOME, decodeTrip, encodeTrip, loadTrip, newTrip, saveTrip, sharedWon, tripAt, tripDegrees, tripOptions, tripPlace,
  tripQuestion, tripState, tripStops, tripTravel, tripUsed, tripXp, type SharedTrip, type Trip, type TripDir, type TripLeg, type TripOption, type TripStars,
} from '@/lib/worldTrip';

const dayText = (t: T['t'], n: number) => (n === 1 ? t('trip80.day1') : t('trip80.days', { n }));

/** Route lines between the stops, in the order they were visited. */
function useRoute(stops: string[]) {
  const atlas = useAtlas();
  const key = stops.join('-');
  return useMemo(() => {
    const places = stops.map((id) => tripPlace(atlas.byId.get(id)!));
    const lines: MapLine[] = places.slice(1).map((to, i) => ({ from: places[i], to }));
    const km = lines.reduce((a, l) => a + distanceKm(l.from, l.to), 0);
    return { places, lines, km };
  }, [atlas, key]); // eslint-disable-line react-hooks/exhaustive-deps
}

export default function WorldTripPage() {
  const atlas = useAtlas();
  const { t } = useT();
  const [params, setParams] = useSearchParams();
  const code = params.get('trip');
  const shared = useMemo(() => decodeTrip(atlas, code), [atlas, code]);
  const [trip, setTrip] = useState<Trip | null>(null);
  const [saved, setSaved] = useState<Trip | null>(() => loadTrip(atlas));
  const start = (dir: TripDir) => { const n = newTrip(dir); saveTrip(n); setTrip(n); };
  const toStart = () => { setTrip(null); setSaved(loadTrip(atlas)); };
  const closeShared = () => setParams({}, { replace: true });
  useBackHandler(!!trip && toStart);

  if (code) {
    return (
      <div>
        <PageHeader eyebrow={t('trip80.shared')} title={t('trip80.title')} icon={<Earth className="h-6 w-6" />} />
        {shared
          ? <TripResult result={shared} actions={<button className="btn-primary" onClick={closeShared} data-testid="trip-try"><Earth className="h-4 w-4" />{t('trip80.tryIt')}</button>} />
          : <div className="card card-pad space-y-4"><p>{t('trip80.badLink')}</p><button className="btn-primary" onClick={closeShared}>{t('trip80.tryIt')}</button></div>}
      </div>
    );
  }
  if (trip) return <TripGame key={trip.seed} initial={trip} onExit={toStart} />;
  return <TripStart saved={saved} onStart={start} onContinue={() => setTrip(saved)} />;
}

function TripStart({ saved, onStart, onContinue }: { saved: Trip | null; onStart: (d: TripDir) => void; onContinue: () => void }) {
  const atlas = useAtlas();
  const { t, name } = useT();
  const best = useProgress((s) => s.records[TRIP_BEST]?.value);
  const won = useProgress((s) => s.counters['trip80:won'] || 0);
  return (
    <div>
      <PageHeader eyebrow={t('nav.quizzes')} title={t('trip80.title')} subtitle={t('trip80.subtitle')} icon={<Earth className="h-6 w-6" />} />
      {saved && (
        <section className="card card-pad mb-5 flex flex-wrap items-center gap-4 border-accent/50" data-testid="trip-resume">
          <Flag code={atlas.byId.get(tripAt(saved))?.cca2} className="h-8 w-12 rounded" />
          <div className="min-w-0 flex-1">
            <h2 className="h-display text-xl">{t('trip80.resume')}</h2>
            <p className="text-sm text-muted">{t('trip80.resumeText', { country: name(atlas.byId.get(tripAt(saved))), n: TRIP_DAYS - tripUsed(saved) })}</p>
          </div>
          <button className="btn-primary" onClick={onContinue} data-testid="trip-continue">{t('trip80.continue')}<ArrowRight className="h-4 w-4" /></button>
        </section>
      )}
      <section className="card card-pad space-y-5">
        <ol className="space-y-3 text-[15px]">
          {(['trip80.how1', 'trip80.how2', 'trip80.how3'] as const).map((k, i) => (
            <li key={k} className="flex gap-3"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent/15 text-sm font-bold text-accent">{i + 1}</span><span>{t(k)}</span></li>
          ))}
        </ol>
        <div>
          <h2 className="label mb-2">{t('trip80.direction')}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {(['west', 'east'] as const).map((d) => (
              <button key={d} type="button" onClick={() => onStart(d)} data-testid={`trip-${d}`}
                className="flex items-center gap-3 rounded-2xl border-2 border-line p-4 text-left transition hover:border-accent/60 active:scale-[0.98]">
                {d === 'west' && <ArrowLeft className="h-6 w-6 shrink-0 text-accent" />}
                <span className="min-w-0 flex-1"><span className="block font-display text-lg font-semibold">{t(`trip80.${d}`)}</span><span className="block text-xs text-muted">{t(`trip80.${d}Hint`)}</span></span>
                {d === 'east' && <ArrowRight className="h-6 w-6 shrink-0 text-accent" />}
              </button>
            ))}
          </div>
          {saved && <p className="mt-2 text-xs text-muted">{t('trip80.newWarning')}</p>}
        </div>
        {best !== undefined && <p className="text-sm font-semibold text-accent" data-testid="trip-best">{t('trip80.best', { n: best })} · {t('trip80.wonN', { n: won })}</p>}
      </section>
    </div>
  );
}

function TripGame({ initial, onExit }: { initial: Trip; onExit: () => void }) {
  const atlas = useAtlas();
  const tx = useT();
  const { t, name } = tx;
  const [trip, setTrip] = useState(initial);
  // the answered question stays on screen until you travel on; the leg itself is stored at once
  const [answered, setAnswered] = useState<{ q: ChoiceQ; leg: TripLeg } | null>(null);
  const [showEnd, setShowEnd] = useState(false);
  const [xp, setXp] = useState(0);
  const asked = useRef(Date.now());
  const feedback = useRef<HTMLDivElement>(null);
  const state = tripState(trip);
  const stops = tripStops(trip);
  const used = tripUsed(trip);
  const left = Math.max(0, TRIP_DAYS - used);
  const around = Math.floor(tripDegrees(atlas, stops, trip.dir) / 3.6);
  const options = useMemo(() => (state === 'travelling' ? tripOptions(atlas, trip) : []), [atlas, trip, state]);
  const open = useMemo(() => (trip.pending ? tripQuestion(atlas, tx, trip, trip.pending) : null), [atlas, tx, trip]);
  const q = answered?.q ?? open;
  useGameScreen(!showEnd, `${trip.legs.length}-${trip.pending ?? ''}-${!!answered}`);
  useEffect(() => { if (answered) feedback.current?.scrollIntoView({ block: 'nearest' }); }, [answered]);

  const choose = (id: string) => {
    const next = { ...trip, pending: id };
    saveTrip(next);
    setTrip(next);
    asked.current = Date.now();
  };
  const answer = (correct: boolean, score: number) => {
    if (!open || !trip.pending || answered) return;
    const next = tripTravel(atlas, trip, trip.pending, correct);
    const st = useProgress.getState();
    for (const key of open.items) st.recordAnswer(key, { score, ms: Date.now() - asked.current, hints: 0 });
    if (correct) sfx.correct(); else sfx.wrong();
    setAnswered({ q: open, leg: next.legs[next.legs.length - 1] });
    setTrip(next);
    const end = tripState(next);
    saveTrip(end === 'travelling' ? next : null);
    if (end === 'travelling') return;
    const gained = tripXp(next);
    setXp(gained);
    st.addGameResult(gained, { 'trip80:done': 1, ...(end === 'won' ? { 'trip80:won': 1, ...(next.legs.every((l) => l.correct) ? { 'trip80:flawless': 1 } : {}) } : {}) });
    if (end === 'won') st.setRecord(TRIP_BEST, TRIP_DAYS - tripUsed(next));
  };
  const travelOn = () => {
    setAnswered(null);
    if (state === 'travelling') return;
    setShowEnd(true);
    window.scrollTo({ top: 0 });
    if (state === 'won') sfx.finish();
    checkAchievements(atlas);
  };

  if (showEnd) {
    const result: SharedTrip = { dir: trip.dir, used, stops: trip.legs.map((l) => ({ id: l.id, correct: l.correct })) };
    return (
      <div>
        <Confetti show={state === 'won'} />
        <BackButton className="mb-1" />
        <TripResult result={result} code={encodeTrip(trip)} xp={xp} actions={<button className="btn-secondary" onClick={onExit} data-testid="trip-again"><RotateCcw className="h-4 w-4" />{t('trip80.again')}</button>} />
      </div>
    );
  }

  const to = answered?.leg.id ?? trip.pending;
  return (
    <div className="mx-auto max-w-3xl" data-testid="trip-game">
      <div className="mb-3 flex items-center gap-3">
        <button className="btn-ghost h-10 w-10 shrink-0 p-0" onClick={onExit} aria-label={t('trip80.leave')}><X className="h-5 w-5" /></button>
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
            <span className={`flex items-center gap-1.5 font-display text-xl font-semibold tabular-nums ${left <= 10 ? 'text-bad' : ''}`} data-testid="trip-left"><CalendarClock className="h-5 w-5" />{left === 1 ? t('trip80.day1Left') : t('trip80.daysLeft', { n: left })}</span>
            <span className="text-xs font-semibold text-muted">{t('trip80.around', { pct: around })}</span>
          </div>
          <ProgressBar value={around / 100} label={t('trip80.progress')} />
        </div>
      </div>

      {q && to ? (
        <section className="card p-4 sm:p-6" data-testid="trip-question">
          <div className="label mb-2 flex items-center gap-2">{to === TRIP_HOME ? <Home className="h-3.5 w-3.5" /> : <Earth className="h-3.5 w-3.5" />}{t('trip80.legTo', { country: name(atlas.byId.get(to)) })}</div>
          <h2 className="h-display mb-4 text-xl sm:text-2xl">{q.title}</h2>
          <ChoiceQuestion q={q} answered={!!answered} practice={false} difficulty="medium" regionFocus={null} physGeoms={null} onSkip={() => {}} onAnswer={(r) => answer(r.correct, r.score)} />
          {answered && (
            <div ref={feedback} className="mt-4 scroll-mb-4 rounded-2xl bg-raised p-4" role="status" data-testid="trip-feedback">
              {q.explain && <p className="mb-3 text-sm text-muted">{q.explain}</p>}
              <LegDays leg={answered.leg} />
              <button className="btn-primary mt-4 w-full justify-center" onClick={travelOn} data-testid="trip-next">{state === 'travelling' ? t('trip80.next') : t('trip80.arrive')}<ArrowRight className="h-4 w-4" /></button>
            </div>
          )}
        </section>
      ) : (
        <Choose trip={trip} stops={stops} options={options} onChoose={choose} />
      )}
    </div>
  );
}

function Stars({ n }: { n: TripStars }) {
  const { t } = useT();
  return <span className="inline-flex" role="img" aria-label={t('trip80.stars', { n })}>{[1, 2, 3].map((i) => <Star key={i} className={`h-3.5 w-3.5 ${i <= n ? 'fill-warn text-warn' : 'text-line'}`} />)}</span>;
}

/** How the days of a leg add up. */
function LegDays({ leg }: { leg: TripLeg }) {
  const { t } = useT();
  const sign = (n: number) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);
  const rows: { label: string; days: number }[] = [
    { label: leg.correct ? t('trip80.right') : t('trip80.wrong'), days: leg.answer },
    ...(leg.dateLine ? [{ label: t('trip80.dateLine'), days: leg.dateLine }] : []),
    ...(leg.event ? [{ label: t(`trip80.ev.${leg.event.id}`), days: leg.event.days }] : []),
  ];
  return (
    <dl className="space-y-1.5 text-sm">
      <div className="flex justify-between"><dt>{t('trip80.travel')}</dt><dd className="tabular-nums">{dayText(t, leg.base)}</dd></div>
      {rows.filter((r) => r.days !== 0).map((r) => <div key={r.label} className={`flex justify-between font-semibold ${r.days < 0 ? 'text-good' : 'text-bad'}`}><dt>{r.label}</dt><dd className="tabular-nums">{sign(r.days)}</dd></div>)}
      <div className="flex justify-between border-t border-line pt-1.5 font-bold"><dt>{t('trip80.total')}</dt><dd className="tabular-nums" data-testid="trip-leg-days">{dayText(t, leg.days)}</dd></div>
    </dl>
  );
}

function Choose({ trip, stops, options, onChoose }: { trip: Trip; stops: string[]; options: TripOption[]; onChoose: (id: string) => void }) {
  const atlas = useAtlas();
  const { t, name, km } = useT();
  const here = atlas.byId.get(tripAt(trip))!;
  const route = useRoute(stops);
  const map = useMemo(() => {
    const marks: Record<string, CountryMark> = {};
    for (const id of stops) marks[id] = 'route';
    for (const o of options) marks[o.country.id] = 'target';
    marks[here.id] = 'start';
    const from = tripPlace(here);
    const lines: MapLine[] = [...route.lines, ...options.map((o) => ({ from, to: tripPlace(o.country), dashed: true }))];
    const markers: MapMarker[] = options.map((o) => { const [lng, lat] = tripPlace(o.country); return { id: o.country.id, lng, lat, kind: 'dot', label: name(o.country) }; });
    return { marks, lines, markers, focus: [here.id, ...options.map((o) => o.country.id)] };
  }, [stops.join('-'), options, route, here, name]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section data-testid="trip-choose">
      <div className="card overflow-hidden">
        <div className="h-[34dvh] min-h-[220px]">
          <WorldMap layer="plain" quiz showLabels={false} marks={map.marks} lines={map.lines} markers={map.markers} focusIds={map.focus} focusMaxZoom={5} ariaLabel={t('trip80.route')} />
        </div>
      </div>
      <h1 className="h-display my-3 flex items-center gap-2 text-lg sm:text-xl"><Flag code={here.cca2} className="h-5 w-7 shrink-0 rounded-sm" />{t('trip80.where', { country: name(here) })}</h1>
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((o) => (
          <button key={o.country.id} type="button" onClick={() => onChoose(o.country.id)} data-testid={`trip-to-${o.country.id}`}
            className={`flex items-center gap-3 rounded-2xl border-2 bg-surface px-3 py-2.5 text-left transition hover:border-accent/60 active:scale-[0.98] ${o.home ? 'border-accent' : 'border-line'}`}>
            <Flag code={o.country.cca2} className="h-7 w-10 shrink-0 rounded" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{o.home ? <><Home className="mr-1 inline h-4 w-4 text-accent" />{t('trip80.home')}</> : name(o.country)}</span>
              <span className="block truncate text-xs text-muted">{o.home ? t('trip80.homeHint', { country: name(here) }) : km(o.km)}</span>
            </span>
            <span className="shrink-0 text-right">
              <span className="flex items-center justify-end gap-1.5 font-bold tabular-nums"><Stars n={o.stars} />{dayText(t, o.base)}</span>
              <span className="block text-xs text-muted">{t('trip80.stakes', { save: Math.min(STAKES[o.stars].save, o.base - 1), cost: STAKES[o.stars].cost })}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

/** The finished trip: outcome, route map and stops. Also what friends see when they open a shared link. */
function TripResult({ result, code, xp, actions }: { result: SharedTrip; code?: string; xp?: number; actions: ReactNode }) {
  const atlas = useAtlas();
  const tx = useT();
  const { t, name, km } = tx;
  const stops = useMemo(() => [TRIP_HOME, ...result.stops.map((s) => s.id)], [result]);
  const route = useRoute(stops);
  const [copied, setCopied] = useState(false);
  const last = stops[stops.length - 1];
  const won = sharedWon(result);
  const late = !won && last === TRIP_HOME;
  const right = result.stops.filter((s) => s.correct).length;
  const pct = Math.floor(tripDegrees(atlas, stops, result.dir) / 3.6);
  const title = won ? t('trip80.won', { n: result.used }) : late ? t('trip80.late') : t('trip80.stranded', { country: name(atlas.byId.get(last)) });
  const text = won ? t('trip80.wonText', { n: dayText(t, TRIP_DAYS - result.used) }) : late ? t('trip80.lateText', { n: result.used }) : t('trip80.strandedText', { pct });
  const marks = useMemo(() => Object.fromEntries(stops.map((id) => [id, id === TRIP_HOME ? 'start' : 'route'])) as Record<string, CountryMark>, [stops]);
  const markers = useMemo<MapMarker[]>(() => stops.slice(last === TRIP_HOME ? 1 : 0).map((id, i) => { const [lng, lat] = tripPlace(atlas.byId.get(id)!); return { id: `${i}-${id}`, lng, lat, kind: 'dot' }; }), [atlas, stops, last]);

  const share = async () => {
    const grid = result.stops.map((s) => (s.correct ? '🟩' : '🟥')).join('');
    const line = won ? t('trip80.shareWon', { n: result.used }) : t('trip80.shareLost');
    const r = await shareText(`🌍 GeoAtlas · ${t('trip80.title')}\n${line} · ${right}/${result.stops.length}\n${grid}`, `${APP_URL}/world-trip?trip=${code}`);
    setCopied(r === 'copied');
    if (r === 'failed') toast({ tone: 'error', title: t('trip80.shareFailed') });
  };
  const picture = async () => {
    const blob = await tripImage(atlas, stops, { title: 'GeoAtlas', result: title, detail: `${right}/${result.stops.length} · ${km(route.km)}`, url: APP_URL.replace('https://', '') }).catch(() => null);
    if (blob) await shareImage(blob, 'geoatlas-80.png'); else toast({ tone: 'error', title: t('trip80.imageFailed') });
  };

  return (
    <div className="mx-auto max-w-4xl space-y-4" data-testid="trip-result">
      <section className="card overflow-hidden">
        <div className="p-4 sm:p-6">
          <h1 className="h-display text-2xl sm:text-3xl" role="status">{title}</h1>
          <p className="mt-1 text-muted">{text}{xp ? <span className="ml-2 font-semibold text-accent">+{xp} XP</span> : null}</p>
        </div>
        {/* the whole world in view: the route goes all the way around */}
        <div className="aspect-[2/1] w-full border-y border-line">
          <WorldMap layer="plain" showLabels={false} marks={marks} lines={route.lines} markers={markers} ariaLabel={t('trip80.route')} />
        </div>
        <dl className="grid grid-cols-3 divide-x divide-line text-center">
          {([['trip80.stat.countries', new Set(stops).size - 1], ['trip80.stat.correct', `${right}/${result.stops.length}`], ['trip80.stat.km', km(route.km)]] as const).map(([k, v]) => (
            <div key={k} className="p-3"><dd className="font-display text-lg font-semibold tabular-nums sm:text-xl">{v}</dd><dt className="text-xs text-muted">{t(k)}</dt></div>
          ))}
        </dl>
        <div className="flex flex-wrap gap-2 border-t border-line p-4">
          {code && <button className="btn-primary" onClick={share} data-testid="trip-share"><Share2 className="h-4 w-4" />{copied ? t('share.copied') : t('trip80.share')}</button>}
          {/* the Android app can't save or share files from its web view; there the link shows the map */}
          {code && !isNative && <button className="btn-secondary" onClick={picture} data-testid="trip-image"><ImageIcon className="h-4 w-4" />{t('trip80.image')}</button>}
          {actions}
        </div>
      </section>
      <section className="card p-4 sm:p-5">
        <h2 className="label mb-3">{t(code ? 'trip80.route' : 'trip80.theRoute')}</h2>
        <ol className="grid gap-1.5 sm:grid-cols-2">
          {result.stops.map((s, i) => (
            <li key={i} className="flex items-center gap-3 rounded-xl bg-raised px-3 py-2 text-sm">
              <span className="w-5 text-center font-mono text-xs text-muted">{i + 1}</span>
              <Flag code={atlas.byId.get(s.id)?.cca2} className="h-4 w-6 shrink-0 rounded-sm" />
              <span className="min-w-0 flex-1 truncate font-semibold">{name(atlas.byId.get(s.id))}</span>
              {s.correct ? <Check className="h-4 w-4 text-good" aria-label={t('trip80.right')} /> : <X className="h-4 w-4 text-bad" aria-label={t('trip80.wrong')} />}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
