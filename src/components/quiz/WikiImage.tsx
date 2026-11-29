import { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { useT } from '@/i18n';

interface Summary { src: string; page: string; title: string }
const cache = new Map<string, Promise<Summary>>();

/** Fetches the lead image of an English Wikipedia article (images are hosted on Wikimedia Commons). */
export function fetchWikiImage(title: string, width = 1200): Promise<Summary> {
  const key = `${title}@${width}`;
  if (!cache.has(key)) {
    const p = fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`)
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((j) => {
        const thumb: string | undefined = j.thumbnail?.source;
        const orig: string | undefined = j.originalimage?.source;
        let src = orig ?? thumb;
        if (thumb && /\/\d+px-/.test(thumb)) src = thumb.replace(/\/\d+px-/, `/${width}px-`);
        if (!src) throw new Error('no image');
        if (/\.svg/i.test(orig ?? '') && !/\.png$/i.test(src)) throw new Error('svg');
        return { src, page: j.content_urls?.desktop?.page ?? `https://en.wikipedia.org/wiki/${encodeURIComponent(title)}`, title: j.title ?? title };
      });
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return cache.get(key)!;
}

export function WikiImage({ title, className = '', onError, hideCaption = false, alt, fallback }: { title: string; className?: string; onError?: () => void; hideCaption?: boolean; alt?: string; fallback?: React.ReactNode }) {
  const { t } = useT();
  const [state, setState] = useState<{ s?: Summary; err?: boolean; loaded?: boolean }>({});
  useEffect(() => {
    let alive = true;
    setState({});
    fetchWikiImage(title).then((s) => alive && setState({ s })).catch(() => { if (alive) { setState({ err: true }); onError?.(); } });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title]);
  if (state.err && fallback) return <>{fallback}</>;
  if (state.err) {
    return (
      <div className={`grid place-items-center bg-raised text-muted ${className}`}>
        <div className="flex flex-col items-center gap-2 p-6 text-center text-sm"><ImageOff className="h-6 w-6" />{t('img.unavailable')}</div>
      </div>
    );
  }
  return (
    <figure className={`relative overflow-hidden bg-raised ${className}`}>
      {!state.loaded && <div className="absolute inset-0 animate-pulse bg-gradient-to-br from-raised to-line" />}
      {state.s && (
        <img src={state.s.src} alt={alt ?? ''} className={`h-full w-full object-cover transition-opacity duration-500 ${state.loaded ? 'opacity-100' : 'opacity-0'}`}
          onLoad={() => setState((x) => ({ ...x, loaded: true }))} onError={() => { setState({ err: true }); onError?.(); }} referrerPolicy="no-referrer" />
      )}
      {state.s && !hideCaption && (
        <figcaption className="absolute bottom-0 right-0 rounded-tl-lg bg-black/50 px-2 py-1 text-[10px] text-white/85">
          <a href={state.s.page} target="_blank" rel="noreferrer" className="hover:underline">{t('img.credit')}</a>
        </figcaption>
      )}
    </figure>
  );
}
