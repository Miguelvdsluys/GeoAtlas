import { motion } from 'framer-motion';
import { Medal, Sparkles, Users } from 'lucide-react';
import { useT } from '@/i18n';
import type { CoopMedal, CoopResult, MatchScore } from '@/lib/multiplayer';

const MEDAL_COLOR: Record<CoopMedal, string> = { gold: '#e9c46a', silver: '#c7d1da', bronze: '#c98b5a', none: 'rgb(var(--faint))' };
const NEXT: Record<CoopMedal, { medal: CoopMedal; at: number } | null> = {
  none: { medal: 'bronze', at: 400 }, bronze: { medal: 'silver', at: 700 }, silver: { medal: 'gold', at: 1000 }, gold: null,
};

/** Team score during a co-op match: points together and the medal you are heading for. */
export function CoopStrip({ result }: { result: CoopResult }) {
  const { t, num } = useT();
  const next = NEXT[result.medal];
  return (
    <section className="match-live-strip sticky top-20 z-20 flex items-center gap-3 rounded-2xl border border-line bg-bg/95 p-3 shadow-lg backdrop-blur lg:top-3" aria-label={t('coop.team')} data-testid="coop-strip">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent"><Users className="h-5 w-5" /></span>
      <div className="min-w-0 flex-1">
        <div className="label">{t('coop.team')}</div>
        <div className="font-display text-xl font-bold text-accent">{num(result.total)} <span className="text-xs text-muted">{t('multi.points')}</span></div>
      </div>
      <div className="text-right text-xs text-muted">
        <div className="flex items-center justify-end gap-1 font-semibold" style={{ color: MEDAL_COLOR[result.medal] }}><Medal className="h-4 w-4" />{t(`coop.medal.${result.medal}`)}</div>
        <div>{next ? t('coop.toNext', { medal: t(`coop.medal.${next.medal}`), n: num(next.at) }) : t('coop.perAnswer', { n: num(result.perAnswer) })}</div>
      </div>
    </section>
  );
}

/** End of a co-op match: the team medal, perfect team rounds and what everyone added. */
export function CoopFinish({ result, scores, me }: { result: CoopResult; scores: MatchScore[]; me: string }) {
  const { t, num } = useT();
  const max = Math.max(1, ...scores.map((s) => s.score));
  return (
    <div className="space-y-4" data-testid="coop-finish">
      <motion.div className="mx-auto grid h-28 w-28 place-items-center rounded-full shadow-lg" style={{ background: `radial-gradient(circle at 35% 30%, #fff8, ${MEDAL_COLOR[result.medal]})` }}
        initial={{ scale: 0.6, rotate: -20, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring' }}>
        <Medal className="h-12 w-12 text-white drop-shadow" />
      </motion.div>
      <div>
        <div className="h-display text-2xl">{t(result.medal === 'none' ? 'coop.noMedal' : 'coop.won', { medal: t(`coop.medal.${result.medal}`) })}</div>
        <p className="text-muted">{t('coop.summary', { total: num(result.total), avg: num(result.perAnswer) })}</p>
        {result.perfect > 0 && <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-good/10 px-3 py-1 text-sm font-bold text-good"><Sparkles className="h-4 w-4" />{t('coop.perfect', { n: result.perfect })}</p>}
      </div>
      <ul className="space-y-1.5 text-left">
        {scores.map((s) => (
          <li key={s.uid} className={`rounded-xl px-3 py-2 text-sm ${s.uid === me ? 'bg-accent/10' : 'bg-raised'}`}>
            <div className="flex justify-between gap-2"><span className="truncate font-semibold">{s.name}{s.uid === me ? ` (${t('multi.you')})` : ''}</span><span className="font-bold text-accent">{num(s.score)}</span></div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface"><div className="h-full rounded-full bg-accent" style={{ width: `${(s.score / max) * 100}%` }} /></div>
          </li>
        ))}
      </ul>
    </div>
  );
}
