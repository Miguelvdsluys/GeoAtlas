import { useMemo, useState } from 'react';
import { Check, ChevronLeft, Eye, Flag as FlagIcon, Route, RotateCcw } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { useGameScreen } from '@/hooks/useGameScreen';
import { Confetti, CountryInput, PageHeader, ProgressBar } from '@/components/ui';
import { Flag } from '@/components/map/Silhouette';
import { WorldMap, type CountryMark } from '@/components/map/WorldMap';
import { GEO_LINES, lineCountries, lineRecordKey, lineScore, lineSegments, lineXp, type LineId } from '@/lib/lines';
import { sfx } from '@/lib/sound';
import { checkAchievements } from '@/components/quiz/rewards';
import { useBackHandler } from '@/hooks/useBackHandler';

export default function LinesPage() {
  const { t } = useT();
  const [line, setLine] = useState<LineId | null>(null);
  const [run, setRun] = useState(0);
  const records = useProgress((s) => s.records);
  useBackHandler(!!line && (() => setLine(null)));
  if (line) return <LineGame key={`${line}-${run}`} id={line} onExit={() => setLine(null)} onRestart={() => setRun((n) => n + 1)} />;
  return (
    <div>
      <PageHeader eyebrow={t('nav.quizzes')} title={t('lines.title')} subtitle={t('lines.subtitle')} icon={<Route className="h-6 w-6" />} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {GEO_LINES.map((l) => {
          const best = records[lineRecordKey(l.id)]?.value;
          return (
            <button key={l.id} type="button" onClick={() => setLine(l.id)} data-testid={`line-${l.id}`} className="card flex items-center gap-3 p-4 text-left transition hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-lift">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent"><Route className={`h-5 w-5 ${l.kind === 'lng' ? 'rotate-90' : ''}`} /></span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-lg font-semibold">{t(`lines.${l.id}` as never)}</span>
                <span className="block text-xs text-muted">{t('lines.count', { n: lineCountries(l.id).length })}{best !== undefined ? ` · ${t('lines.best', { pct: best })}` : ''}</span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-5 text-sm text-muted">{t('lines.how')}</p>
    </div>
  );
}

function LineGame({ id, onExit, onRestart }: { id: LineId; onExit: () => void; onRestart: () => void }) {
  const atlas = useAtlas();
  const { t, name } = useT();
  const answer = useMemo(() => new Set(lineCountries(id)), [id]);
  const segments = useMemo(() => lineSegments(id), [id]);
  const [found, setFound] = useState<string[]>([]);
  const [wrong, setWrong] = useState<string[]>([]);
  const [done, setDone] = useState(false);
  const [last, setLast] = useState<{ id: string; ok: boolean } | null>(null);
  const addGame = useProgress((s) => s.addGameResult);
  const setRecord = useProgress((s) => s.setRecord);
  useGameScreen(!done);

  const finish = (f: string[], w: string[]) => {
    setDone(true);
    const r = { found: f.length, total: answer.size, wrong: w.length };
    const perfect = r.found === r.total && r.wrong === 0;
    addGame(lineXp(r), { 'lines:done': 1, ...(perfect ? { 'lines:perfect': 1 } : {}) });
    setRecord(lineRecordKey(id), Math.round(lineScore(r) * 100));
    sfx.finish();
    checkAchievements(atlas);
  };
  const tap = (cid: string) => {
    if (done || found.includes(cid) || wrong.includes(cid)) return;
    if (answer.has(cid)) {
      const f = [...found, cid];
      setFound(f);
      setLast({ id: cid, ok: true });
      sfx.correct();
      if (f.length === answer.size) finish(f, wrong);
    } else {
      setWrong([...wrong, cid]);
      setLast({ id: cid, ok: false });
      sfx.wrong();
    }
  };

  const marks = useMemo(() => {
    const m: Record<string, CountryMark> = {};
    if (done) for (const c of answer) m[c] = 'target';
    for (const c of wrong) m[c] = 'wrong';
    for (const c of found) m[c] = 'correct';
    return m;
  }, [answer, found, wrong, done]);
  const r = { found: found.length, total: answer.size, wrong: wrong.length };
  const tried = useMemo(() => new Set([...found, ...wrong]), [found, wrong]);

  return (
    <div>
      <Confetti show={done && r.found === r.total && r.wrong === 0} />
      <div className="mb-3 flex items-center gap-3">
        <button className="btn-ghost h-10 w-10 shrink-0 p-0" onClick={onExit} aria-label={t('common.back')}><ChevronLeft className="h-5 w-5" /></button>
        <div className="min-w-0 flex-1">
          <h1 className="h-display truncate text-2xl">{t(`lines.${id}` as never)}</h1>
          <ProgressBar value={found.length / answer.size} label={t('lines.progress')} />
        </div>
        <span className="chip tabular-nums" data-testid="lines-count">{found.length}/{answer.size}</span>
      </div>
      <div className="card overflow-hidden">
        <div className="h-[52vh] min-h-[300px]">
          <WorldMap layer="plain" quiz={!done} marks={marks} lines={segments} showLabels={done} ariaLabel={t(`lines.${id}` as never)} />
        </div>
        {!done && (
          <div className="border-t border-line p-3 sm:p-4">
            <CountryInput onPick={(c) => tap(c.id)} exclude={tried} placeholder={t('lines.placeholder')} ariaLabel={t('lines.placeholder')} />
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3 border-t border-line p-3 sm:p-4">
          {done ? (
            <div className="flex min-w-0 flex-1 basis-60 flex-wrap items-center gap-3" role="status" data-testid="lines-result">
              <span className="font-bold">{t('lines.result', { found: r.found, total: r.total, wrong: r.wrong })}</span>
              <span className="text-sm text-accent">+{lineXp(r)} XP</span>
            </div>
          ) : (
            <p className="min-w-0 flex-1 text-sm text-muted" aria-live="polite">
              {last ? (last.ok ? <span className="text-good"><Check className="mr-1 inline h-4 w-4" />{name(atlas.byId.get(last.id))}</span> : <span className="text-bad">{t('lines.miss', { name: name(atlas.byId.get(last.id)) })}</span>) : t('lines.tap')}
              {wrong.length > 0 && <span className="ml-2 text-xs">· {t('lines.wrong', { n: wrong.length })}</span>}
            </p>
          )}
          {done && <button className="btn-secondary" onClick={onExit}><ChevronLeft className="h-4 w-4" />{t('lines.other')}</button>}
          {done
            ? <button className="btn-primary" onClick={onRestart}><RotateCcw className="h-4 w-4" />{t('lines.again')}</button>
            : <button className="btn-secondary" onClick={() => finish(found, wrong)} data-testid="lines-giveup"><Eye className="h-4 w-4" />{t('lines.reveal')}</button>}
        </div>
        {done && (
          <ul className="flex flex-wrap gap-2 border-t border-line p-3 text-sm sm:p-4">
            {lineCountries(id).map((c) => (
              <li key={c} className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 ${found.includes(c) ? 'bg-good/15' : 'bg-raised text-muted'}`}>
                <Flag code={atlas.byId.get(c)?.cca2} className="h-3 w-4 rounded-sm" />{name(atlas.byId.get(c))}{!found.includes(c) && <FlagIcon className="h-3 w-3" aria-label={t('lines.missed')} />}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
