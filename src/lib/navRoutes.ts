/** The four pages in the phone's bottom bar: these are where "back" ends, so they have no back button themselves. */
export const MOBILE_MAIN = ['/', '/atlas', '/quizzes', '/learn'];
/** Games you open from the Quizzen page: the Quizzen tab stays lit while you play them. */
export const QUIZ_ROUTES = ['/puzzle', '/party', '/detective', '/hop', '/dagprik', '/flag-draw', '/lines', '/world-trip', '/ghost', '/clock', '/antipode', '/mixups', '/conquest', '/regions', '/draw-country', '/time-travel', '/old-flags'];
/** The nav entry a path belongs to (a game counts as Quizzen). */
export const navOwner = (path: string) => (QUIZ_ROUTES.includes(path) ? '/quizzes' : path.startsWith('/travels/') ? '/travels' : path);

/** Where "back" leads when the app has no earlier page, such as after opening a shared link or a notification. */
export function parentRoute(path: string, search = ''): string {
  const p = new URLSearchParams(search);
  if (path === '/quizzes' && p.has('start')) return '/quizzes';
  if (path === '/regions' && p.has('c')) return '/regions';
  if (path === '/mixups' && p.has('pair')) return '/mixups';
  if (path === '/hop' || path === '/dagprik') return '/daily';
  const owner = navOwner(path);
  return owner === path ? '/' : owner;
}

/** Is there an earlier page of the app itself? React Router numbers its history entries; the first one is 0. */
export const canGoBack = () => ((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0;
