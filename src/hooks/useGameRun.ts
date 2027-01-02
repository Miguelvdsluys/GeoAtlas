import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { clearGame, loadGame, saveGame } from '@/lib/gameResume';

/** `?go=` continues a round that was left halfway (see openGame). Read once; then it leaves the address. */
export function useGo(): string | null {
  const [params, setParams] = useSearchParams();
  const [go] = useState(() => params.get('go'));
  useEffect(() => { if (go) setParams((p) => { p.delete('go'); return p; }, { replace: true }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return go;
}

/**
 * A round of a game with its own page: the questions, the answers so far and the question on screen. It is kept on the
 * device after every answer, and picked up again when the same level or free game is opened later.
 */
export function useGameRun<Q, G, D>(key: string, io: {
  /** the questions of a new round */
  fresh: () => Q[];
  /** a question as a line of text and back; `open` throws when it no longer exists */
  pack: (q: Q) => string; open: (line: string) => Q;
  /** an answer without its question, and back */
  save: (g: G) => unknown; restore: (q: Q, saved: never) => G;
  draft: D;
}) {
  const [start] = useState(() => {
    const s = loadGame(key);
    if (s) try {
      const round = s.round.map(io.open);
      return { round, given: s.given.map((g, n) => io.restore(round[n], g as never)), draft: (s.draft as D | undefined) ?? io.draft };
    } catch { /* a question that no longer exists: start afresh */ }
    return { round: io.fresh(), given: [] as G[], draft: io.draft };
  });
  const { round } = start;
  const from = start.given.length;
  const [given, setGiven] = useState(start.given);
  const [i, setI] = useState(from);
  const [draft, setDraft] = useState<D>(start.draft);
  const [ended, setEnded] = useState(false);
  useEffect(() => {
    // nothing to keep before the first answer, nor after the last one
    if (!given.length || given.length >= round.length || ended) return;
    saveGame({ key, ts: Date.now(), round: round.map(io.pack), given: given.map(io.save), draft: given.length === i ? draft : undefined });
  }, [given, draft, i, ended]); // eslint-disable-line react-hooks/exhaustive-deps
  return {
    round, given, setGiven, draft, setDraft, i,
    /** to the next question, with a clean sheet */
    next: () => { setI((n) => n + 1); setDraft(io.draft); },
    done: ended || i >= round.length,
    /** the round counts now: it is not continued any more. `early`: go to the result right away */
    finish: (early: boolean) => { clearGame(key); if (early) setEnded(true); },
    /** the question a round that was left earlier goes on with, as long as it is on screen */
    resumedAt: from > 0 && given.length === from ? from + 1 : null,
  };
}
