import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

const positions = new Map<string, number>();

/** A new page starts at the top; going back returns to where you were on that page. */
export function useScrollMemory() {
  const { key, pathname } = useLocation();
  const type = useNavigationType();
  const at = useRef(key);
  useEffect(() => {
    // the browser would otherwise also jump by itself, before the page is there
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    const save = () => positions.set(at.current, window.scrollY);
    window.addEventListener('scroll', save, { passive: true });
    return () => window.removeEventListener('scroll', save);
  }, []);
  const lastPath = useRef(pathname);
  useLayoutEffect(() => {
    if (at.current === key) return;
    at.current = key;
    const samePage = lastPath.current === pathname;
    lastPath.current = pathname;
    const top = type === 'POP' ? positions.get(key) : undefined;
    if (!top) { if (!samePage || type === 'POP') window.scrollTo({ top: 0 }); return; }
    // parts of the page may still be loading: try again until it is long enough, unless you scroll yourself
    let frame = 0, tries = 0;
    const restore = () => {
      window.scrollTo({ top });
      if (Math.abs(window.scrollY - top) > 2 && ++tries < 30) frame = requestAnimationFrame(restore);
    };
    restore();
    const stop = () => cancelAnimationFrame(frame);
    window.addEventListener('pointerdown', stop, { once: true });
    window.addEventListener('wheel', stop, { once: true, passive: true });
    return () => { stop(); window.removeEventListener('pointerdown', stop); window.removeEventListener('wheel', stop); };
  }, [key, pathname, type]);
}
