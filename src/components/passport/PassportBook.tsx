import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, type PanInfo } from 'framer-motion';
import { ChevronLeft, ChevronRight, Globe2, Map as MapIcon, Star, Target } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAtlas } from '@/data/atlas';
import { useBackHandler } from '@/hooks/useBackHandler';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { useAuth } from '@/state/auth';
import { useReducedMotion } from '@/state/settings';
import { countryMastery } from '@/lib/srs';
import { CONTINENTS } from '@/lib/stats';
import { hashString } from '@/lib/random';
import { levelFromXp, rankOf } from '@/lib/xp';
import { quizUrl } from '@/lib/quiz/url';
import { haptic } from '@/lib/native';
import { Flag } from '@/components/map/Silhouette';
import { Avatar } from '@/components/profile/Look';
import { Modal, ProgressBar } from '@/components/ui';
import type { Continent, Country } from '@/data/types';

/** Stamps per passport page (3 × 3). */
export const PER_PAGE = 9;
const SEEN_KEY = 'geoatlas-passport-seen';

const INKS = ['#1f5f99', '#b23a48', '#2f7d4f', '#6a4c93', '#9a5b13', '#14707a'];
const SHAPES = ['circle', 'rect', 'oval', 'octagon', 'ticket'] as const;

export interface PassportPage { kind: 'id' }
export type Page = { kind: 'id' } | { kind: 'stamps'; continent: Continent; countries: Country[]; part: number; parts: number };

/** The booklet: an identity page, then the stamp pages of every continent (nine countries per page). */
export function passportPages(byContinent: Record<Continent, Country[]>): Page[] {
  const pages: Page[] = [{ kind: 'id' }];
  for (const continent of CONTINENTS) {
    const cs = byContinent[continent] ?? [];
    const parts = Math.max(1, Math.ceil(cs.length / PER_PAGE));
    for (let part = 0; part < parts; part++) pages.push({ kind: 'stamps', continent, countries: cs.slice(part * PER_PAGE, (part + 1) * PER_PAGE), part, parts });
  }
  return pages;
}

/** The look of a country's stamp: same every time (seeded by the country). */
export function stampStyle(id: string) {
  const h = hashString(id) >>> 0;
  return { ink: INKS[h % INKS.length], shape: SHAPES[(h >>> 3) % SHAPES.length], rot: ((h >>> 6) % 30) - 15, dx: ((h >>> 11) % 9) - 4, dy: ((h >>> 15) % 9) - 4 };
}

function readSeen(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as string[]); } catch { return new Set(); }
}
function writeSeen(s: Set<string>) {
  try { localStorage.setItem(SEEN_KEY, JSON.stringify([...s])); } catch { /* storage unavailable */ }
}

