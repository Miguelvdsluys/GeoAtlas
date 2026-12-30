import { useMemo, useState } from 'react';
import { ArrowRight, Brush, Check, RotateCcw, Share2, Star, X } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { useGameScreen } from '@/hooks/useGameScreen';
import { useGoBack } from '@/hooks/useGoBack';
import { Confetti, PageHeader, ProgressBar } from '@/components/ui';
import { Flag } from '@/components/map/Silhouette';
import { FH, FLAG_COLORS, FW, LAYOUTS, LAYOUT_IDS, UNPAINTED, flagRound, flagScore, flagStars, flagXp, shapeProps, type Drawing, type FlagAnswer, type FlagColor, type Layout } from '@/lib/flagDraw';
import { recentFlags, rememberFlags } from '@/lib/flagRecent';
import { shareText } from '@/lib/share';
import { sfx } from '@/lib/sound';
import { checkAchievements } from '@/components/quiz/rewards';

/** A drawing (or an empty layout) as an SVG flag; `onPaint` makes its parts tappable. */
export function FlagSvg({ d, onPaint, className = '', label }: { d: Drawing; onPaint?: (slot: number) => void; className?: string; label?: string }) {
  return (
    <svg viewBox={`0 0 ${FW} ${FH}`} className={`overflow-hidden rounded-md border border-line ${className}`} role={onPaint ? 'group' : 'img'} aria-label={label}>
      {LAYOUTS[d.layout].shapes.map((s, i) => {
        const p = shapeProps(s);
        const fill = d.colors[s.slot] ? FLAG_COLORS[d.colors[s.slot]!] : UNPAINTED;
        const common = {
          key: i, fill, stroke: d.colors[s.slot] ? 'none' : '#9aa4b1', strokeWidth: 0.6, strokeDasharray: '3 2',
          onClick: onPaint ? () => onPaint(s.slot) : undefined, className: onPaint ? 'cursor-pointer' : undefined, 'data-slot': s.slot,
        };
        if (p.kind === 'rect') return <rect {...common} x={p.x} y={p.y} width={p.width} height={p.height} />;
        if (p.kind === 'circle') return <circle {...common} cx={p.cx} cy={p.cy} r={p.r} />;
        return <polygon {...common} points={p.points} />;
      })}
    </svg>
  );
}

interface Played { a: FlagAnswer; d: Drawing; score: number }

export default function FlagDrawPage() {
  const [run, setRun] = useState(() => Date.now());
  return <FlagGame key={run} seed={`flags:${run}`} onRestart={() => setRun(Date.now())} />;
}

