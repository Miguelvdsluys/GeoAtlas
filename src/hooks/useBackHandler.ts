import { useEffect, useRef, useState } from 'react';

/**
 * Screens inside a page (a running game, a level overview) that the phone's back button should close first,
 * before the app goes back to the previous page. The innermost screen wins: a component that rendered later
 * (a child) gets a higher number than the one around it.
 */
type Handler = () => boolean | void;
const handlers = new Map<number, () => boolean | void>();
let seq = 0;

/**
 * While `fn` is set, the back button calls it. Return false to let the next screen (or the page history) handle it.
 * `overlay`: a dialog or menu on top of everything else, which always goes first.
 */
export function useBackHandler(fn: Handler | null | false | undefined, overlay = false) {
  const [id] = useState(() => ++seq + (overlay ? 1e9 : 0));
  const ref = useRef(fn);
  ref.current = fn;
  const on = !!fn;
  useEffect(() => {
    if (!on) return;
    handlers.set(id, () => (ref.current ? ref.current() : false));
    return () => { handlers.delete(id); };
  }, [id, on]);
}

/** Give the back press to the innermost open screen. True when one of them handled it. */
export function runBackHandlers(): boolean {
  for (const id of [...handlers.keys()].sort((a, b) => b - a)) {
    if (handlers.get(id)?.() !== false) return true;
  }
  return false;
}
