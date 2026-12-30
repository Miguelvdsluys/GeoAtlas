import { useEffect, useMemo, useRef, useState } from 'react';
import { useBackHandler } from '@/hooks/useBackHandler';
import { Timer, X, Check, Target, ChevronLeft, RotateCcw, Trophy } from 'lucide-react';
import { useGameScreen } from '@/hooks/useGameScreen';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { WorldMap, type CountryMark } from '@/components/map/WorldMap';
import { Flag } from '@/components/map/Silhouette';
import { bestMatch } from '@/lib/fuzzy';
import { regionPool } from '@/lib/quiz/engine';
import { RegionTag } from './RegionTag';
import { dayKey } from '@/lib/random';
import { sfx } from '@/lib/sound';
import { itemKey } from '@/lib/srs';
import type { QuizConfig } from '@/lib/quiz/types';
import type { Country } from '@/data/types';
import { checkAchievements } from './rewards';
import { allRunKey, encodeAllRun } from '@/lib/allRun';
import { FriendsAllCountries } from '@/components/FriendsBoard';
import { AnimatedNumber, Confetti, ProgressBar } from '@/components/ui';

const spell = (c: Country) => [c.name.nl, c.name.en, c.official.nl, c.official.en, ...c.alt];

export function AllCountries({ cfg, onExit, onRestart, onFinished }: { cfg: QuizConfig; onExit: () => void; onRestart: (c: QuizConfig) => void; onFinished?: () => void }) {
  const atlas = useAtlas();
  const tx = useT();
  const { t } = tx;
  const pool = useMemo(() => regionPool(atlas, cfg), [atlas, cfg]);
  const [named, setNamed] = useState<string[]>([]);
  const [val, setVal] = useState('');
  const [flash, setFlash] = useState<'ok' | 'dup' | null>(null);
  const [left, setLeft] = useState(cfg.timeLimit || 600);
  const [over, setOver] = useState(false);
  useGameScreen(!over);
  const [result, setResult] = useState<{ xp: number; record: boolean } | null>(null);
  const start = useRef(Date.now());
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (over) return;
    // by the clock, so the time also runs on while the app is in the background (a plain countdown stood still there)
    const id = setInterval(() => setLeft(Math.max(0, (cfg.timeLimit || 600) - Math.floor((Date.now() - start.current) / 1000))), 250);
    return () => clearInterval(id);
  }, [over, cfg.timeLimit]);
  useEffect(() => { if (left === 0 && !over) end(); });

  const onChange = (v: string) => {
    setVal(v);
    const m = bestMatch(v, pool, spell);
    if (m && m.exact) {
      if (named.includes(m.item.id)) { setFlash('dup'); return; }
      const nn = [...named, m.item.id];
      setNamed(nn);
      setVal('');
      setFlash('ok');
      sfx.correct();
      setTimeout(() => setFlash(null), 500);
      if (nn.length === pool.length) end(nn);
    }
  };
  const end = (list = named) => {
    if (over) return;
    setOver(true);
    const st = useProgress.getState();
    const ms = Date.now() - start.current;
    for (const id of list) st.recordAnswer(itemKey('loc', id), { score: 1, ms: 6000, hints: 0 });
    const xp = list.length * 4 + (list.length === pool.length ? 100 : 0);
    const recKey = `all:${cfg.region}:${cfg.timeLimit}`;
    const record = st.setRecord(recKey, list.length);
    // with the time, so friends with the same number see who was faster (shared in the levels document)
    st.setRecord(allRunKey(cfg.region, cfg.timeLimit), encodeAllRun(list.length, ms));
    st.finishQuiz({ id: `${start.current}`, mode: 'all-countries', region: cfg.region, difficulty: cfg.difficulty, gameMode: 'time-attack', ts: Date.now(), day: dayKey(), questions: pool.length, correct: list.length, score: list.length / pool.length, points: list.length, xp, durationMs: ms, mistakes: [] });
    st.addXp(xp);
    checkAchievements(atlas);
    sfx.finish();
    setResult({ xp, record });
    onFinished?.();
  };

  // leaving before the first country counts for nothing: no 0-score in the history and averages
  const stop = () => (named.length ? end() : onExit());

  const marks = useMemo(() => {
    const m: Record<string, CountryMark> = {};
    named.forEach((id) => (m[id] = 'correct'));
    if (over) pool.filter((c) => !named.includes(c.id)).forEach((c) => (m[c.id] = 'wrong'));
    return m;
  }, [named, over, pool]);
  const restrict = useMemo(() => new Set(pool.map((c) => c.id)), [pool]);
  const focus = useMemo(() => (cfg.region === 'world' ? null : pool.map((c) => c.id)), [cfg.region, pool]);
  const missing = pool.filter((c) => !named.includes(c.id)).sort((a, b) => tx.name(a).localeCompare(tx.name(b)));
  useBackHandler(!over && stop);
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  return (
    <div className="all-countries-game mx-auto max-w-6xl">
      <Confetti show={!!result?.record} />
      <div className="mb-4 flex items-center gap-3">
        <button className="btn-ghost h-10 w-10 p-0" onClick={() => (over ? onExit() : stop())} aria-label={t('quiz.stop')}><X className="h-5 w-5" /></button>
        <div className="flex-1"><ProgressBar value={named.length / pool.length} /></div>
        <span className="font-display text-xl font-semibold tabular-nums">{named.length}<span className="text-muted">/{pool.length}</span></span>
        <span className={`flex items-center gap-1 font-bold tabular-nums ${left < 30 && !over ? 'text-bad' : ''}`}><Timer className="h-4 w-4" />{fmt(left)}</span>
      </div>
      <RegionTag cfg={cfg} className="-mt-1 mb-3" />
      {!over ? (
        <div className="mx-auto mb-4 max-w-md">
          <input ref={inputRef} autoFocus className={`input text-center text-lg transition ${flash === 'ok' ? 'border-good ring-2 ring-good/30' : flash === 'dup' ? 'border-warn' : ''}`} value={val} onChange={(e) => onChange(e.target.value)} placeholder={t('all.placeholder')} aria-label={t('all.placeholder')} autoComplete="off" spellCheck={false} />
          <p className="mt-1.5 text-center text-xs text-muted">{flash === 'dup' ? t('all.duplicate') : t('all.help')}</p>
          <div className="mt-2 text-center"><button className="btn-ghost text-xs" onClick={stop}>{t('all.stop')}</button></div>
        </div>
      ) : result && (
        <div className="card card-pad mb-4 flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
          <div className="flex-1">
            <div className="label">{t('mode.all-countries.name')}</div>
            <div className="h-display text-3xl">{t('all.result', { n: named.length, total: pool.length })}</div>
            {result.record && <div className="mt-1 inline-flex items-center gap-1 text-sm font-bold text-sand"><Trophy className="h-4 w-4" />{t('quiz.newRecord')}</div>}
          </div>
          <div className="font-display text-3xl font-semibold text-accent">+<AnimatedNumber value={result.xp} /> XP</div>
          <div className="flex flex-wrap justify-center gap-2">
            <button className="btn-primary" onClick={() => onRestart(cfg)} data-testid="play-again"><RotateCcw className="h-4 w-4" />{t('quiz.playAgain')}</button>
            <button className="btn-secondary" onClick={onExit}><ChevronLeft className="h-4 w-4" />{t('common.back')}</button>
            {missing.length > 0 && <button className="btn-secondary" onClick={() => onRestart({ ...cfg, mode: 'find-country', variant: 'default', gameMode: 'practice', focusIds: missing.map((c) => c.id), count: Math.min(20, missing.length) })}><Target className="h-4 w-4" />{t('all.practiceMissing')}</button>}
          </div>
        </div>
      )}
      {result && <div className="card card-pad mb-4"><FriendsAllCountries region={cfg.region} limit={cfg.timeLimit} total={pool.length} /></div>}
      <div className="all-countries-map h-[48vh] min-h-[300px] overflow-hidden rounded-2xl border border-line">
        <WorldMap layer="plain" quiz={!over} marks={marks} restrict={restrict} focusIds={focus} showLabels={over} />
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="card card-pad">
          <div className="label mb-2 flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-good" />{t('all.named')} ({named.length})</div>
          <div className="flex flex-wrap gap-1.5">{named.slice().reverse().map((id) => <span key={id} className="chip"><Flag code={atlas.byId.get(id)?.cca2} className="h-3 w-4" />{tx.name(atlas.byId.get(id))}</span>)}</div>
        </div>
        {over && (
          <div className="card card-pad">
            <div className="label mb-2 flex items-center gap-1.5"><X className="h-3.5 w-3.5 text-bad" />{t('all.forgotten')} ({missing.length})</div>
            <div className="flex flex-wrap gap-1.5">{missing.map((c) => <span key={c.id} className="chip"><Flag code={c.cca2} className="h-3 w-4" />{tx.name(c)}</span>)}</div>
          </div>
        )}
      </div>
    </div>
  );
}
