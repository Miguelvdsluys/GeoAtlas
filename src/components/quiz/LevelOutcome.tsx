import { motion } from 'framer-motion';
import { ArrowRight, Lock, RotateCcw, Star } from 'lucide-react';
import { useT } from '@/i18n';
import { LEVEL_COUNT, PASS, levelById, levelConfig, levelsFor } from '@/lib/levels';
import type { QuizConfig } from '@/lib/quiz/types';
import { FriendsLevel } from '@/components/FriendsBoard';

export interface LevelOutcome { score: number; stars: number; prevStars: number; best: number }

/** Result of a level attempt: stars, whether the next level opened, retry / next buttons and friends' scores. */
export function LevelOutcomePanel({ id, outcome, onPlay }: { id: string; outcome: LevelOutcome; onPlay?: (c: QuizConfig) => void }) {
  const { t } = useT();
  const def = levelById(id);
  if (!def) return null;
  const passed = outcome.stars > 0;
  const next = def.n < LEVEL_COUNT ? levelsFor(def.mode)[def.n] : null;
  const opened = passed && outcome.prevStars === 0 && !!next;
  return (
    <div className="grid gap-5 border-b border-line p-5 sm:grid-cols-2">
      <div>
        <div className="label">{t('levels.level', { n: def.n })} · {t(`region.${def.region}` as never)}{def.pool ? ` · ${t('levels.top', { n: def.pool })}` : ''} · {t(`diff.${def.tier}` as never)}</div>
        <div className="mt-2 flex gap-1.5" aria-label={t('levels.stars', { n: outcome.stars })}>
          {[1, 2, 3].map((s) => (
            <motion.span key={s} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.2 + s * 0.15, type: 'spring' }}>
              <Star className={`h-9 w-9 ${s <= outcome.stars ? 'fill-warn text-warn' : 'text-line'}`} />
            </motion.span>
          ))}
        </div>
        <p className="mt-2 text-sm font-semibold">{passed ? (opened ? t('levels.unlockedNext', { n: def.n + 1 }) : t('levels.passed')) : t('levels.notPassed', { pct: Math.round(PASS * 100) })}</p>
        {outcome.stars < 3 && <p className="mt-1 text-xs text-muted">{t('levels.starHint')}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          {onPlay && <button className="btn-secondary" onClick={() => onPlay(levelConfig(def))}><RotateCcw className="h-4 w-4" />{t('levels.retry')}</button>}
          {onPlay && next && (passed
            ? <button className="btn-primary" onClick={() => onPlay(levelConfig(next))}>{t('levels.next', { n: next.n })}<ArrowRight className="h-4 w-4" /></button>
            : <span className="flex items-center gap-1.5 text-xs text-muted"><Lock className="h-3.5 w-3.5" />{t('levels.lockedNext', { n: next.n })}</span>)}
        </div>
      </div>
      <FriendsLevel id={id} />
    </div>
  );
}
