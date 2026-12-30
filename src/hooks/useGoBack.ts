import { useCallback, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { canGoBack, parentRoute } from '@/lib/navRoutes';
import { runBackHandlers } from './useBackHandler';

/** To the previous page of the app, or the page above this one when it was the first page opened. */
export function usePreviousPage() {
  const navigate = useNavigate();
  const loc = useLocation();
  const ref = useRef({ navigate, loc });
  ref.current = { navigate, loc };
  return useCallback(() => {
    const { navigate: go, loc: l } = ref.current;
    if (canGoBack()) go(-1); else go(parentRoute(l.pathname, l.search), { replace: true });
  }, []);
}

/**
 * One step back: first closes the innermost open screen of the page, otherwise goes to the previous page. The phone's
 * back button and every "Terug" button on the screen use this, so they always do the same.
 */
export function useGoBack() {
  const previous = usePreviousPage();
  return useCallback(() => { if (!runBackHandlers()) previous(); }, [previous]);
}
