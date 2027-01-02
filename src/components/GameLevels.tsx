import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CalendarCheck, Info, ListChecks, Lock, Play, RotateCcw, Star } from 'lucide-react';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { useBackHandler } from '@/hooks/useBackHandler';
import { Modal, Seg } from '@/components/ui';
import { FriendsLevel } from '@/components/FriendsBoard';
import { currentGameLevel, gameLevelById, gameLevels, gameStars, outcomeOf, type GameLevel, type GameOutcome, type LevelGame } from '@/lib/gameLevels';
import { starSteps, unlockedIn } from '@/lib/levels';

export const TIER_STYLE: Record<string, string> = { beginner: 'bg-good', medium: 'bg-accent', advanced: 'bg-warn', expert: 'bg-bad' };
const Stars = ({ n, size }: { n: number; size: string }) => { const { t } = useT(); return <span className="flex gap-0.5 text-warn" role="img" aria-label={t('levels.stars', { n })}>{[1, 2, 3].map((s) => <Star key={s} className={`${size} ${s <= n ? 'fill-current' : 'opacity-25'}`} />)}</span>; };
const pcts = (def: GameLevel) => starSteps(def.id).map((s) => Math.round(s * 100));

/** The level being played. `n` counts the attempts, so that playing again starts afresh. */
export function useLevelRun<G extends LevelGame>() {
  const [, setParams] = useSearchParams();
  const [run, setRun] = useState<{ def: GameLevel<G>; n: number } | null>(null);
  const stop = () => setRun(null);
  useBackHandler(!!run && stop);
  const play = (def: GameLevel<G>) => { setRun((r) => ({ def, n: (r?.n ?? 0) + 1 })); setParams((p) => { p.delete('level'); return p; }, { replace: true }); };
  return { run, play, stop };
}

/** Saves an attempt and says what it was worth. */
export function saveGameLevel(def: GameLevel, score: number): GameOutcome {
  const st = useProgress.getState();
  const out = outcomeOf(def, score, st.levels?.[def.id]);
  st.setLevel(def.id, out.pct / 100);
  return out;
}

interface Labels<G extends LevelGame> {
  /** What the level is about, such as the country. */
  place: (d: GameLevel<G>) => string;
  /** The kind of questions, when that differs per level. */
  kind?: (d: GameLevel<G>) => string;
  /** How many questions or drawings. */
  count: (d: GameLevel<G>) => string;
}

/** The start of a game: its levels, or playing freely (`children`). Which of the two is kept in the address. */
export function LevelsOrFree<G extends LevelGame>({ game, onPlay, children, ...labels }: Labels<G> & { game: G; onPlay: (d: GameLevel<G>) => void; children: ReactNode }) {
  const { t } = useT();
  const [params, setParams] = useSearchParams();
  const free = params.get('view') === 'free';
  return (
    <>
      <div className="mb-5"><Seg value={free ? 'free' : 'levels'} onChange={(v) => setParams(v === 'free' ? { view: 'free' } : {}, { replace: true })} options={[{ value: 'levels', label: t('levels.tab') }, { value: 'free', label: t('levels.free') }]} /></div>
      {free ? children : <Ladder game={game} onPlay={onPlay} {...labels} />}
    </>
  );
}

