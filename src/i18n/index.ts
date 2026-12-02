import { useMemo } from 'react';
import { nl, type Dict } from './nl';
import { en } from './en';
import { useSettings } from '@/state/settings';
import type { Capital, City, Continent, Country, Lang, PhysFeature } from '@/data/types';

export type TKey = keyof Dict;
const DICTS: Record<Lang, Dict> = { nl, en };

export function translate(lang: Lang, key: TKey, params?: Record<string, string | number>): string {
  let s: string = DICTS[lang][key] ?? nl[key] ?? key;
  if (params) for (const [k, v] of Object.entries(params)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

const langNames = new Map<string, Intl.DisplayNames | null>();
function displayNames(lang: Lang, type: 'language' | 'region') {
  const k = lang + type;
  if (!langNames.has(k)) { try { langNames.set(k, new Intl.DisplayNames([lang], { type })); } catch { langNames.set(k, null); } }
  return langNames.get(k)!;
}

export function makeT(lang: Lang) {
  const t = (key: TKey, params?: Record<string, string | number>) => translate(lang, key, params);
  {
    const locale = lang === 'nl' ? 'nl-NL' : 'en-GB';
    const nf = new Intl.NumberFormat(locale);
    const nf1 = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
    const compact = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 });
    return {
      t, lang, locale,
      name: (c: Country | undefined | null) => (c ? c.name[lang] : ''),
      official: (c: Country) => c.official[lang],
      city: (ci: City) => (lang === 'nl' && ci.nl ? ci.nl : ci.name),
      capital: (cap: Capital | undefined) => (cap ? cap[lang] : '—'),
      capitals: (c: Country) => c.capitals.map((x) => x[lang]).join(', ') || '—',
      fname: (f: PhysFeature | undefined | null) => (f ? f.name[lang] : ''),
      num: (n: number) => nf.format(n),
      num1: (n: number) => nf1.format(n),
      compact: (n: number) => compact.format(n),
      km2: (n: number | null) => (n == null ? '—' : `${nf.format(Math.round(n))} km²`),
      km: (n: number) => `${nf.format(Math.round(n))} km`,
      people: (n: number | null | undefined) => (n == null ? '—' : nf.format(n)),
      density: (n: number | null) => (n == null ? '—' : `${nf1.format(n)} /km²`),
      pct: (x: number) => `${Math.round(x * 100)}%`,
      continent: (c: Continent | string) => translate(lang, `continent.${c}` as TKey),
      language: (code: string, fallback: string) => {
        const dn = displayNames(lang, 'language');
        try { const r = dn?.of(code); return r && r !== code ? r[0].toUpperCase() + r.slice(1) : fallback; } catch { return fallback; }
      },
      date: (ts: number | string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) => new Intl.DateTimeFormat(locale, opts).format(typeof ts === 'string' ? new Date(ts + 'T12:00:00') : new Date(ts)),
      kind: (k: string) => translate(lang, `kind.${k}` as TKey),
      koppen: (k: string) => translate(lang, `koppen.${k}` as TKey),
    };
  }
}

export function useT() {
  const lang = useSettings((s) => s.lang);
  return useMemo(() => makeT(lang), [lang]);
}
export type T = ReturnType<typeof useT>;
