import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Heart, Lock, RotateCcw, Skull, Swords, Trophy } from 'lucide-react';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { Icon } from '@/components/Icon';
import { useReducedMotion } from '@/state/settings';
import { BOSSES, BOSS_LIVES, bossById, bossConfig, bossDefeated, bossHeartsKey, bossPhase, bossUnlocked, type Boss } from '@/lib/bosses';
import type { QuizConfig } from '@/lib/quiz/types';

export interface BossResult { id: string; won: boolean; first: boolean; hearts: number; hp: number; xp: number }

export function BossPortrait({ boss, size = 56, locked = false, shake = false }: { boss: Boss; size?: number; locked?: boolean; shake?: boolean }) {
  const reduced = useReducedMotion();
  return (
    <motion.span
      className={`relative grid shrink-0 place-items-center rounded-2xl text-white shadow-md ${locked ? 'bg-raised' : ''}`}
      style={{ width: size, height: size, ...(locked ? {} : { background: `linear-gradient(135deg, ${boss.from}, ${boss.to})` }) }}
      animate={shake && !reduced ? { x: [0, -6, 6, -4, 4, 0], rotate: [0, -4, 4, 0] } : { x: 0 }}
      transition={{ duration: 0.4 }}
    >
      {locked ? <Lock className="text-muted" size={size * 0.4} /> : <Icon name={boss.icon} size={size * 0.5} />}
    </motion.span>
  );
}

/** Health bar of the boss above the question, with the damage of the last hit. */
export function BossHud({ boss, hp, hit }: { boss: Boss; hp: number; hit: { dmg: number; crit: boolean; key: number } | null }) {
  const { t } = useT();
  const reduced = useReducedMotion();
  const phase = bossPhase(hp, boss.hp);
  return (
    <div className="card mb-5 flex items-center gap-3 p-3 sm:p-4" data-testid="boss-hud">
      <BossPortrait key={hit?.key ?? 0} boss={boss} size={52} shake={!!hit} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate font-display text-lg font-semibold">{t(`boss.${boss.id}` as never)}</span>
          <span className="shrink-0 text-xs font-bold text-muted">{t('boss.phase', { n: phase })}</span>
        </div>
        <div className="mt-1.5 flex gap-0.5" role="meter" aria-label={t('boss.health')} aria-valuemin={0} aria-valuemax={boss.hp} aria-valuenow={hp}>
          {Array.from({ length: boss.hp }, (_, i) => (
            <span key={i} className={`h-2.5 flex-1 rounded-sm transition-colors duration-300 ${i < hp ? (phase === 3 ? 'bg-bad' : phase === 2 ? 'bg-warn' : 'bg-good') : 'bg-raised'}`} />
          ))}
        </div>
      </div>
      <div className="relative w-14 shrink-0 text-center">
        <AnimatePresence>
          {hit && (
            <motion.span key={hit.key} className={`absolute inset-x-0 -top-2 font-display text-xl font-bold ${hit.crit ? 'text-warn' : 'text-bad'}`}
              initial={reduced ? false : { opacity: 0, y: 8, scale: 0.8 }} animate={{ opacity: 1, y: -4, scale: 1 }} exit={{ opacity: 0, y: -16 }} transition={{ duration: 0.35 }}>
              −{hit.dmg}
            </motion.span>
          )}
        </AnimatePresence>
        {hit?.crit && <span className="mt-5 block text-[10px] font-bold uppercase tracking-wider text-warn">{t('boss.crit')}</span>}
      </div>
    </div>
  );
}