function Ladder<G extends LevelGame>({ game, onPlay, place, kind, count }: Labels<G> & { game: G; onPlay: (d: GameLevel<G>) => void }) {
  const { t } = useT();
  const [params, setParams] = useSearchParams();
  const levels = useProgress((s) => s.levels) ?? {};
  const defs = gameLevels(game);
  const st = gameStars(levels, game);
  const current = currentGameLevel(levels, game);
  const given = gameLevelById(game, params.get('level'));
  const [picked, setPicked] = useState<GameLevel<G> | null>(given && unlockedIn(defs, levels, given) ? given : null);
  const currentRef = useRef<HTMLButtonElement>(null);
  // a long ladder opens where you are
  useEffect(() => { if (current && current.n > 6) currentRef.current?.scrollIntoView?.({ block: 'center' }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const close = () => { setPicked(null); if (params.has('level')) setParams({}, { replace: true }); };
  return (
    <div data-testid="game-levels">
      <div className="mb-3 flex items-start justify-between gap-4 text-sm">
        <span className="text-muted">{t('gameLevels.intro')}</span>
        <span className="flex shrink-0 items-center gap-1 font-semibold text-warn"><Star className="h-4 w-4 fill-current" />{st.stars}/{st.max}</span>
      </div>
      <p className="mb-3 text-xs font-semibold text-muted">{t('levels.progress', { done: st.done, total: st.total })}</p>
      {(['beginner', 'medium', 'advanced', 'expert'] as const).map((tier) => {
        const list = defs.filter((d) => d.tier === tier);
        return (
          <section key={tier} className="mb-5" aria-label={t(`diff.${tier}` as never)}>
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold"><span className={`h-2.5 w-2.5 rounded-full ${TIER_STYLE[tier]}`} />{t(`diff.${tier}` as never)}
              <span className="font-normal text-muted">{list.filter((d) => levels[d.id]?.stars).length}/{list.length}</span></h2>
            <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-5">
              {list.map((d) => {
                const open = unlockedIn(defs, levels, d);
                const res = levels[d.id];
                return (
                  <li key={d.id}>
                    <button type="button" ref={d.id === current?.id ? currentRef : undefined} disabled={!open} onClick={() => setPicked(d)} data-testid={`level-${d.id}`}
                      className={`relative flex h-full w-full flex-col items-start gap-1 overflow-hidden rounded-2xl border p-3 pt-4 text-left transition ${open ? `${d.id === current?.id ? 'border-accent' : 'border-line'} bg-surface hover:-translate-y-0.5 hover:border-accent/50 hover:shadow-lift` : 'cursor-not-allowed border-line/60 bg-raised/60 opacity-60'}`}
                      aria-label={`${t('levels.level', { n: d.n })}: ${place(d)}${kind ? `, ${kind(d)}` : ''}, ${t(`diff.${d.tier}` as never)}${open ? '' : ` (${t('levels.locked')})`}`}>
                      <span className={`absolute inset-x-0 top-0 h-1 ${TIER_STYLE[d.tier]}`} />
                      <span className="flex w-full items-center justify-between">
                        <span className="font-display text-2xl font-semibold">{d.n}</span>
                        {open ? <Stars n={res?.stars ?? 0} size="h-3.5 w-3.5" /> : <Lock className="h-4 w-4 text-faint" />}
                      </span>
                      <span className="text-xs font-semibold">{place(d)}{d.master && <span className="font-normal text-muted"> · {t('levels.master')}</span>}</span>
                      {kind && <span className="text-[11px] text-muted">{kind(d)}</span>}
                      <span className="text-[11px] text-muted">{count(d)}</span>
                      {res && <span className="text-[11px] font-semibold text-accent">{t('levels.best', { pct: Math.round(res.best * 100) })}</span>}
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
      <Modal open={!!picked} onClose={close} title={picked ? t('levels.level', { n: picked.n }) : ''} wide>
        {picked && <Intro def={picked} place={place(picked)} what={[kind?.(picked), count(picked), t(`diff.${picked.tier}` as never)].filter(Boolean).join(' · ')} onBack={close} onStart={() => { setPicked(null); onPlay(picked); }} />}
      </Modal>
    </div>
  );
}

function Intro({ def, place, what, onBack, onStart }: { def: GameLevel; place: string; what: string; onBack: () => void; onStart: () => void }) {
  const { t } = useT();
  const res = useProgress((s) => s.levels?.[def.id]);
  const [need, two, three] = pcts(def);
  return (
    <div className="grid gap-5 sm:grid-cols-2" data-testid="game-level-intro">
      <div>
        <h3 className="font-display text-xl font-semibold">{place}</h3>
        <ul className="mt-3 space-y-2 text-sm">
          <li className="flex items-start gap-2"><ListChecks className="mt-0.5 h-4 w-4 shrink-0 text-accent" />{what}</li>
          <li className="flex items-start gap-2"><CalendarCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" />{t('gameLevels.same')}</li>
          {def.game === 'history' && <li className="flex items-start gap-2"><Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" />{t('gameLevels.partial')}</li>}
          <li className="flex items-start gap-2"><Star className="mt-0.5 h-4 w-4 shrink-0 text-warn" /><span>{t('gameLevels.need', { need, two, three })}</span></li>
        </ul>
        <p className="mt-3 text-sm font-semibold">{res ? t('draw.best', { pct: Math.round(res.best * 100) }) : <span className="text-muted">{t('levels.notPlayed')}</span>}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="btn-secondary" onClick={onBack}><ArrowLeft className="h-4 w-4" />{t('levels.back')}</button>
          <button type="button" className="btn-primary" onClick={onStart} data-testid="level-start"><Play className="h-4 w-4" />{t('levels.start')}</button>
        </div>
      </div>
      <FriendsLevel id={def.id} />
    </div>
  );
}

/** Under the score of a level: the stars, whether the next level is open, and how friends did. */
export function GameLevelResult<G extends LevelGame>({ def, out, onPlay, onLevels }: { def: GameLevel<G>; out: GameOutcome; onPlay: (d: GameLevel<G>) => void; onLevels: () => void }) {
  const { t } = useT();
  const levels = useProgress((s) => s.levels) ?? {};
  const defs = gameLevels(def.game);
  const next = defs[def.n];
  const open = !!next && unlockedIn(defs, levels, next);
  const [need, two, three] = pcts(def);
  return (
    <div className="card mt-4 p-5" data-testid="game-level-result">
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <div className="label">{t('levels.level', { n: def.n })} · {t(`diff.${def.tier}` as never)}</div>
          <div className="mt-2"><Stars n={out.stars} size="h-9 w-9" /></div>
          <p className="mt-2 text-sm font-semibold">{out.stars ? (out.prevStars === 0 && next ? t('levels.unlockedNext', { n: next.n }) : t('levels.passed')) : t('gameLevels.notPassed', { need })}</p>
          {out.stars < 3 && <p className="mt-1 text-xs text-muted">{t('gameLevels.need', { need, two, three })}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            {open && out.stars > 0 && <button type="button" className="btn-primary" onClick={() => onPlay(next)} data-testid="next-level">{t('levels.goNext', { n: next.n })}<ArrowRight className="h-4 w-4" /></button>}
            <button type="button" className={open && out.stars > 0 ? 'btn-secondary' : 'btn-primary'} onClick={() => onPlay(def)} data-testid="play-again"><RotateCcw className="h-4 w-4" />{t('quiz.playAgain')}</button>
            <button type="button" className="btn-secondary" onClick={onLevels} data-testid="all-levels"><ArrowLeft className="h-4 w-4" />{t('levels.back')}</button>
          </div>
        </div>
        <FriendsLevel id={def.id} />
      </div>
    </div>
  );
}
