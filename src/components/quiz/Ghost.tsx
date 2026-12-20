import { useEffect, useRef, useState } from 'react';
import { Ghost as GhostIcon, RotateCcw, Trophy } from 'lucide-react';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { decodeTrail, ghostAt, raceOutcome, trailCorrect, trailTime, type GhostStep } from '@/lib/ghost';
import type { QuizConfig } from '@/lib/quiz/types';
import { fmtDuration } from './LevelOutcome';

export interface GhostRun { uid: string; name: string; trail: GhostStep[] }
const KEY = 'geoatlas-ghost';

/** Keeps the ghost you chose (friend, level, trail) on the device, so the race survives a restart of the app. */
export function saveGhost(level: string, g: { uid: string; name: string; trail: string }) {
  try { localStorage.setItem(KEY, JSON.stringify({ level, ...g })); } catch { /* ignore */ }
}
export function loadGhost(cfg: Pick<QuizConfig, 'level' | 'ghost'>): GhostRun | null {
  if (!cfg.level || !cfg.ghost) return null;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null') as { level: string; uid: string; name: string; trail: string } | null;
    if (!raw || raw.level !== cfg.level || raw.uid !== cfg.ghost) return null;
    const trail = decodeTrail(raw.trail);
    return trail.length ? { uid: raw.uid, name: String(raw.name).slice(0, 40), trail } : null;
  } catch { return null; }
}
/** The ghost of this quiz, read once when it starts. */
export function useGhost(cfg: Pick<QuizConfig, 'level' | 'ghost'>): GhostRun | null {
  const [g] = useState(() => loadGhost(cfg));
  return g;
}

/** Live bar during the race: how far you and the ghost are, and who leads. */
export function GhostBar({ ghost, startTs, mine, total }: { ghost: GhostRun; startTs: number; mine: { r: { correct: boolean } }[]; total: number }) {
  const { t } = useT();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(id); }, []);
  const g = ghostAt(ghost.trail, now - startTs);
  const me = mine.filter((d) => d.r.correct).length;
  const n = Number.isFinite(total) ? total : ghost.trail.length;
  const lead = me > g.correct ? 'me' : me < g.correct ? 'ghost' : 'even';
  return (
    <div className="mb-3 rounded-2xl border border-line bg-surface p-3" data-testid="ghost-bar" aria-label={t('ghost.title')}>
      <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
        <span className="flex items-center gap-1.5"><GhostIcon className="h-4 w-4 text-ocean" />{t('ghost.vs', { name: ghost.name })}</span>
        <span className={lead === 'me' ? 'text-good' : lead === 'ghost' ? 'text-bad' : 'text-muted'}>{t(`ghost.lead.${lead}` as never)}</span>
      </div>
      <Lane label={t('friends.you')} value={mine.length / n} right={me} tone="bg-accent" />
      <Lane label={ghost.name} value={g.answered / n} right={g.correct} tone="bg-ocean/70" ghost />
    </div>
  );
}

function Lane({ label, value, right, tone, ghost = false }: { label: string; value: number; right: number; tone: string; ghost?: boolean }) {
  return (
    <div className="mt-1 flex items-center gap-2 text-xs">
      <span className="w-16 truncate text-muted">{label}</span>
      <div className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-raised">
        <div className={`absolute inset-y-0 left-0 rounded-full transition-[width] duration-300 ${tone} ${ghost ? 'opacity-70' : ''}`} style={{ width: `${Math.min(100, value * 100)}%` }} />
      </div>
      <span className="w-6 text-right font-bold tabular-nums">{right}</span>
    </div>
  );
}

/** Result of the race on the results screen. */
export function GhostOutcome({ ghost, mine, onRace }: { ghost: GhostRun; mine: GhostStep[]; onRace?: () => void }) {
  const { t } = useT();
  const outcome = raceOutcome(mine, ghost.trail);
  const counted = useRef(false);
  useEffect(() => {
    if (counted.current) return;
    counted.current = true;
    const st = useProgress.getState();
    st.bumpCounter('ghost:raced');
    if (outcome === 'won') st.bumpCounter('ghost:won');
  }, [outcome]);
  return (
    <div className="border-b border-line p-5" data-testid="ghost-outcome">
      <div className="flex items-center gap-3">
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${outcome === 'won' ? 'bg-good/15 text-good' : outcome === 'lost' ? 'bg-bad/15 text-bad' : 'bg-raised text-muted'}`}>
          {outcome === 'won' ? <Trophy className="h-6 w-6" /> : <GhostIcon className="h-6 w-6" />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="font-bold">{t(`ghost.${outcome}` as never, { name: ghost.name })}</div>
          <div className="text-sm text-muted">
            {t('ghost.compare', { me: trailCorrect(mine), meTime: fmtDuration(trailTime(mine)), them: trailCorrect(ghost.trail), themTime: fmtDuration(trailTime(ghost.trail)), name: ghost.name })}
          </div>
        </div>
        {onRace && outcome !== 'won' && <button className="btn-secondary shrink-0" onClick={onRace}><RotateCcw className="h-4 w-4" />{t('ghost.again')}</button>}
      </div>
    </div>
  );
}