/** A real-looking passport booklet: a cover to open, an identity page and pages full of country stamps. */
export function PassportBook() {
  const atlas = useAtlas();
  const tx = useT();
  const { t, name } = tx;
  const items = useProgress((s) => s.items);
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(0);
  const [dir, setDir] = useState(1);
  const [detail, setDetail] = useState<Country | null>(null);
  const seen = useRef<Set<string>>(readSeen());
  useBackHandler(open && (() => { setOpen(false); setPage(0); }));

  const mastery = useMemo(() => new Map(atlas.playable.map((c) => [c.id, countryMastery(items, c.id)])), [atlas, items]);
  const byContinent = useMemo(() => {
    const m = {} as Record<Continent, Country[]>;
    for (const c of CONTINENTS) m[c] = atlas.playable.filter((x) => x.continent === c).sort((a, b) => name(a).localeCompare(name(b)));
    return m;
  }, [atlas, name]);
  const pages = useMemo(() => passportPages(byContinent), [byContinent]);
  const stamped = atlas.playable.filter((c) => (mastery.get(c.id)?.level ?? 0) >= 3).length;

  const go = useCallback((to: number) => {
    const n = Math.max(0, Math.min(pages.length - 1, to));
    if (n === page) return;
    setDir(n > page ? 1 : -1);
    setPage(n);
    void haptic('light');
  }, [page, pages.length]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (detail) return;
      if (e.key === 'ArrowRight') go(page + 1);
      else if (e.key === 'ArrowLeft') go(page - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, page, go, detail]);

  // stamps you have not seen before land with a thump on their page; remember them afterwards
  const cur = pages[page];
  const fresh = useMemo(() => {
    if (!open || cur.kind !== 'stamps') return new Set<string>();
    return new Set(cur.countries.filter((c) => (mastery.get(c.id)?.level ?? 0) >= 3 && !seen.current.has(c.id)).map((c) => c.id));
  }, [open, cur, mastery]);
  useEffect(() => {
    if (!fresh.size) return;
    const timer = setTimeout(() => void haptic('success'), 350);
    fresh.forEach((id) => seen.current.add(id));
    writeSeen(seen.current);
    return () => clearTimeout(timer);
  }, [fresh]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x < -60 || info.velocity.x < -400) go(page + 1);
    else if (info.offset.x > 60 || info.velocity.x > 400) go(page - 1);
  };

  const jumpTo = (c: Continent) => go(pages.findIndex((p) => p.kind === 'stamps' && p.continent === c));
  const curContinent = cur.kind === 'stamps' ? cur.continent : null;

  if (!open) {
    return (
      <div className="flex flex-col items-center py-4">
        <PassportCover stamped={stamped} total={atlas.playable.length} onOpen={() => { setOpen(true); void haptic('light'); }} />
        <p className="mt-5 max-w-sm text-center text-sm text-muted">{t('passport.text')}</p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-md flex-col items-center">
      {/* continent index tabs */}
      <div className="thin-scroll mb-3 flex w-full gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label={t('passport.index')}>
        <button role="tab" aria-selected={page === 0} onClick={() => go(0)} className={`passport-tab ${page === 0 ? 'passport-tab-on' : ''}`}>{t('passport.idPage')}</button>
        {CONTINENTS.map((c) => {
          const cs = byContinent[c];
          const n = cs.filter((x) => (mastery.get(x.id)?.level ?? 0) >= 3).length;
          return (
            <button key={c} role="tab" aria-selected={curContinent === c} onClick={() => jumpTo(c)} className={`passport-tab ${curContinent === c ? 'passport-tab-on' : ''}`}>
              {tx.continent(c)} <span className="opacity-60">{n}/{cs.length}</span>
            </button>
          );
        })}
      </div>

      {/* the booklet */}
      <div className="relative w-full" style={{ perspective: 1600 }}>
        <div className="passport-binding absolute inset-y-2 -left-1.5 w-3 rounded-l-md" aria-hidden />
        <AnimatePresence mode="popLayout" initial={false} custom={dir}>
          <motion.div
            key={page}
            custom={dir}
            variants={reduced ? undefined : {
              enter: (d: number) => ({ rotateY: d > 0 ? 75 : -75, opacity: 0, x: d > 0 ? 40 : -40 }),
              center: { rotateY: 0, opacity: 1, x: 0 },
              exit: (d: number) => ({ rotateY: d > 0 ? -75 : 75, opacity: 0, x: d > 0 ? -40 : 40 }),
            }}
            initial="enter" animate="center" exit="exit"
            transition={{ duration: 0.45, ease: [0.3, 0.7, 0.2, 1] }}
            style={{ transformOrigin: dir > 0 ? 'left center' : 'right center' }}
            drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.25} onDragEnd={onDragEnd}
            className="passport-page relative aspect-[5/7] w-full touch-pan-y select-none overflow-hidden rounded-r-2xl rounded-l-md p-4 sm:p-5"
            data-testid="passport-page"
          >
            {cur.kind === 'id'
              ? <IdentityPage stamped={stamped} total={atlas.playable.length} byContinent={byContinent} mastery={mastery} />
              : <StampPage page={cur} mastery={mastery} fresh={fresh} onPick={setDetail} />}
            <div className="absolute inset-x-0 bottom-2 text-center font-mono text-[10px] tracking-widest text-[#8a7a5c]">{page + 1}</div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* page controls */}
      <div className="mt-4 flex w-full items-center justify-between gap-3">
        <button className="btn-secondary h-11 w-11 p-0" onClick={() => go(page - 1)} disabled={page === 0} aria-label={t('passport.prev')}><ChevronLeft className="h-5 w-5" /></button>
        <div className="text-center text-xs font-semibold text-muted">
          {t('passport.page', { n: page + 1, total: pages.length })}
          <button className="ml-3 text-accent hover:underline" onClick={() => { setOpen(false); setPage(0); }}>{t('passport.close')}</button>
        </div>
        <button className="btn-secondary h-11 w-11 p-0" onClick={() => go(page + 1)} disabled={page === pages.length - 1} aria-label={t('passport.next')}><ChevronRight className="h-5 w-5" /></button>
      </div>
      <p className="mt-2 text-center text-xs text-faint">{t('passport.swipe')}</p>

      <StampDetail country={detail} onClose={() => setDetail(null)} />
    </div>
  );
}

