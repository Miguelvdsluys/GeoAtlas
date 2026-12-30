/**
 * "Schat het maar": estimate a number with a slider or by typing it. The closer, the more points.
 * Everything a question needs is plain JSON (a format name instead of a function), so a quiz can be saved halfway.
 */
import type { T } from '@/i18n';

/** How the number is written: people, a bare count (with an optional unit), metres, kilometres, km², people per km² or a year (negative = BC). */
export type EstimateFormat = 'people' | 'number' | 'm' | 'km' | 'km2' | 'density' | 'year';

export interface EstimateSpec {
  answer: number;
  /** Ends of the slider. Typing a number outside them is allowed. */
  min: number;
  max: number;
  /** `log`: every step multiplies (people, areas); `linear`: every step adds (years, small counts). */
  scale: 'log' | 'linear';
  /** Furthest off that still counts as right. On a log scale a fraction (0.3 = 30% off), on a linear one an amount in the unit itself (10 = 10 years). */
  margin: number;
  /** Smallest step of the slider, default 1. */
  step?: number;
  format: EstimateFormat;
  /** Unit after a bare `number`, already in the player's language ("eilanden"). */
  unit?: string;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const tidy = (v: number) => Number(v.toPrecision(12));

/** Place of a value on the slider, 0..1. */
export function toPos(q: EstimateSpec, v: number): number {
  const p = q.scale === 'log' ? Math.log(Math.max(v, 1e-9) / q.min) / Math.log(q.max / q.min) : (v - q.min) / (q.max - q.min);
  return clamp(p, 0, 1);
}

/** Step of the slider around a value: round numbers, about 1 to 5 percent of the value on a log scale. */
export function stepAt(q: EstimateSpec, v: number): number {
  const least = q.step ?? 1;
  if (q.scale === 'linear') return least;
  const p = 10 ** (Math.floor(Math.log10(Math.max(v, 1e-9)) + 1e-9) - 1);
  return Math.max(least, v / p < 50 ? p / 2 : p);
}

/** Value at a place on the slider, rounded to a number a person would say. */
export function fromPos(q: EstimateSpec, pos: number): number {
  const p = clamp(pos, 0, 1);
  if (p === 0) return q.min;
  if (p === 1) return q.max;
  const raw = q.scale === 'log' ? q.min * (q.max / q.min) ** p : q.min + (q.max - q.min) * p;
  const s = stepAt(q, raw);
  return clamp(tidy(Math.round(raw / s) * s), q.min, q.max);
}

/** The next round number up or down (the plus and minus buttons, and the arrow keys). */
export function nudge(q: EstimateSpec, v: number, dir: 1 | -1): number {
  // just below a power of ten the steps are smaller than just above it
  const s = stepAt(q, dir < 0 ? v * (1 - 1e-6) : v);
  const n = dir > 0 ? Math.floor(v / s + 1e-6) + 1 : Math.ceil(v / s - 1e-6) - 1;
  return clamp(tidy(n * s), q.min, q.max);
}

/** How far off a guess is, in margins: 0 = spot on, 1 = just still right. */
export function estimateError(q: Pick<EstimateSpec, 'answer' | 'scale' | 'margin'>, guess: number): number {
  if (guess === q.answer) return 0;
  if (q.scale === 'linear') return Math.abs(guess - q.answer) / q.margin;
  if (guess <= 0 || q.answer <= 0) return Infinity;
  return Math.abs(Math.log(guess / q.answer)) / Math.log(1 + q.margin);
}

/** Score 0..1: full marks close to the answer, half at the margin, nothing from twice the margin. Half or more is right. */
export function estimateScore(q: Pick<EstimateSpec, 'answer' | 'scale' | 'margin'>, guess: number): { score: number; correct: boolean } {
  const e = estimateError(q, guess);
  const correct = e <= 1 + 1e-9;
  const score = e <= 0.15 ? 1 : Math.max(0, Math.round((1 - e / 2) * 100) / 100);
  return { score: correct ? Math.max(0.5, score) : Math.min(0.49, score), correct };
}

const MULTIPLY: [RegExp, number][] = [
  [/^(miljard|mld|mrd|billion|bn|b)$/, 1e9],
  [/^(miljoen|mln|milj|million|mio|m)$/, 1e6],
  [/^(duizend|dzd|thousand|k)$/, 1e3],
];
/** Reads a typed number: "17.500.000", "17,5 miljoen", "1.4 billion", "753 v.Chr.". Null when it is not a number. */
export function parseEstimate(text: string, format: EstimateFormat = 'number'): number | null {
  const m = /^([-−]?)\s*([\d.,\s\u00a0\u202f]*\d)\s*(.*)$/.exec(text.trim().toLowerCase());
  if (!m) return null;
  let digits = m[2].replace(/[\s\u00a0\u202f]/g, '');
  const word = m[3].trim();
  const times = MULTIPLY.find(([re]) => re.test(word.split(/\s/)[0].replace(/\.$/, '')))?.[1];
  const groups = /^\d{1,3}([.,]\d{3})(\1|[.,]\d{3})*$/.test(digits);
  // "1.400" is fourteen hundred, but "1.400 miljoen" is too: both read the dot as thousands. "17,5" is a decimal.
  if (groups) digits = digits.replace(/[.,]/g, '');
  else {
    const last = Math.max(digits.lastIndexOf('.'), digits.lastIndexOf(','));
    if (last >= 0) digits = `${digits.slice(0, last).replace(/[.,]/g, '')}.${digits.slice(last + 1)}`;
  }
  // "m" after a height means metres, not million
  const factor = times === 1e6 && word === 'm' && format !== 'people' ? 1 : times ?? 1;
  const v = Number(digits) * factor;
  if (!Number.isFinite(v)) return null;
  const bc = format === 'year' && /^(v\.?\s?chr|bc|b\.c|voor chr)/.test(word);
  return tidy(m[1] || bc ? -v : v);
}

const longFormats = new Map<string, Intl.NumberFormat>();
/** "17,5 miljoen" from a million up, otherwise the plain number. */
export function sayNumber(tx: Pick<T, 'locale' | 'num' | 'num1'>, v: number): string {
  if (Math.abs(v) < 1e6) return Math.abs(v) < 100 ? tx.num1(v) : tx.num(Math.round(v));
  let f = longFormats.get(tx.locale);
  if (!f) { f = new Intl.NumberFormat(tx.locale, { notation: 'compact', compactDisplay: 'long', maximumFractionDigits: 2 }); longFormats.set(tx.locale, f); }
  return f.format(v);
}

/** Only the number, as shown in the large field. */
export function estimateNumber(tx: T, q: Pick<EstimateSpec, 'format'>, v: number): string {
  if (q.format === 'year') return v < 0 ? tx.t('est.bc', { n: String(-v) }) : String(v);
  return Math.abs(v) < 100 ? tx.num1(v) : tx.num(Math.round(v));
}
export function estimateUnit(tx: T, q: Pick<EstimateSpec, 'format' | 'unit'>): string {
  if (q.format === 'number') return q.unit ?? '';
  return tx.t(`est.unit.${q.format}`);
}
/** Number with its unit: "17,5 miljoen inwoners", "3.776 meter", "1889". `short` writes millions as a word. */
export function fmtEstimate(tx: T, q: Pick<EstimateSpec, 'format' | 'unit'>, v: number, short = false): string {
  const n = short && q.format !== 'year' ? sayNumber(tx, v) : estimateNumber(tx, q, v);
  const unit = q.format === 'year' ? '' : estimateUnit(tx, q);
  return unit ? `${n} ${unit}` : n;
}

/** "8% te hoog", "3 keer te hoog", "12 jaar ernaast", "precies goed". */
export function estimateOff(tx: T, q: EstimateSpec, guess: number): string {
  if (guess === q.answer) return tx.t('est.exact');
  const high = guess > q.answer;
  if (q.scale === 'linear') {
    const d = tidy(Math.abs(guess - q.answer));
    return q.format === 'year' ? tx.t(d === 1 ? 'est.offYear' : 'est.offYears', { n: tx.num(d) }) : tx.t('est.off', { v: fmtEstimate(tx, q, d) });
  }
  const r = guess / q.answer;
  if (r >= 2) return tx.t('est.times', { n: tx.num1(r) });
  const pct = Math.round(Math.abs(r - 1) * 100);
  return pct < 1 ? tx.t('est.almost') : tx.t(high ? 'est.high' : 'est.low', { n: pct });
}

/** Highest value a slider ever shows per format: nothing on earth is higher or further. */
const TOP: Partial<Record<EstimateFormat, number>> = { people: 2e9, km2: 2e7, density: 30_000, m: 12_000 };
const nice = (v: number) => { const p = 10 ** Math.floor(Math.log10(v)); const m = v / p; return tidy([1, 1.5, 2, 3, 5, 7, 10].reduce((a, b) => (Math.abs(Math.log(b / m)) < Math.abs(Math.log(a / m)) ? b : a)) * p); };
/**
 * Ends of the slider around an answer: `decades` powers of ten wide, with the answer somewhere in the middle 70%
 * (`at`, 0..1, from the quiz's own random numbers) so its place gives nothing away. `top` caps the high end.
 */
export function logRange(answer: number, at: number, decades: number, format: EstimateFormat, top = TOP[format] ?? Infinity): Pick<EstimateSpec, 'min' | 'max'> {
  const p = 0.15 + 0.7 * at;
  let lo = Math.log10(answer) - p * decades, hi = lo + decades;
  const capped = hi > Math.log10(top);
  if (capped) { hi = Math.log10(top); lo = hi - decades; }
  const least = format === 'density' ? 0.1 : 1;
  return { min: Math.max(least, nice(10 ** lo)), max: capped ? top : Math.min(top, nice(10 ** hi)) };
}
/** Years: a stretch of `span` years around the answer, never past this year. */
export function yearRange(answer: number, at: number, span: number, now = new Date().getFullYear()): Pick<EstimateSpec, 'min' | 'max'> {
  const round = span >= 1000 ? 100 : 10;
  const max = Math.min(now, Math.ceil((answer + (0.15 + 0.7 * (1 - at)) * span) / round) * round);
  return { min: Math.floor((max - span) / round) * round, max };
}
