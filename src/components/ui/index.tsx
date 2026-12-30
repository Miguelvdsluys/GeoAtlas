import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from 'framer-motion';
import { useLocation } from 'react-router-dom';
import { ChevronLeft, X, Loader2 } from 'lucide-react';
import { create } from 'zustand';
import { useReducedMotion } from '@/state/settings';
import { useAtlas } from '@/data/atlas';
import type { Country } from '@/data/types';
import { suggest, bestMatch } from '@/lib/fuzzy';
import { useT } from '@/i18n';
import { Flag } from '@/components/map/Silhouette';
import { useBackHandler } from '@/hooks/useBackHandler';
import { useGoBack } from '@/hooks/useGoBack';
import { MOBILE_MAIN } from '@/lib/navRoutes';

/** "Terug": one step back, exactly like the phone's own back button. */
export function BackButton({ className = '' }: { className?: string }) {
  const { t } = useT();
  const back = useGoBack();
  return <button type="button" className={`btn-ghost -ml-3 min-h-[44px] px-3 ${className}`} onClick={back} data-testid="back"><ChevronLeft className="h-5 w-5" />{t('common.back')}</button>;
}

export function PageHeader({ eyebrow, title, subtitle, actions, icon }: { eyebrow?: string; title: string; subtitle?: string; actions?: ReactNode; icon?: ReactNode }) {
  // every page that is not in the bottom bar has a way back on the screen itself
  const back = !MOBILE_MAIN.includes(useLocation().pathname);
  return (
    <header className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {back && <BackButton className="-mt-3 mb-1" />}
        {eyebrow && <div className="label mb-2 flex items-center gap-2">{icon}{eyebrow}</div>}
        <h1 className="h-display text-3xl text-ink sm:text-[2.5rem] sm:leading-[1.1]">{title}</h1>
        {subtitle && <p className="mt-2 max-w-2xl text-[15px] text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function ProgressBar({ value, className = '', color = 'bg-accent', label }: { value: number; className?: string; color?: string; label?: string }) {
  const reduced = useReducedMotion();
  const v = Math.max(0, Math.min(1, value || 0));
  return (
    <div className={`h-2 w-full overflow-hidden rounded-full bg-line/70 ${className}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} aria-label={label}>
      <motion.div className={`h-full rounded-full ${color}`} initial={{ width: reduced ? `${v * 100}%` : 0 }} animate={{ width: `${v * 100}%` }} transition={{ duration: reduced ? 0 : 0.8, ease: [0.22, 1, 0.36, 1] }} />
    </div>
  );
}

export function Ring({ value, size = 72, stroke = 7, children, color = 'rgb(var(--accent))' }: { value: number; size?: number; stroke?: number; children?: ReactNode; color?: string }) {
  const reduced = useReducedMotion();
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value || 0));
  return (
    <div className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(var(--line))" strokeWidth={stroke} />
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c}
          initial={{ strokeDashoffset: reduced ? c * (1 - v) : c }} animate={{ strokeDashoffset: c * (1 - v) }} transition={{ duration: reduced ? 0 : 1, ease: [0.22, 1, 0.36, 1] }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

export function AnimatedNumber({ value, format = (n: number) => String(Math.round(n)), duration = 1 }: { value: number; format?: (n: number) => string; duration?: number }) {
  const reduced = useReducedMotion();
  const mv = useMotionValue(reduced ? value : 0);
  const text = useTransform(mv, (v) => format(v));
  useEffect(() => {
    if (reduced) { mv.set(value); return; }
    const a = animate(mv, value, { duration, ease: [0.22, 1, 0.36, 1] });
    return () => a.stop();
  }, [value, reduced, duration, mv]);
  return <motion.span>{text}</motion.span>;
}

export function Spinner({ label, className = '' }: { label?: string; className?: string }) {
  return (
    <div className={`flex items-center justify-center gap-2 text-sm text-muted ${className}`} role="status">
      <Loader2 className="h-5 w-5 animate-spin text-accent" />
      {label && <span>{label}</span>}
    </div>
  );
}

export function EmptyState({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line px-6 py-10 text-center">
      {icon && <div className="mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-raised text-accent">{icon}</div>}
      <div className="font-display text-lg font-semibold">{title}</div>
      {text && <p className="mt-1 max-w-sm text-sm text-muted">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide = false, labelledBy }: { open: boolean; onClose: () => void; title?: string; children: ReactNode; wide?: boolean; labelledBy?: string }) {
  const id = useId();
  const reduced = useReducedMotion();
  const { t } = useT();
  const ref = useRef<HTMLDivElement>(null);
  // Kept in a ref: with `onClose` as a dependency the dialog took the focus back on every redraw of its parent, so a
  // search field inside it lost the cursor after each letter.
  const close = useRef(onClose);
  close.current = onClose;
  useBackHandler(open && (() => close.current()), true);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close.current(); };
    window.addEventListener('keydown', onKey);
    // no scrolling: a long level list has already scrolled to where you are
    const focus = setTimeout(() => ref.current?.querySelector<HTMLElement>('button, input, select, [tabindex]')?.focus({ preventScroll: true }), 30);
    return () => { clearTimeout(focus); window.removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, [open]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-navy/50 backdrop-blur-sm sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
          <motion.div
            ref={ref}
            role="dialog" aria-modal="true" aria-labelledby={labelledBy ?? id}
            className={`thin-scroll max-h-[92vh] w-full overflow-y-auto rounded-t-3xl border border-line bg-surface p-5 shadow-lift sm:rounded-3xl sm:p-7 ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`}
            initial={reduced ? false : { y: 40, opacity: 0, scale: 0.98 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={reduced ? undefined : { y: 30, opacity: 0 }} transition={{ type: 'spring', damping: 28, stiffness: 320 }}
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              {title && <h2 id={id} className="h-display text-2xl">{title}</h2>}
              <button className="btn-ghost -mr-2 -mt-1 h-9 w-9 p-0" onClick={onClose} aria-label={t('common.close')}><X className="h-5 w-5" /></button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ------------------------------------------------------------------------------- toasts
export interface Toast { id: number; title: string; text?: string; icon?: ReactNode; tone?: 'default' | 'success' | 'achievement' | 'error' }
interface ToastState { toasts: Toast[]; push: (t: Omit<Toast, 'id'>) => void; dismiss: (id: number) => void }
let tid = 0;
export const useToasts = create<ToastState>((set) => ({
  toasts: [],
  push: (t) => {
    const id = ++tid;
    set((s) => ({ toasts: [...s.toasts, { ...t, id }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })), t.tone === 'achievement' ? 5200 : 3800);
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
}));
export const toast = (t: Omit<Toast, 'id'>) => useToasts.getState().push(t);

export function Toaster() {
  const { t: tr } = useT();
  const { toasts, dismiss } = useToasts();
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-3 sm:bottom-6 sm:right-6 sm:top-auto sm:items-end" aria-live="polite" data-toasts>
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div key={t.id} layout initial={{ opacity: 0, y: -12, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }}
            className={`pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border p-3.5 shadow-lift ${t.tone === 'achievement' ? 'border-sand/60 bg-navy text-white' : t.tone === 'error' ? 'border-bad/40 bg-surface' : 'border-line bg-surface'}`}>
            {t.icon && <div className="shrink-0">{t.icon}</div>}
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold">{t.title}</div>
              {t.text && <div className={`mt-0.5 text-xs ${t.tone === 'achievement' ? 'text-white/70' : 'text-muted'}`}>{t.text}</div>}
            </div>
            <button onClick={() => dismiss(t.id)} className="opacity-60 hover:opacity-100" aria-label={tr('common.close')}><X className="h-4 w-4" /></button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

// ------------------------------------------------------------------------------- country picker
/** Text field with suggestions while you type; `spell` gives every spelling of an item. */
export function SuggestInput<I extends { id: string }>({ items, spell, render, onPick, placeholder, exclude, autoFocus, clearOnPick = true, disabled, ariaLabel, dropUp = false, onRaw, button, minChars = 1 }: {
  items: readonly I[]; spell: (item: I) => string[]; render: (item: I) => ReactNode;
  onPick: (item: I, raw: string) => void; placeholder: string; exclude?: Set<string>; autoFocus?: boolean; clearOnPick?: boolean; disabled?: boolean; ariaLabel?: string;
  /** Open the suggestions above the field (for a field at the bottom of the screen, above the keyboard). */
  dropUp?: boolean;
  /** What to do with text that matches nothing (by default the field just waits). */
  onRaw?: (raw: string) => void;
  /** Label of a button behind the field that hands the answer in. */
  button?: string;
  /** Suggestions only come from this many letters on. */
  minChars?: number;
}) {
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const list = useMemo(() => q.trim().length < minChars ? [] : suggest(q, items.filter((c) => !exclude?.has(c.id)), spell, 6), [q, items, exclude, minChars]); // eslint-disable-line react-hooks/exhaustive-deps
  // On a phone the keyboard covers the bottom of the screen: open the list on the side with the most room and let it
  // scroll, so no suggestion is hidden behind the keyboard.
  const inputRef = useRef<HTMLInputElement>(null);
  const [place, setPlace] = useState<{ up: boolean; max?: number }>({ up: dropUp });
  const open = !!q && list.length > 0;
  useLayoutEffect(() => {
    if (!open) return;
    const measure = () => {
      const el = inputRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const vv = window.visualViewport;
      const top = vv?.offsetTop ?? 0;
      const bottom = top + (vv?.height ?? window.innerHeight);
      const below = bottom - r.bottom - 8, above = r.top - top - 8;
      const up = dropUp || (below < 220 && above > below);
      setPlace({ up, max: Math.max(96, Math.floor(up ? above : below)) });
    };
    measure();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', measure);
    vv?.addEventListener('scroll', measure);
    window.addEventListener('resize', measure);
    return () => { vv?.removeEventListener('resize', measure); vv?.removeEventListener('scroll', measure); window.removeEventListener('resize', measure); };
  }, [open, dropUp, list.length]);
  const submit = (c?: I) => {
    // a few letters only count when they are a whole name (VS)
    const short = q.trim().length < minChars;
    const choice = c ?? list[active] ?? (short ? items.find((x) => spell(x).some((s) => s.toLowerCase() === q.trim().toLowerCase())) : bestMatch(q, items, spell)?.item);
    if (choice) onPick(choice, q);
    else if (onRaw && q.trim()) onRaw(q.trim());
    else return;
    if (clearOnPick) setQ('');
    setActive(0);
  };
  const field = (
    <div className="relative min-w-0 flex-1">
      <input
        ref={inputRef}
        className="input"
        value={q}
        disabled={disabled}
        autoFocus={autoFocus}
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder}
        autoComplete="off" autoCorrect="off" spellCheck={false}
        onChange={(e) => { setQ(e.target.value); setActive(0); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(list.length - 1, a + 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
          else if (e.key === 'Enter') { e.preventDefault(); submit(); }
        }}
      />
      {open && (
        <ul className={`absolute z-20 w-full overflow-y-auto overscroll-contain rounded-xl border border-line bg-surface shadow-lift ${place.up ? 'bottom-full right-0 mb-1 min-w-[min(20rem,calc(100vw-2.5rem))]' : 'mt-1'}`} style={place.max ? { maxHeight: place.max } : undefined} role="listbox">
          {list.map((c, i) => (
            <li key={c.id} role="option" aria-selected={i === active}>
              <button type="button" className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm ${i === active ? 'bg-raised' : ''}`} onMouseDown={(e) => { e.preventDefault(); submit(c); }}>
                {render(c)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
  return button ? <div className="flex gap-2">{field}<button type="button" className="btn-primary shrink-0" disabled={disabled || !q.trim()} onClick={() => submit()}>{button}</button></div> : field;
}

const countryNames = (c: Country) => [c.name.nl, c.name.en, ...c.alt];
export function CountryInput({ pool, placeholder, hideFlags = false, ...rest }: {
  onPick: (c: Country, raw: string) => void; placeholder?: string; exclude?: Set<string>; autoFocus?: boolean; pool?: Country[]; clearOnPick?: boolean; disabled?: boolean; ariaLabel?: string; dropUp?: boolean;
  /** Leave the flags out of the suggestions, when the flag is what is being asked. */
  hideFlags?: boolean;
  minChars?: number;
}) {
  const atlas = useAtlas();
  const { name, t } = useT();
  return (
    <SuggestInput items={pool ?? atlas.playable} spell={countryNames} placeholder={placeholder ?? t('common.typeCountry')} {...rest}
      render={(c) => <>{!hideFlags && <Flag code={c.cca2} className="h-3.5 w-5" />}<span className="font-medium">{name(c)}</span></>} />
  );
}

export function Seg<T extends string>({ value, onChange, options, ariaLabel }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode; disabled?: boolean; title?: string }[]; ariaLabel?: string }) {
  return (
    <div className="seg flex-wrap" role="group" aria-label={ariaLabel}>
      {options.map((o) => <button key={o.value} type="button" aria-pressed={o.value === value} disabled={o.disabled} title={o.title} className={o.disabled ? 'cursor-not-allowed opacity-40' : undefined} onClick={() => onChange(o.value)}>{o.label}</button>)}
    </div>
  );
}

export function StatCard({ icon, label, value, sub, accent = 'text-accent', onClick, testId }: { icon: ReactNode; label: string; value: ReactNode; sub?: ReactNode; accent?: string; /** Makes the card a button (e.g. to show what the number is made of). */ onClick?: () => void; testId?: string }) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="label min-w-0 hyphens-auto pt-1 max-sm:text-[0.625rem] max-sm:tracking-wide [overflow-wrap:anywhere]">{label}</span>
        <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg sm:h-9 sm:w-9 sm:rounded-xl bg-raised ${accent}`}>{icon}</span>
      </div>
      <div className="stat-value">{value}</div>
      {sub && <div className="-mt-1 text-xs text-muted">{sub}</div>}
    </>
  );
  if (onClick) return <button type="button" className="card card-pad flex flex-col gap-3 text-left transition hover:border-accent/60 active:scale-[0.98]" onClick={onClick} data-testid={testId}>{body}</button>;
  return <div className="card card-pad flex flex-col gap-3" data-testid={testId}>{body}</div>;
}

/** Small celebratory burst (CSS/SVG, respects reduced motion). */
export function Confetti({ show }: { show: boolean }) {
  const reduced = useReducedMotion();
  const bits = useMemo(() => Array.from({ length: 28 }, (_, i) => ({ i, x: (Math.random() - 0.5) * 520, y: -120 - Math.random() * 260, r: Math.random() * 360, c: ['#2bb58a', '#e9d8b4', '#5fa9d6', '#f0b84d'][i % 4] })), []);
  if (!show || reduced) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[55] flex items-center justify-center" aria-hidden>
      {bits.map((b) => (
        <motion.span key={b.i} className="absolute h-2.5 w-1.5 rounded-sm" style={{ background: b.c }}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }} animate={{ x: b.x, y: [0, b.y, b.y + 420], opacity: [1, 1, 0], rotate: b.r * 3 }} transition={{ duration: 2.2, ease: 'easeOut' }} />
      ))}
    </div>
  );
}