/** Win or loss of a boss fight on the results screen. */
export function BossOutcome({ result, onPlay }: { result: BossResult; onPlay?: (cfg: QuizConfig) => void }) {
  const { t } = useT();
  const boss = bossById(result.id);
  if (!boss) return null;
  const next = BOSSES[BOSSES.findIndex((b) => b.id === boss.id) + 1];
  return (
    <div className="flex flex-wrap items-center gap-4 border-b border-line p-5" data-testid="boss-outcome">
      <BossPortrait boss={boss} size={64} />
      <div className="min-w-0 flex-1">
        <div className="h-display flex items-center gap-2 text-xl">
          {result.won ? <Trophy className="h-5 w-5 text-warn" /> : <Skull className="h-5 w-5 text-bad" />}
          {t(result.won ? 'boss.won' : 'boss.lost', { name: t(`boss.${boss.id}` as never) })}
        </div>
        <p className="mt-1 text-sm text-muted">
          {result.won
            ? `${t('boss.wonText', { n: result.hearts })}${result.xp ? ` · +${result.xp} XP` : ''}${result.first && next ? ` · ${t('boss.unlocked', { name: t(`boss.${next.id}` as never) })}` : ''}`
            : t('boss.lostText', { n: result.hp })}
        </p>
        <div className="mt-1 flex gap-0.5 text-bad" aria-label={t('quiz.lives', { n: result.hearts })}>
          {Array.from({ length: BOSS_LIVES }, (_, i) => <Heart key={i} className={`h-4 w-4 ${i < result.hearts ? 'fill-bad' : 'opacity-25'}`} />)}
        </div>
      </div>
      {onPlay && (
        <div className="flex flex-wrap gap-2">
          {!result.won && <button className="btn-primary" onClick={() => onPlay(bossConfig(boss))}><RotateCcw className="h-4 w-4" />{t('boss.retry')}</button>}
          {result.won && next && <button className="btn-primary" onClick={() => onPlay(bossConfig(next))} data-testid="next-boss">{t('boss.next')}<ArrowRight className="h-4 w-4" /></button>}
        </div>
      )}
    </div>
  );
}

/** The row of bosses on the quiz page. */
export function BossList({ onStart }: { onStart: (cfg: QuizConfig) => void }) {
  const { t } = useT();
  const counters = useProgress((s) => s.counters);
  const records = useProgress((s) => s.records);
  const beaten = BOSSES.filter((b) => bossDefeated(counters, b.id)).length;
  return (
    <section className="mb-6" data-testid="boss-list">
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <h2 className="h-display flex items-center gap-2 text-xl"><Swords className="h-5 w-5 text-bad" />{t('boss.title')}</h2>
          <p className="text-sm text-muted">{t('boss.subtitle')}</p>
        </div>
        <span className="chip shrink-0 tabular-nums">{beaten}/{BOSSES.length}</span>
      </div>
      <div className="-mx-1 flex gap-2.5 overflow-x-auto px-1 pb-2">
        {BOSSES.map((b) => {
          const open = bossUnlocked(counters, b.id);
          const won = bossDefeated(counters, b.id);
          const hearts = records[bossHeartsKey(b.id)]?.value ?? 0;
          return (
            <button key={b.id} type="button" disabled={!open} onClick={() => onStart(bossConfig(b))} data-testid={`boss-${b.id}`}
              className={`card flex w-36 shrink-0 flex-col items-center gap-2 p-3 text-center transition ${open ? 'hover:-translate-y-0.5 hover:border-bad/40 hover:shadow-lift' : 'opacity-60'}`}>
              <BossPortrait boss={b} size={56} locked={!open} />
              <span className="font-display text-sm font-semibold leading-tight">{open ? t(`boss.${b.id}` as never) : t('boss.locked')}</span>
              <span className="text-[11px] text-muted">{t(`region.${b.region}` as never)}</span>
              {won
                ? <span className="flex items-center gap-0.5 text-bad">{Array.from({ length: BOSS_LIVES }, (_, i) => <Heart key={i} className={`h-3 w-3 ${i < hearts ? 'fill-bad' : 'opacity-25'}`} />)}</span>
                : <span className="text-[11px] font-semibold text-faint">{open ? t('boss.fight') : t('boss.beatPrev')}</span>}
            </button>
          );
        })}
      </div>
    </section>
  );
}