function FlagGame({ seed, onRestart }: { seed: string; onRestart: () => void }) {
  const atlas = useAtlas();
  const tx = useT();
  const { t, name } = tx;
  const round = useMemo(() => flagRound(seed, undefined, recentFlags()), [seed]);
  const [i, setI] = useState(0);
  const [d, setD] = useState<Drawing | null>(null);
  const [color, setColor] = useState<FlagColor>('red');
  const [played, setPlayed] = useState<Played[]>([]);
  const [shared, setShared] = useState<string | null>(null);
  const addGame = useProgress((s) => s.addGameResult);
  const setRecord = useProgress((s) => s.setRecord);
  const back = useGoBack();
  const finished = i >= round.length;
  const revealed = played.length > i;
  useGameScreen(!finished, i);
  const a = round[i];
  const country = atlas.byId.get(a?.id ?? '');

  const pickLayout = (l: Layout) => setD({ layout: l, colors: Array(LAYOUTS[l].slots).fill(null) });
  const paint = (slot: number) => setD((cur) => (cur ? { ...cur, colors: cur.colors.map((c, k) => (k === slot ? color : c)) } : cur));
  const check = () => {
    if (!d) return;
    const score = flagScore(d, a);
    const list = [...played, { a, d, score }];
    setPlayed(list);
    rememberFlags([a.id]);
    if (score >= 0.999) sfx.correct(); else sfx.wrong();
    if (list.length === round.length) {
      const xp = list.reduce((s, p) => s + flagXp(p.score), 0);
      const perfect = list.filter((p) => p.score >= 0.999).length;
      addGame(xp, { 'flagdraw:rounds': 1, 'flagdraw:perfect': perfect });
      setRecord('flagdraw:best', Math.round((list.reduce((s, p) => s + p.score, 0) / list.length) * 100));
      sfx.finish();
      checkAchievements(atlas);
    }
  };
  const next = () => { setI((n) => n + 1); setD(null); };

  if (finished) {
    const avg = played.reduce((s, p) => s + p.score, 0) / played.length;
    const xp = played.reduce((s, p) => s + flagXp(p.score), 0);
    const share = async () => setShared(await shareText(`🎨 GeoAtlas · ${t('flagdraw.title')}\n${played.map((p) => (p.score >= 0.999 ? '🟩' : p.score >= 0.6 ? '🟨' : '🟥')).join('')} ${Math.round(avg * 100)}%`));
    return (
      <div className="mx-auto max-w-3xl">
        <Confetti show={avg >= 0.999} />
        <PageHeader eyebrow={t('nav.quizzes')} title={t('flagdraw.title')} icon={<Brush className="h-6 w-6" />} />
        <div className="card p-5 sm:p-6" data-testid="flagdraw-result">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div><div className="label">{t('flagdraw.total')}</div><div className="stat-value">{Math.round(avg * 100)}%</div></div>
            <div className="font-display text-2xl font-semibold text-accent">+{xp} XP</div>
          </div>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {played.map((p) => (
              <li key={p.a.id} className="flex items-center gap-3 rounded-xl bg-raised p-3">
                <FlagSvg d={p.d} className="h-10 w-[60px] shrink-0" label={t('flagdraw.yours')} />
                <Flag code={atlas.byId.get(p.a.id)?.cca2} className="h-10 w-[60px] shrink-0 rounded-md" />
                <div className="min-w-0 flex-1 text-sm"><div className="truncate font-semibold">{name(atlas.byId.get(p.a.id))}</div><div className="text-muted">{Math.round(p.score * 100)}%</div></div>
              </li>
            ))}
          </ul>
          <div className="mt-5 flex flex-wrap gap-2">
            <button className="btn-primary" onClick={onRestart}><RotateCcw className="h-4 w-4" />{t('flagdraw.again')}</button>
            <button className="btn-secondary" onClick={share}><Share2 className="h-4 w-4" />{shared === 'copied' ? t('share.copied') : t('share.button')}</button>
          </div>
        </div>
      </div>
    );
  }

  const last = played[i];
  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex items-center gap-3">
        <button type="button" className="btn-ghost h-10 w-10 shrink-0 p-0" onClick={back} aria-label={t('quiz.stop')} data-testid="flagdraw-stop"><X className="h-5 w-5" /></button>
        <div className="flex-1"><ProgressBar value={played.length / round.length} label={t('quiz.progress')} /></div>
        <span className="chip tabular-nums">{i + 1}/{round.length}</span>
      </div>
      <header className="mb-5">
        <div className="label mb-1 flex items-center gap-2"><Brush className="h-4 w-4" />{t('flagdraw.title')}</div>
        <h1 className="h-display text-2xl sm:text-3xl">{t('flagdraw.draw', { name: name(country) })}</h1>
        <p className="mt-1 text-sm text-muted">{t('flagdraw.subtitle')}</p>
      </header>
      <div className="card p-4 sm:p-6">
        {!revealed && (
          <>
            <div className="label mb-2">{t('flagdraw.layout')}</div>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6" role="radiogroup" aria-label={t('flagdraw.layout')}>
              {LAYOUT_IDS.map((l) => (
                <button key={l} type="button" role="radio" aria-checked={d?.layout === l} onClick={() => pickLayout(l)} data-testid={`layout-${l}`}
                  className={`rounded-lg p-1 transition ${d?.layout === l ? 'bg-accent/15 ring-2 ring-accent' : 'hover:bg-raised'}`} aria-label={t(`flagdraw.l.${l}` as never)}>
                  <FlagSvg d={{ layout: l, colors: Array(LAYOUTS[l].slots).fill(null) }} className="w-full" />
                </button>
              ))}
            </div>
          </>
        )}
        {d && (
          <div className="mt-5 grid items-start gap-5 sm:grid-cols-[1fr_auto]">
            <div>
              <FlagSvg d={d} onPaint={revealed ? undefined : paint} className="w-full max-w-md" label={t('flagdraw.yours')} />
              {!revealed && <p className="mt-2 text-xs text-muted">{t('flagdraw.tap')}</p>}
            </div>
            {!revealed && (
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-2" role="radiogroup" aria-label={t('flagdraw.colors')}>
                {(Object.keys(FLAG_COLORS) as FlagColor[]).map((c) => (
                  <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={t(`flagdraw.c.${c}` as never)} onClick={() => setColor(c)} data-testid={`color-${c}`}
                    className={`h-11 w-11 rounded-full border-2 transition ${color === c ? 'scale-110 border-accent ring-2 ring-accent/40' : 'border-line'}`} style={{ background: FLAG_COLORS[c] }} />
                ))}
              </div>
            )}
          </div>
        )}
        {revealed && last && (
          <div className="mt-5 flex flex-wrap items-center gap-4 rounded-xl bg-raised p-4" role="status">
            <Flag code={country?.cca2} className="h-16 w-24 rounded-md" alt={name(country)} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 font-bold">{last.score >= 0.999 && <Check className="h-5 w-5 text-good" />}{t('flagdraw.match', { pct: Math.round(last.score * 100) })}</div>
              <div className="mt-1 flex text-warn">{[1, 2, 3].map((s) => <Star key={s} className={`h-4 w-4 ${s <= flagStars(last.score) ? 'fill-current' : 'opacity-25'}`} />)}</div>
              <div className="text-sm text-accent">+{flagXp(last.score)} XP</div>
            </div>
          </div>
        )}
        <div className="mt-5 flex justify-end">
          {revealed
            ? <button className="btn-primary" onClick={next} data-testid="flag-next">{i + 1 >= round.length ? t('quiz.results') : t('quiz.next')}<ArrowRight className="h-4 w-4" /></button>
            : <button className="btn-primary" onClick={check} disabled={!d || d.colors.some((c) => !c)} data-testid="flag-check"><Check className="h-4 w-4" />{t('flagdraw.check')}</button>}
        </div>
      </div>
    </div>
  );
}