/** The closed booklet: tap to open. */
function PassportCover({ stamped, total, onOpen }: { stamped: number; total: number; onOpen: () => void }) {
  const { t } = useT();
  const reduced = useReducedMotion();
  return (
    <motion.button
      type="button" onClick={onOpen} aria-label={t('passport.open')} data-testid="passport-cover"
      whileHover={reduced ? undefined : { rotateY: -12, rotateZ: -1 }} whileTap={{ scale: 0.97 }}
      style={{ transformPerspective: 1200, transformOrigin: 'left center' }}
      className="passport-cover relative flex aspect-[5/7] w-64 flex-col items-center justify-between rounded-r-2xl rounded-l-md px-6 py-8 text-[#e8c879] shadow-lift sm:w-72"
    >
      <div className="text-center">
        <div className="font-display text-[11px] font-bold uppercase tracking-[0.35em] opacity-90">GeoAtlas</div>
        <div className="mt-1 font-display text-lg font-semibold uppercase tracking-[0.1em] sm:text-xl">{t('passport.title')}</div>
      </div>
      <div className="relative grid h-28 w-28 place-items-center rounded-full border-2 border-[#e8c879]/70">
        <Globe2 className="h-20 w-20" strokeWidth={1.1} />
        <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full bg-[#4a1520] px-2 text-[9px] font-bold tracking-widest">★ ★ ★</div>
      </div>
      <div className="text-center">
        <div className="mx-auto mb-3 grid h-6 w-9 place-items-center rounded border border-[#e8c879]/70" aria-hidden><div className="h-2.5 w-5 rounded-sm border border-[#e8c879]/70" /></div>
        <div className="text-xs font-semibold opacity-90">{t('passport.count', { n: stamped, total })}</div>
        <div className="mt-2 text-[10px] uppercase tracking-[0.25em] opacity-70">{t('passport.tapToOpen')}</div>
      </div>
    </motion.button>
  );
}

/** First page: the holder's details, like the photo page of a passport. */
function IdentityPage({ stamped, total, byContinent, mastery }: {
  stamped: number; total: number; byContinent: Record<Continent, Country[]>; mastery: Map<string, { level: number }>;
}) {
  const tx = useT();
  const { t } = tx;
  const user = useAuth((s) => s.user);
  const look = useProgress((s) => s.look);
  const xp = useProgress((s) => s.xp);
  const activity = useProgress((s) => s.activity);
  const holder = user?.name || user?.email?.split('@')[0] || t('look.guest');
  const { level } = levelFromXp(xp);
  const rank = rankOf(level);
  const first = Object.keys(activity).sort()[0];
  const issued = tx.date(first ?? Date.now());
  const number = `GA${String((hashString(user?.uid ?? holder) >>> 0) % 10_000_000).padStart(7, '0')}`;
  const mrzName = holder.toUpperCase().normalize('NFD').replace(/[^A-Z]+/g, '<');
  const mrz1 = `P<GEO${mrzName}`.padEnd(36, '<').slice(0, 36);
  const mrz2 = `${number}<${String(stamped).padStart(3, '0')}${String(level).padStart(3, '0')}<<<<<<<<<<<<<<<<<<<<`.slice(0, 36);
  const field = (label: string, value: string) => (
    <div className="min-w-0"><div className="text-[8px] font-bold uppercase tracking-widest text-[#8a7a5c]">{label}</div><div className="truncate text-sm font-semibold text-[#2a2418]">{value}</div></div>
  );
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-[#c9b88f] pb-2">
        <div className="font-display text-sm font-bold uppercase tracking-[0.2em] text-[#5b4a2a]">{t('passport.title')}</div>
        <Globe2 className="h-5 w-5 text-[#8a7a5c]" />
      </div>
      <div className="mt-3 flex gap-4">
        <div className="relative grid aspect-[3/4] w-24 shrink-0 place-items-center rounded-md border border-[#c9b88f] bg-[#efe4c8]">
          <Avatar look={look} size={68} />
          <div className="absolute -bottom-2 -right-3 grid h-12 w-12 rotate-[-14deg] place-items-center rounded-full border-2 border-[#1f5f99]/60 text-[7px] font-extrabold uppercase leading-tight tracking-wider text-[#1f5f99]/70">GeoAtlas<br />✓</div>
        </div>
        <div className="grid min-w-0 flex-1 gap-1.5">
          {field(t('passport.holder'), holder)}
          {field(t('passport.nationality'), t('passport.worldCitizen'))}
          {field(t('passport.rank'), `${t(`rank.${rank.id}` as never)} · ${t('common.level')} ${level}`)}
          <div className="grid grid-cols-2 gap-2">{field(t('passport.number'), number)}{field(t('passport.issued'), issued)}</div>
        </div>
      </div>
      <div className="mt-4">
        <div className="mb-1 flex items-baseline justify-between"><span className="text-[8px] font-bold uppercase tracking-widest text-[#8a7a5c]">{t('passport.stamps')}</span><span className="font-display text-lg font-semibold text-[#2a2418]">{stamped}/{total}</span></div>
        <div className="grid gap-1.5">
          {CONTINENTS.map((c) => {
            const cs = byContinent[c];
            const n = cs.filter((x) => (mastery.get(x.id)?.level ?? 0) >= 3).length;
            return (
              <div key={c} className="flex items-center gap-2 text-[11px] text-[#4a3f2a]">
                <span className="w-24 shrink-0 truncate font-semibold">{tx.continent(c)}</span>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#e3d6b4]"><div className="h-full rounded-full bg-[#1f5f99]" style={{ width: `${cs.length ? (n / cs.length) * 100 : 0}%` }} /></div>
                <span className="w-10 shrink-0 text-right font-mono">{n}/{cs.length}</span>
              </div>
            );
          })}
        </div>
      </div>
      <div className="mt-auto rounded-md bg-[#efe4c8]/70 px-2 py-1.5 font-mono text-[9px] leading-relaxed tracking-[0.12em] text-[#4a3f2a] sm:text-[10px]" aria-hidden>
        <div className="truncate">{mrz1}</div><div className="truncate">{mrz2}</div>
      </div>
    </div>
  );
}

/** A page of stamps for one continent. */
function StampPage({ page, mastery, fresh, onPick }: {
  page: Extract<Page, { kind: 'stamps' }>; mastery: Map<string, { level: number; value: number; attempts: number }>; fresh: Set<string>; onPick: (c: Country) => void;
}) {
  const tx = useT();
  const { t, name } = tx;
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-[#c9b88f] pb-2">
        <div className="font-display text-sm font-bold uppercase tracking-[0.2em] text-[#5b4a2a]">{tx.continent(page.continent)}</div>
        <div className="text-[10px] font-semibold uppercase tracking-widest text-[#8a7a5c]">{t('passport.visas')}{page.parts > 1 ? ` · ${page.part + 1}/${page.parts}` : ''}</div>
      </div>
      <div className="mt-3 grid flex-1 grid-cols-3 grid-rows-3 gap-2 pb-4">
        {page.countries.map((c, i) => {
          const m = mastery.get(c.id) ?? { level: 0, value: 0, attempts: 0 };
          const on = m.level >= 3;
          return (
            <button key={c.id} type="button" onClick={() => onPick(c)} className="relative grid min-h-0 place-items-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-accent" aria-label={`${name(c)}${on ? ` – ${t('passport.stamped')}` : ''}`}>
              {on
                ? <Stamp country={c} label={name(c)} gold={m.level === 4} fresh={fresh.has(c.id)} delay={i * 0.12} />
                : (
                  <div className="flex h-full w-full flex-col items-center justify-center rounded-lg border border-dashed border-[#c9b88f] p-1 text-center">
                    <span className="line-clamp-2 text-[10px] font-semibold leading-tight text-[#8a7a5c]">{name(c)}</span>
                    {m.attempts > 0 && <span className="mt-1 h-1 w-10 overflow-hidden rounded-full bg-[#e3d6b4]"><span className="block h-full bg-[#b9a06a]" style={{ width: `${Math.round(Math.min(1, m.value / 0.6) * 100)}%` }} /></span>}
                  </div>
                )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** One country stamp: shape, ink and angle are fixed per country. */
export function Stamp({ country, label, gold, fresh = false, delay = 0, size = 'sm' }: { country: Country; label: string; gold: boolean; fresh?: boolean; delay?: number; size?: 'sm' | 'lg' }) {
  const st = stampStyle(country.id);
  const reduced = useReducedMotion();
  const big = size === 'lg';
  const shapeCls = {
    circle: 'rounded-full aspect-square',
    oval: 'rounded-[50%] aspect-[5/4]',
    rect: 'rounded-md aspect-[5/4]',
    octagon: 'rounded-[28%] aspect-square',
    ticket: 'rounded-sm aspect-[4/3] border-dashed',
  }[st.shape];
  return (
    <motion.div
      initial={fresh && !reduced ? { scale: 2.2, opacity: 0, rotate: st.rot - 20 } : false}
      animate={{ scale: 1, opacity: 1, rotate: st.rot }}
      transition={fresh ? { delay: 0.25 + delay, type: 'spring', stiffness: 420, damping: 16 } : undefined}
      style={{ color: st.ink, borderColor: st.ink, x: big ? 0 : st.dx, y: big ? 0 : st.dy, rotate: st.rot }}
      className={`passport-stamp relative flex flex-col items-center justify-center border-[3px] ${shapeCls} ${big ? 'w-56 p-5' : 'max-h-full w-[92%] p-1'}`}
    >
      <span className={`absolute inset-[3px] ${shapeCls.split(' ')[0]} border border-current opacity-60 ${st.shape === 'ticket' ? 'border-dashed' : ''}`} aria-hidden />
      <span className={`font-mono font-bold uppercase tracking-widest opacity-80 ${big ? 'text-xs' : 'text-[7px]'}`}>{country.id}</span>
      <Flag code={country.cca2} className={`${big ? 'my-2 h-12 w-16' : 'my-0.5 h-3.5 w-5'} opacity-85 mix-blend-multiply`} />
      <span className={`line-clamp-2 max-w-full px-0.5 text-center font-bold uppercase leading-[1.05] ${big ? 'text-lg' : 'text-[8px]'}`}>{label}</span>
      <span className={`mt-0.5 flex items-center gap-0.5 ${big ? 'text-sm' : 'text-[7px]'}`}>
        <Star className={`${big ? 'h-4 w-4' : 'h-2 w-2'} fill-current`} />{gold && <Star className={`${big ? 'h-4 w-4' : 'h-2 w-2'} fill-current`} />}
      </span>
      {fresh && !reduced && <motion.span className="pointer-events-none absolute inset-0 rounded-full" initial={{ boxShadow: `0 0 0 0 ${st.ink}66` }} animate={{ boxShadow: `0 0 0 18px ${st.ink}00` }} transition={{ delay: 0.4 + delay, duration: 0.7 }} />}
    </motion.div>
  );
}

/** Tap a stamp (or an empty spot): the country, how well you know it, and a way to earn or keep the stamp. */
function StampDetail({ country, onClose }: { country: Country | null; onClose: () => void }) {
  const tx = useT();
  const { t, name } = tx;
  const navigate = useNavigate();
  const items = useProgress((s) => s.items);
  if (!country) return <Modal open={false} onClose={onClose}>{null}</Modal>;
  const m = countryMastery(items, country.id);
  const on = m.level >= 3;
  const last = Math.max(0, ...Object.entries(items).filter(([k]) => k.endsWith(`:${country.id}`)).map(([, v]) => v.last ?? 0));
  const practice = () => {
    onClose();
    navigate(quizUrl({ mode: 'learn', variant: 'mixed', region: 'world', difficulty: 'medium', gameMode: 'practice', count: 6, timeLimit: 0, input: 'choice', focusIds: [country.id] }));
  };
  const cap = country.capitals[0];
  return (
    <Modal open onClose={onClose} title={name(country)}>
      <div className="flex flex-col items-center">
        <div className="passport-page grid w-full place-items-center rounded-2xl py-6">
          {on
            ? <Stamp country={country} label={name(country)} gold={m.level === 4} size="lg" />
            : <div className="flex flex-col items-center text-center"><Flag code={country.cca2} className="h-14 w-20 opacity-40 grayscale" /><span className="mt-3 text-sm font-semibold text-[#8a7a5c]">{t('passport.noStampYet')}</span></div>}
        </div>
        <div className="mt-4 w-full space-y-3">
          <div>
            <div className="mb-1 flex justify-between text-xs font-semibold"><span className="text-muted">{t('passport.mastery')}</span><span>{Math.round(m.value * 100)}%</span></div>
            <ProgressBar value={m.value} />
            <p className="mt-1.5 text-xs text-muted">{on ? (m.level === 4 ? t('passport.goldText') : t('passport.stampText')) : t('passport.earnText')}</p>
          </div>
          <div className="grid grid-cols-2 gap-2 text-sm">
            {cap && <div className="rounded-xl bg-raised p-2.5"><div className="label">{t('passport.capital')}</div><div className="font-semibold">{tx.capital(cap)}</div></div>}
            <div className="rounded-xl bg-raised p-2.5"><div className="label">{t('passport.lastVisit')}</div><div className="font-semibold">{last ? tx.date(last) : t('passport.unvisited')}</div></div>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <button className="btn-primary flex-1" onClick={practice}><Target className="h-4 w-4" />{on ? t('passport.keep') : t('passport.practice')}</button>
            <Link className="btn-secondary flex-1" to={`/atlas?c=${country.id}`} onClick={onClose}><MapIcon className="h-4 w-4" />{t('passport.inAtlas')}</Link>
          </div>
        </div>
      </div>
    </Modal>
  );
}
