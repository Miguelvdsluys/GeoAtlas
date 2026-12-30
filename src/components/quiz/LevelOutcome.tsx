import { motion } from 'framer-motion';
import { Lock, RotateCcw, Star } from 'lucide-react';
import { useT } from '@/i18n';
import { levelById, levelConfig, levelNeeds, levelTheme, levelsFor, levelUnlocked } from '@/lib/levels';
import { useProgress } from '@/state/progress';
import type { QuizConfig } from '@/lib/quiz/types';
import { FriendsLevel } from '@/components/FriendsBoard';

export interface LevelOutcome { score: number; stars: number; prevStars: number; best: number; correct?: number; total?: number; ms?: number; bestMs?: number }

export const fmtDuration = (ms: number) => { const s = Math.round(ms / 1000); return s < 60 ? `${s} s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/** Result of a level attempt: stars, whether the next level opened, retry / next buttons and friends' scores. */
export function LevelOutcomePanel({ id, outcome, onPlay }: { id: string; outcome: LevelOutcome; onPlay?: (c: QuizConfig) => void }) {
  const { t } = useT();
  const played = useProgress((s) => s.levels) ?? {};
  const def = levelById(id);
  if (!def) return null;
  const passed = outcome.stars > 0;
  const next = levelsFor(def.mode)[def.n] ?? null;
  // was the next level still closed before this attempt?
  const opened = passed && outcome.prevStars === 0 && !!next && !levelUnlocked({ ...played, [id]: { ...played[id], stars: 0 } }, next);
  const nextClosed = !!next && !levelUnlocked(played, next);
  const [need, two, three] = levelNeeds(def);
  return (
    <div className="grid gap-5 border-b border-line p-5 sm:grid-cols-2">
      <div>
        <div className="label">{t('levels.level', { n: def.n })} · {t(`region.${def.region}` as never)}{def.pool ? ` · ${t('levels.top', { n: def.pool })}` : ''}{levelTheme(def) ? ` · ${t(`variant.${levelTheme(def)}` as never)}` : ''} · {t(`diff.${def.tier}` as never)}</div>
        <div className="mt-2 flex gap-1.5" aria-label={t('levels.stars', { n: outcome.stars })}>
          {[1, 2, 3].map((s) => (
            <motion.span key={s} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.2 + s * 0.15, type: 'spring' }}>
              <Star className={`h-9 w-9 ${s <= outcome.stars ? 'fill-warn text-warn' : 'text-line'}`} />
            </motion.span>
          ))}
        </div>
        {outcome.correct != null && <p className="mt-2 font-display text-xl font-semibold">{t('levels.score', { n: outcome.correct, total: outcome.total ?? def.count })}</p>}
        <p className="mt-1 text-sm font-semibold">{passed ? (opened ? t('levels.unlockedNext', { n: def.n + 1 }) : t('levels.passed')) : t('levels.notPassed', { n: need, total: def.count })}</p>
        {outcome.ms != null && (
          <p className="mt-1 text-xs text-muted">{t('levels.time', { time: fmtDuration(outcome.ms) })}{outcome.bestMs ? ` · ${t('levels.bestTime', { time: fmtDuration(outcome.bestMs) })}` : ''}</p>
        )}
        {outcome.stars < 3 && <p className="mt-1 text-xs text-muted">{t('levels.starHint', { two, three, total: def.count })}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          {onPlay && <button className="btn-secondary" onClick={() => onPlay(levelConfig(def))}><RotateCcw className="h-4 w-4" />{t('levels.retry')}</button>}
          {onPlay && next && nextClosed && (<span className="flex items-center gap-1.5 text-xs text-muted"><Lock className="h-3.5 w-3.5" />{t('levels.lockedNext', { n: next.n })}</span>)}
        </div>
      </div>
      <FriendsLevel id={id} />
    </div>
  );
}
