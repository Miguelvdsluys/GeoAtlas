import { useEffect, useState } from 'react';

/**
 * Height of the on-screen keyboard where it covers the page instead of resizing it (Android edge-to-edge, iOS):
 * the part of the layout viewport below the visual viewport. 0 when there is no keyboard or the page is resized.
 */
export function useKeyboardInset(): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!vv) return;
    const update = () => {
      const covered = window.innerHeight - vv.height - vv.offsetTop;
      // ignore small differences (browser toolbars, pinch zoom rounding)
      setInset(covered > 80 ? Math.round(covered) : 0);
    };
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => { vv.removeEventListener('resize', update); vv.removeEventListener('scroll', update); };
  }, []);
  return inset;
}
