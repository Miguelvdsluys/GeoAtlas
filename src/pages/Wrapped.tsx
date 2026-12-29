import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Check, ChevronLeft, ChevronRight, RotateCcw, Share2, Sparkles, X } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import type { AtlasData } from '@/data/types';
import { useGoBack } from '@/hooks/useGoBack';
import { useT } from '@/i18n';
import { useProgress, progressSnapshot } from '@/state/progress';
import { useAuth } from '@/state/auth';
import { useReducedMotion } from '@/state/settings';
import { AnimatedNumber, Confetti, Ring } from '@/components/ui';
import { Flag } from '@/components/map/Silhouette';
import { WorldMap } from '@/components/map/WorldMap';
import { computeWrapped, dayOptions, hardestOptions, timeFacts, wrappedSeason, wrappedSeenKey, wrappedYear, wrappedYears, type Wrapped } from '@/lib/wrapped';
import { seeded } from '@/lib/random';
import { shareText } from '@/lib/share';
import { sfx } from '@/lib/sound';

type T = ReturnType<typeof useT>;
interface SlideDef { id: string; bg: string; emoji: string[]; render: () => ReactNode }

const personaName = (w: Wrapped, tx: T) => (w.persona.startsWith('cont:') ? tx.t('wrapped.persona.cont', { continent: tx.continent(w.persona.slice(5)) }) : tx.t(`wrapped.persona.${w.persona}` as never));
const PERSONA_EMOJI: Record<string, string> = { flags: '🚩', capitals: '🏛️', maps: '🗺️', shapes: '🧩', speed: '⚡', night: '🦉', early: '🐦', traveller: '🧳', steady: '🐢', social: '🏟️', allround: '🌟', cont: '🧭' };

