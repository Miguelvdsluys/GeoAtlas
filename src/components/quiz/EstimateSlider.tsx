import { useEffect, useState, type CSSProperties } from 'react';
import { Minus, Plus } from 'lucide-react';
import { useT } from '@/i18n';
import { estimateNumber, estimateOff, estimateScore, estimateUnit, fmtEstimate, fromPos, nudge, parseEstimate, sayNumber, toPos, type EstimateSpec } from '@/lib/estimate';

const STEPS = 1000;

/**
 * A slider with a large number above it that can also be typed. `value` is null until the player has touched it, so
 * the middle of the slider is never handed in by accident.
 */
export function EstimateSlider({ q, value, onChange, onSubmit, label }: {
  q: EstimateSpec; value: number | null; onChange: (v: number) => void; onSubmit?: () => void; label: string;
}) {
  const tx = useT();
  const { t } = tx;
  const [draft, setDraft] = useState<string | null>(null);
  useEffect(() => { setDraft(null); }, [q]);
  const shown = value ?? fromPos(q, 0.5);
  const pos = toPos(q, shown);
  const move = (v: number) => { setDraft(null); onChange(v); };
  const big = q.format !== 'year' && q.max >= 1e6;
  const said = value !== null && big && Math.abs(value) >= 1e6 ? sayNumber(tx, value) : null;
  const unit = estimateUnit(tx, q);
  const end = (v: number) => (q.format === 'year' ? estimateNumber(tx, q, v) : sayNumber(tx, v));
  return (
    <div className="estimate-slider space-y-4" data-testid="estimate">
      <div className="text-center">
        <input
          className="estimate-value w-full max-w-[20rem] rounded-xl border-2 border-line bg-surface px-3 py-2 text-center font-display font-semibold tabular-nums text-ink placeholder:text-faint focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
          type="text" inputMode={big || q.min < 0 ? 'text' : 'decimal'} autoComplete="off" spellCheck={false} enterKeyHint="done" aria-label={t('est.typeLabel')}
          placeholder="?" value={draft ?? (value === null ? '' : estimateNumber(tx, q, value))}
          onFocus={(e) => e.target.select()}
          onChange={(e) => { setDraft(e.target.value); const v = parseEstimate(e.target.value, q.format); if (v !== null) onChange(v); }}
          onBlur={() => setDraft(null)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (value !== null && parseEstimate(e.currentTarget.value, q.format) !== null) onSubmit?.(); } }}
          data-testid="estimate-input"
        />
        <p className="mt-1.5 min-h-[1.25rem] text-sm font-semibold text-muted">{said ? `${said} ${unit}` : unit}</p>
      </div>
      <div>
        <div className="flex items-center gap-2 sm:gap-3">
          <button type="button" className="btn-secondary h-11 w-11 shrink-0 p-0" onClick={() => move(nudge(q, shown, -1))} aria-label={t('est.less')}><Minus className="h-5 w-5" /></button>
          <input
            type="range" className={`estimate-range min-w-0 flex-1 ${value === null ? 'is-fresh' : ''}`} min={0} max={STEPS} step={1} value={Math.round(pos * STEPS)}
            style={{ '--pos': pos } as CSSProperties} aria-label={label} aria-valuetext={fmtEstimate(tx, q, shown, true)}
            onChange={(e) => move(fromPos(q, Number(e.target.value) / STEPS))}
            // a tap on the handle where it already is: that is a choice for the middle
            onPointerUp={() => { if (value === null) move(shown); }}
            onKeyDown={(e) => {
              const dir = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
              if (dir) { e.preventDefault(); move(nudge(q, shown, dir)); }
              if (e.key === 'Enter' && value !== null) { e.preventDefault(); e.stopPropagation(); onSubmit?.(); }
            }}
            data-testid="estimate-range"
          />
          <button type="button" className="btn-secondary h-11 w-11 shrink-0 p-0" onClick={() => move(nudge(q, shown, 1))} aria-label={t('est.more')}><Plus className="h-5 w-5" /></button>
        </div>
        <div className="mt-1 flex justify-between gap-3 px-[3.25rem] text-xs font-semibold tabular-nums text-muted sm:px-14"><span>{end(q.min)}</span><span className="text-right">{end(q.max)}</span></div>
      </div>
    </div>
  );
}

/** The guess next to the real number, and both on the same line. `value` null: nothing was handed in. */
export function EstimateResult({ q, value }: { q: EstimateSpec; value: number | null }) {
  const tx = useT();
  const { t } = tx;
  const r = value === null ? { score: 0, correct: false } : estimateScore(q, value);
  const tone = r.correct ? 'good' : r.score > 0 ? 'warn' : 'bad';
  const dot = { good: 'bg-good', warn: 'bg-warn', bad: 'bg-bad' }[tone];
  const text = { good: 'text-good', warn: 'text-warn', bad: 'text-bad' }[tone];
  const a = toPos(q, q.answer), g = value === null ? a : toPos(q, value);
  return (
    <div className="space-y-5" data-testid="estimate-result">
      <div className="px-3 pt-3" aria-hidden="true">
        <div className="relative h-2.5 rounded-full bg-line">
          <span className={`absolute inset-y-0 ${dot} opacity-40`} style={{ left: `${Math.min(a, g) * 100}%`, width: `${Math.abs(a - g) * 100}%` }} />
          {value !== null && <span className={`absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-surface shadow-card ${dot}`} style={{ left: `${g * 100}%` }} />}
          <span className="absolute top-1/2 h-7 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-accent shadow-card" style={{ left: `${a * 100}%` }} />
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-2 sm:gap-3">
        <div className="min-w-0 rounded-xl bg-raised p-3">
          <dt className="flex items-center gap-1.5 whitespace-nowrap text-[11px] font-semibold sm:text-xs text-muted"><span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dot}`} />{t('est.yours')}</dt>
          <dd className="mt-1 font-display text-base font-semibold leading-tight [overflow-wrap:anywhere] sm:text-lg">{value === null ? '—' : fmtEstimate(tx, q, value, true)}</dd>
          {value !== null && <dd className={`mt-0.5 text-xs font-bold ${text}`}>{estimateOff(tx, q, value)}</dd>}
        </div>
        <div className="min-w-0 rounded-xl bg-accent/10 p-3">
          <dt className="flex items-center gap-1.5 whitespace-nowrap text-[11px] font-semibold sm:text-xs text-muted"><span className="h-3.5 w-1.5 shrink-0 rounded-full bg-accent" />{t('est.real')}</dt>
          <dd className="mt-1 font-display text-base font-semibold leading-tight [overflow-wrap:anywhere] sm:text-lg">{fmtEstimate(tx, q, q.answer, true)}</dd>
        </div>
      </dl>
    </div>
  );
}