export default function WrappedPage() {
  const atlas = useAtlas();
  const tx = useT();
  const { t } = tx;
  const [params] = useSearchParams();
  const year = Number(params.get('year')) || wrappedYear();
  const updatedAt = useProgress((s) => s.updatedAt);
  const user = useAuth((s) => s.user);
  const w = useMemo(() => computeWrapped(progressSnapshot(), atlas, year), [atlas, year, updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const [i, setI] = useState(0);
  const [shared, setShared] = useState<string | null>(null);
  const reduced = useReducedMotion();
  const back = useGoBack();

  // once opened, the overview moves from the dashboard to the profile
  useEffect(() => {
    const st = useProgress.getState();
    if (!st.counters[wrappedSeenKey(year)]) st.bumpCounter(wrappedSeenKey(year));
  }, [year]);

  const slides = useMemo<SlideDef[]>(() => buildSlides(w, atlas, tx, user?.name ?? null), [w, atlas, tx, user?.name]);
  const last = slides.length - 1;
  const go = (d: number) => setI((n) => Math.max(0, Math.min(last, n + d)));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  // swipe left or right to move between the screens
  const start = useRef<number | null>(null);
  const slide = slides[Math.min(i, last)];
  const share = async () => setShared(await shareText(wrappedShareText(w, tx)));
  return (
    <div className="mx-auto max-w-md">
      <Confetti show={slide.id === 'end'} />
      <div className="mb-3 flex items-center justify-between">
        <button type="button" className="btn-ghost h-10 w-10 p-0" onClick={back} aria-label={t('common.close')}><X className="h-5 w-5" /></button>
        <span className="label">{t('wrapped.title', { year })}</span>
        <span className="w-10" />
      </div>
      <div className={`relative overflow-hidden rounded-3xl bg-gradient-to-br ${slide.bg} text-white shadow-lift transition-colors duration-700`} data-testid="wrapped"
        onPointerDown={(e) => { start.current = e.clientX; }}
        onPointerUp={(e) => { if (start.current !== null && Math.abs(e.clientX - start.current) > 60) go(e.clientX < start.current ? 1 : -1); start.current = null; }}>
        <Floaters emoji={slide.emoji} key={`f-${slide.id}`} />
        <div className="absolute inset-x-3 top-3 z-10 flex gap-1" aria-hidden>
          {slides.map((s, k) => <span key={s.id} className={`h-1 flex-1 rounded-full transition-colors ${k <= i ? 'bg-white' : 'bg-white/25'}`} />)}
        </div>
        <AnimatePresence mode="wait">
          <motion.div key={slide.id} initial={reduced ? false : { opacity: 0, scale: 0.96, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={reduced ? undefined : { opacity: 0, scale: 1.03, y: -16 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-[5] flex min-h-[72vh] flex-col justify-center px-6 pb-20 pt-12" data-testid={`wrapped-${slide.id}`}>
            {slide.render()}
          </motion.div>
        </AnimatePresence>
        <div className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-between gap-2 p-4">
          <button type="button" className="grid h-11 w-11 place-items-center rounded-full bg-white/15 backdrop-blur disabled:opacity-30" onClick={() => go(-1)} disabled={i === 0} aria-label={t('common.previous')}><ChevronLeft className="h-5 w-5" /></button>
          {i === last ? (
            <div className="flex gap-2">
              <button type="button" className="btn-secondary border-white/30 bg-white/10 text-white" onClick={() => setI(0)}><RotateCcw className="h-4 w-4" />{t('wrapped.again')}</button>
              <button type="button" className="btn-primary bg-white text-navy hover:bg-white/90" onClick={share} data-testid="wrapped-share"><Share2 className="h-4 w-4" />{shared === 'copied' ? t('share.copied') : t('wrapped.share')}</button>
            </div>
          ) : <span className="text-sm font-semibold text-white/70">{i + 1}/{slides.length}</span>}
          <button type="button" className="grid h-11 w-11 place-items-center rounded-full bg-white text-navy shadow-lift disabled:opacity-30" onClick={() => go(1)} disabled={i === last} aria-label={t('common.next')}><ChevronRight className="h-5 w-5" /></button>
        </div>
      </div>
    </div>
  );
}

/** Emoji that drift slowly over the background of a screen. */
function Floaters({ emoji }: { emoji: string[] }) {
  const reduced = useReducedMotion();
  const items = useMemo(() => Array.from({ length: 9 }, (_, k) => ({ k, e: emoji[k % emoji.length], x: 5 + ((k * 37) % 90), y: 10 + ((k * 53) % 80), d: 6 + (k % 4) * 2, s: 18 + (k % 3) * 10 })), [emoji]);
  if (reduced) return null;
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {items.map((it) => (
        <motion.span key={it.k} className="absolute opacity-25" style={{ left: `${it.x}%`, top: `${it.y}%`, fontSize: it.s }}
          initial={{ y: 30, opacity: 0, rotate: -10 }} animate={{ y: [-10, 10, -10], opacity: 0.28, rotate: [-8, 8, -8] }} transition={{ duration: it.d, repeat: Infinity, ease: 'easeInOut', delay: it.k * 0.15 }}>
          {it.e}
        </motion.span>
      ))}
    </div>
  );
}

const Pop = ({ children, delay = 0, className = '' }: { children: ReactNode; delay?: number; className?: string }) => {
  const reduced = useReducedMotion();
  return <motion.div className={className} initial={reduced ? false : { opacity: 0, y: 18, scale: 0.92 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>{children}</motion.div>;
};
const Lead = ({ children }: { children: ReactNode }) => <Pop><p className="text-lg font-medium text-white/80">{children}</p></Pop>;
const Big = ({ value, format, label, delay = 0.2 }: { value: number; format?: (n: number) => string; label: string; delay?: number }) => (
  <Pop delay={delay}><div className="font-display text-6xl font-semibold leading-none tabular-nums"><AnimatedNumber value={value} format={format} duration={1.4} /></div><div className="mt-2 text-white/75">{label}</div></Pop>
);

/** A question first: pick an answer, then the real number is revealed. */
function Guess<V extends string | number>({ question, options, answer, label, children, onAnswer }: {
  question: string; options: { v: V; label: ReactNode }[]; answer: V; label?: (v: V) => string; children: (picked: V) => ReactNode; onAnswer?: (ok: boolean) => void;
}) {
  const { t } = useT();
  const [picked, setPicked] = useState<V | null>(null);
  return (
    <>
      <Lead>{question}</Lead>
      {picked === null ? (
        <div className="mt-6 grid gap-2.5" role="group" aria-label={question}>
          {options.map((o, k) => (
            <Pop key={String(o.v)} delay={0.15 + k * 0.08}>
              <button type="button" data-testid="wrapped-option" className="w-full rounded-2xl border-2 border-white/30 bg-white/10 px-4 py-3.5 text-left text-lg font-semibold backdrop-blur transition hover:scale-[1.02] hover:bg-white/20 active:scale-95"
                onClick={(e) => { e.stopPropagation(); setPicked(o.v); const ok = o.v === answer; onAnswer?.(ok); if (ok) sfx.correct(); else sfx.wrong(); }}>
                {o.label}
              </button>
            </Pop>
          ))}
          <p className="mt-1 text-sm text-white/60">{t('wrapped.tapGuess')}</p>
        </div>
      ) : (
        <div className="mt-6" data-testid="wrapped-reveal">
          <Pop><span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold ${picked === answer ? 'bg-good text-white' : 'bg-white/20'}`}>
            {picked === answer ? <><Check className="h-4 w-4" />{t('wrapped.right')}</> : t('wrapped.wrongGuess', { guess: label ? label(picked) : String(picked) })}
          </span></Pop>
          <div className="mt-5">{children(picked)}</div>
        </div>
      )}
    </>
  );
}

/** Every day of the year as a square; the days you played light up one after another. */
function YearGrid({ year, active }: { year: number; active: string[] }) {
  const reduced = useReducedMotion();
  const set = new Set(active);
  const first = new Date(year, 0, 1);
  const offset = (first.getDay() + 6) % 7;
  const n = Math.round((Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86400000);
  const cells = Array.from({ length: offset + n }, (_, k) => {
    if (k < offset) return null;
    const d = new Date(year, 0, 1 + k - offset);
    return `${year}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  return (
    <div className="grid grid-flow-col grid-rows-7 gap-[2px]" aria-hidden>
      {cells.map((d, k) => d ? (
        <motion.span key={d} className={`h-[5px] w-[5px] rounded-[1px] sm:h-[6px] sm:w-[6px] ${set.has(d) ? 'bg-sand' : 'bg-white/15'}`}
          initial={reduced || !set.has(d) ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.3 + (k / cells.length) * 1.4, duration: 0.2 }} />
      ) : <span key={`e${k}`} />)}
    </div>
  );
}

/** Tap the month you think was your best; then all bars grow to their real height. */
function MonthBars({ w, tx }: { w: Wrapped; tx: T }) {
  const { t } = tx;
  const reduced = useReducedMotion();
  const [picked, setPicked] = useState<number | null>(null);
  const max = Math.max(1, ...w.months);
  const best = w.bestMonth?.month ?? 0;
  const short = (m: number) => tx.date(`${w.year}-${String(m).padStart(2, '0')}-15`, { month: 'short' }).replace('.', '');
  return (
    <>
      <Lead>{picked === null ? t('wrapped.monthQ') : picked === best ? t('wrapped.monthRight') : t('wrapped.monthWrong', { month: tx.date(`${w.year}-${String(best).padStart(2, '0')}-15`, { month: 'long' }) })}</Lead>
      <div className="mt-6 flex h-48 items-end gap-1.5" role="group" aria-label={t('wrapped.monthQ')}>
        {w.months.map((xp, k) => {
          const m = k + 1;
          const h = picked === null ? 45 : Math.max(4, (xp / max) * 100);
          return (
            <button key={m} type="button" data-testid={`wrapped-month-${m}`} disabled={picked !== null} onClick={(e) => { e.stopPropagation(); setPicked(m); if (m === best) sfx.correct(); else sfx.wrong(); }}
              className="flex h-full flex-1 flex-col items-center justify-end gap-1" aria-label={short(m)}>
              <motion.span className={`w-full rounded-t-md ${picked !== null && m === best ? 'bg-sand' : picked === m ? 'bg-white' : 'bg-white/35'}`}
                initial={false} animate={{ height: `${h}%` }} transition={{ duration: reduced ? 0 : 0.8, delay: reduced ? 0 : k * 0.04, ease: [0.22, 1, 0.36, 1] }} />
              <span className="text-[10px] font-semibold text-white/70">{short(m).slice(0, 3)}</span>
            </button>
          );
        })}
      </div>
      {picked !== null && w.bestMonth && <Pop delay={0.6}><p className="mt-4 text-white/80">{t('wrapped.monthXp', { xp: tx.num(w.bestMonth.xp) })}</p></Pop>}
    </>
  );
}

/** Tap the card to turn it over and see your geo personality. */
function PersonaCard({ w, tx }: { w: Wrapped; tx: T }) {
  const { t } = tx;
  const [open, setOpen] = useState(false);
  const reduced = useReducedMotion();
  const key = w.persona.startsWith('cont:') ? 'cont' : w.persona;
  return (
    <>
      <Lead>{t('wrapped.personaLead')}</Lead>
      <div className="mt-6" style={{ perspective: 900 }}>
        <motion.button type="button" data-testid="wrapped-persona-card" onClick={(e) => { e.stopPropagation(); if (!open) { setOpen(true); sfx.unlock(); } }}
          className="relative h-64 w-full" style={{ transformStyle: 'preserve-3d' }} animate={{ rotateY: open ? 180 : 0 }} transition={{ duration: reduced ? 0 : 0.7, ease: [0.22, 1, 0.36, 1] }}
          aria-label={open ? personaName(w, tx) : t('wrapped.personaTap')}>
          <span className="absolute inset-0 grid place-items-center rounded-3xl border-2 border-white/40 bg-white/10 backdrop-blur" style={{ backfaceVisibility: 'hidden' }}>
            <span><span className="block text-6xl">❓</span><span className="mt-3 block font-semibold">{t('wrapped.personaTap')}</span></span>
          </span>
          <span className="absolute inset-0 grid place-items-center rounded-3xl bg-white p-5 text-navy" style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}>
            <span>
              <span className="block text-6xl">{PERSONA_EMOJI[key] ?? '🌍'}</span>
              <span className="mt-2 block font-display text-3xl font-semibold">{personaName(w, tx)}</span>
              <span className="mt-2 block text-sm text-navy/70">{w.persona.startsWith('cont:') ? t('wrapped.personaText.cont') : t(`wrapped.personaText.${w.persona}` as never)}</span>
            </span>
          </span>
        </motion.button>
      </div>
    </>
  );
}

function buildSlides(w: Wrapped, atlas: AtlasData, tx: T, userName: string | null): SlideDef[] {
  const { t, num, name } = tx;
  const year = w.year;
  const rng = seeded(`wrapped:${year}:${w.days}:${w.xp}`);
  const s: SlideDef[] = [];
  s.push({ id: 'intro', bg: 'from-[#0b1b2b] via-[#1d4e89] to-[#6d3fc0]', emoji: ['🌍', '✈️', '🗺️', '🧭', '⭐'], render: () => <>
    <Pop><motion.div className="text-7xl" animate={{ rotate: [0, 360] }} transition={{ duration: 12, repeat: Infinity, ease: 'linear' }}>🌍</motion.div></Pop>
    <Pop delay={0.15}><div className="label mt-6 text-white/60">GeoAtlas · {t('wrapped.title', { year })}</div></Pop>
    <Pop delay={0.3}><h1 className="h-display mt-2 text-5xl leading-tight">{t('wrapped.introTitle', { year })}</h1></Pop>
    <Pop delay={0.45}><p className="mt-4 max-w-sm text-lg text-white/80">{userName ? t('wrapped.introName', { name: userName }) : t('wrapped.intro')}</p></Pop>
    <Pop delay={0.9}><p className="mt-8 flex items-center gap-2 text-sm font-semibold text-sand"><Sparkles className="h-4 w-4" />{t('wrapped.introHint')}</p></Pop>
  </> });
  if (!w.days) {
    s.push({ id: 'empty', bg: 'from-[#1d4e89] to-[#0b1b2b]', emoji: ['🌱'], render: () => <p className="text-xl">{t('wrapped.empty', { year })}</p> });
    return s;
  }
  const opts = dayOptions(w.days, rng);
  s.push({ id: 'days', bg: 'from-[#1d4e89] to-[#2a9d8f]', emoji: ['📅', '🔥', '✨'], render: () => (
    <Guess question={t('wrapped.daysQ', { year })} options={opts.map((v) => ({ v, label: t('wrapped.nDays', { n: num(v) }) }))} answer={w.days} label={(v) => t('wrapped.nDays', { n: num(v) })}>
      {() => <>
        <Big value={w.days} label={t('wrapped.days')} />
        <Pop delay={0.4} className="mt-6"><YearGrid year={year} active={w.activeDays} /></Pop>
        <Pop delay={1.8}><p className="mt-4 text-white/80">🔥 {t('wrapped.runText', { n: w.longestRun })}</p></Pop>
      </>}
    </Guess>
  ) });
  const facts = timeFacts(w.minutes);
  s.push({ id: 'time', bg: 'from-[#2a9d8f] to-[#264653]', emoji: ['⏱️', '🎬', '✈️', '☕'], render: () => <>
    <Lead>{t('wrapped.timeLead')}</Lead>
    <div className="mt-5"><Big value={w.minutes} format={(v) => num(Math.round(v))} label={t('wrapped.minutes')} /></div>
    <ul className="mt-6 space-y-2.5">
      {facts.map((f, k) => <Pop key={f.key} delay={0.8 + k * 0.25}><li className="flex items-center gap-3 rounded-2xl bg-white/10 px-4 py-2.5 text-base backdrop-blur"><span className="text-2xl">{{ film: '🎬', flight: '✈️', walk: '🚶', coffee: '☕' }[f.key]}</span>{t(`wrapped.fact.${f.key}` as never, { n: num(f.n) })}</li></Pop>)}
    </ul>
  </> });
  s.push({ id: 'months', bg: 'from-[#e76f51] to-[#9c2f4a]', emoji: ['📈', '🏆', '⭐'], render: () => <MonthBars w={w} tx={tx} /> });
  const acc = w.answers ? w.correct / w.answers : 0;
  s.push({ id: 'answers', bg: 'from-[#264653] to-[#1d4e89]', emoji: ['✅', '🎯', '💡'], render: () => <>
    <Lead>{t('wrapped.answersLead')}</Lead>
    <div className="mt-6 flex items-center gap-6">
      <Pop delay={0.2}><Ring value={acc} size={132} stroke={12} color="#e9d8b4"><div><div className="font-display text-3xl font-semibold"><AnimatedNumber value={acc * 100} format={(v) => `${Math.round(v)}%`} /></div><div className="text-[10px] font-bold uppercase tracking-widest text-white/60">{t('wrapped.accuracy')}</div></div></Ring></Pop>
      <div className="space-y-4">
        <Big value={w.correct} format={(v) => num(Math.round(v))} label={t('wrapped.rightAnswers')} delay={0.4} />
        <Pop delay={0.7}><div className="text-white/75">{t('wrapped.ofAnswers', { n: num(w.answers), q: num(w.quizzes) })}</div></Pop>
      </div>
    </div>
  </> });
  if (w.topModes.length) s.push({ id: 'podium', bg: 'from-[#f4a261] to-[#e76f51]', emoji: ['🥇', '🥈', '🥉'], render: () => {
    const order = [1, 0, 2].filter((k) => w.topModes[k]);
    const height = [100, 72, 52];
    return <>
      <Lead>{t('wrapped.podiumLead')}</Lead>
      <div className="mt-8 flex h-56 items-end justify-center gap-3">
        {order.map((k, n) => (
          <motion.div key={k} className="flex h-full w-1/3 flex-col items-center justify-end" initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 + (2 - k) * 0.35, duration: 0.5 }}>
            <span className="mb-1 text-center text-sm font-semibold leading-tight">{t(`mode.${w.topModes[k].mode}.name` as never)}</span>
            <span className="mb-2 text-xs text-white/75">{w.topModes[k].n}×</span>
            <span className="grid w-full place-items-start justify-center rounded-t-xl bg-white/25 pt-2 text-3xl backdrop-blur" style={{ height: `${height[k] * 0.7}%` }}>{['🥇', '🥈', '🥉'][k]}</span>
            <span className="sr-only">{n}</span>
          </motion.div>
        ))}
      </div>
    </>;
  } });
  const knownFills = Object.fromEntries(w.knownIds.map((id) => [id, '#e9d8b4']));
  s.push({ id: 'map', bg: 'from-[#0077b6] to-[#264653]', emoji: ['🗺️', '📍', '🌐'], render: () => <>
    <Lead>{t('wrapped.knownLead', { year })}</Lead>
    <div className="mt-3"><Big value={w.known} label={t('wrapped.knownOf', { total: atlas.playable.length })} /></div>
    <Pop delay={0.5} className="mt-5 overflow-hidden rounded-2xl bg-white/90">
      <div className="pointer-events-none aspect-[2/1]"><WorldMap layer="plain" fills={knownFills} interactive={false} showLabels={false} graticule={false} ariaLabel={t('wrapped.known')} /></div>
    </Pop>
    {w.topContinent && <Pop delay={0.9}><p className="mt-4 text-white/85">💪 {t('wrapped.topContinent', { continent: tx.continent(w.topContinent) })}</p></Pop>}
  </> });
  if (w.hardest) {
    const hard = w.hardest;
    const options = hardestOptions(atlas, hard.id, rng);
    s.push({ id: 'hardest', bg: 'from-[#9c2f4a] to-[#6d3fc0]', emoji: ['😵', '🤔', '❌'], render: () => (
      <Guess question={t('wrapped.hardestQ')} answer={hard.id} label={(id) => name(atlas.byId.get(id))}
        options={options.map((id) => ({ v: id, label: <span className="flex items-center gap-3"><Flag code={atlas.byId.get(id)?.cca2} className="h-6 w-9 rounded" />{name(atlas.byId.get(id))}</span> }))}>
        {() => <Pop><div className="flex items-center gap-4 rounded-2xl bg-white/10 p-4 backdrop-blur">
          <Flag code={atlas.byId.get(hard.id)?.cca2} className="h-12 w-[72px] rounded-md" />
          <div><div className="font-display text-2xl font-semibold">{name(atlas.byId.get(hard.id))}</div><div className="text-white/75">{t('wrapped.hardestN', { n: hard.n })}</div><div className="mt-1 text-sm text-sand">{t('wrapped.hardestTip')}</div></div>
        </div></Pop>}
      </Guess>
    ) });
  }
  s.push({ id: 'persona', bg: 'from-[#6d3fc0] to-[#1d4e89]', emoji: ['✨', '🔮', '💫'], render: () => <PersonaCard w={w} tx={tx} /> });
  const tiles = [
    { e: '📆', v: w.daily.n, l: t('wrapped.daily', { pct: Math.round(w.daily.avg * 100) }) },
    { e: '🌡️', v: w.hotcold, l: t('wrapped.hotcold') },
    { e: '🏅', v: w.badges, l: t('wrapped.badges') },
    { e: '⚡', v: w.xp, l: 'XP' },
  ];
  s.push({ id: 'games', bg: 'from-[#2a9d8f] to-[#0077b6]', emoji: ['🎮', '🏅', '🌡️'], render: () => <>
    <Lead>{t('wrapped.gamesLead')}</Lead>
    <div className="mt-6 grid grid-cols-2 gap-3">
      {tiles.map((x, k) => (
        <Pop key={x.l} delay={0.2 + k * 0.15}><div className="rounded-2xl bg-white/12 p-4 backdrop-blur" style={{ background: 'rgba(255,255,255,0.12)' }}>
          <div className="text-3xl">{x.e}</div>
          <div className="mt-2 font-display text-3xl font-semibold tabular-nums"><AnimatedNumber value={x.v} format={(v) => num(Math.round(v))} /></div>
          <div className="text-sm leading-tight text-white/75">{x.l}</div>
        </div></Pop>
      ))}
    </div>
  </> });
  if (w.travelTotal) s.push({ id: 'travel', bg: 'from-[#0077b6] to-[#00b4d8]', emoji: ['🧳', '✈️', '🏝️'], render: () => <>
    <Lead>{t('wrapped.travelLead')}</Lead>
    <div className="mt-5 grid grid-cols-2 gap-4"><Big value={w.travelTotal} label={t('wrapped.travelTotal')} />{w.travelNew > 0 && <Big value={w.travelNew} format={(v) => `+${Math.round(v)}`} label={t('wrapped.travelNew', { year })} delay={0.4} />}</div>
    <Pop delay={0.8}><Link to="/travels" className="mt-6 inline-flex items-center gap-1.5 font-semibold text-white underline-offset-4 hover:underline" onClick={(e) => e.stopPropagation()}>{t('wrapped.toTravels')}<ArrowRight className="h-4 w-4" /></Link></Pop>
  </> });
  s.push({ id: 'end', bg: 'from-[#0b1b2b] via-[#6d3fc0] to-[#e76f51]', emoji: ['🎉', '🥳', '🌍', '⭐'], render: () => <>
    <Pop><div className="text-6xl">🎉</div></Pop>
    <Pop delay={0.15}><h2 className="h-display mt-4 text-4xl">{t('wrapped.endTitle', { year })}</h2></Pop>
    <Pop delay={0.3} className="mt-5 rounded-3xl bg-white p-5 text-navy shadow-lift">
      <div className="label text-navy/60">{t('wrapped.title', { year })}</div>
      <div className="mt-1 font-display text-2xl font-semibold">{PERSONA_EMOJI[w.persona.startsWith('cont:') ? 'cont' : w.persona]} {personaName(w, tx)}</div>
      <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
        <div><div className="font-display text-2xl font-semibold">{num(w.days)}</div>{t('wrapped.days')}</div>
        <div><div className="font-display text-2xl font-semibold">{num(w.correct)}</div>{t('wrapped.rightAnswers')}</div>
        <div><div className="font-display text-2xl font-semibold">{w.longestRun}</div>{t('wrapped.run')}</div>
        <div><div className="font-display text-2xl font-semibold">{w.known}</div>{t('wrapped.known')}</div>
      </div>
    </Pop>
    <Pop delay={0.6}><p className="mt-5 text-white/80">{t('wrapped.endText', { next: year + 1 })}</p></Pop>
  </> });
  return s;
}

export function wrappedShareText(w: Wrapped, tx: T): string {
  const { t } = tx;
  return [
    `🌍 ${t('wrapped.title', { year: w.year })}`,
    `${PERSONA_EMOJI[w.persona.startsWith('cont:') ? 'cont' : w.persona]} ${personaName(w, tx)}`,
    `📅 ${t('wrapped.sumDays', { n: w.days })}`,
    `✅ ${t('wrapped.sumAnswers', { n: w.correct })}`,
    `🔥 ${t('wrapped.sumRun', { n: w.longestRun })}`,
    `🗺️ ${t('wrapped.sumKnown', { n: w.known })}`,
  ].join('\n');
}

/**
 * Dashboard banner in December and January until you opened the overview once; after that (and all year) it is on
 * your profile.
 */
export function WrappedBanner({ always = false }: { always?: boolean }) {
  const { t } = useT();
  const activity = useProgress((s) => s.activity);
  const counters = useProgress((s) => s.counters);
  const years = useMemo(() => wrappedYears({ activity } as never), [activity]);
  const year = wrappedYear();
  if (!always && (!wrappedSeason() || !years.includes(year) || counters[wrappedSeenKey(year)])) return null;
  if (always && !years.length) return null;
  const list = always ? years : [year];
  return (
    <section className="card relative overflow-hidden bg-gradient-to-br from-[#1d4e89] via-[#6d3fc0] to-[#e76f51] text-white" data-testid="wrapped-banner">
      <div className="flex flex-wrap items-center gap-4 p-5 sm:p-6">
        <motion.span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/15 text-2xl" animate={{ rotate: [0, 12, -12, 0] }} transition={{ duration: 2.4, repeat: Infinity, repeatDelay: 2 }}>🎁</motion.span>
        <div className="min-w-0 flex-1">
          <h2 className="h-display text-xl">{t('wrapped.bannerTitle', { year: list[0] })}</h2>
          <p className="text-sm text-white/80">{t('wrapped.bannerText')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {list.map((y) => <Link key={y} to={`/wrapped?year=${y}`} className="btn-primary bg-white text-navy hover:bg-white/90">{always && list.length > 1 ? y : t('wrapped.open')}<ArrowRight className="h-4 w-4" /></Link>)}
        </div>
      </div>
    </section>
  );
}
