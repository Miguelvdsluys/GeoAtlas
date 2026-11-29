import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Play, Trophy, Search } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { Icon } from '@/components/Icon';
import { Modal, PageHeader, Seg } from '@/components/ui';
import { Flag } from '@/components/map/Silhouette';
import { QuizRunner } from '@/components/quiz/QuizRunner';
import { AllCountries } from '@/components/quiz/AllCountries';
import { MODE_META, type GameMode, type InputMode, type QuizConfig, type QuizModeId, type RegionId } from '@/lib/quiz/types';
import type { Difficulty } from '@/lib/xp';

export const REGIONS: RegionId[] = ['world', 'europe', 'asia', 'africa', 'north-america', 'south-america', 'oceania', 'weak', 'custom'];
const DIFFS: Difficulty[] = ['beginner', 'medium', 'advanced', 'expert', 'adaptive'];
const GAMEMODES: GameMode[] = ['normal', 'untimed', 'time-attack', 'survival', 'marathon', 'practice', 'record', 'mistakes'];
type Mode = Exclude<QuizModeId, 'learn'>;
const ORDER: Mode[] = ['find-country', 'name-country', 'capitals', 'flags', 'silhouettes', 'neighbors', 'pinpoint', 'higher-lower', 'landscape', 'physical', 'border', 'mystery', 'ranking', 'master', 'all-countries'];

export function configFromParams(p: URLSearchParams): QuizConfig | null {
  const mode = p.get('mode') as Mode | null;
  if (!mode || !MODE_META[mode]) return null;
  return {
    mode, variant: p.get('variant') ?? MODE_META[mode].variants[0], region: (p.get('region') as RegionId) ?? 'world',
    customIds: p.get('ids')?.split(',').filter(Boolean), difficulty: (p.get('difficulty') as Difficulty) ?? 'medium',
    gameMode: (p.get('game') as GameMode) ?? 'normal', count: Number(p.get('count')) || MODE_META[mode].defaultCount || 10,
    timeLimit: Number(p.get('time')) || (mode === 'all-countries' ? 600 : 90), input: (p.get('input') as InputMode) ?? 'auto',
    focusIds: p.get('focus')?.split(',').filter(Boolean), journey: p.get('journey') ?? undefined,
  };
}
export function quizUrl(cfg: Partial<QuizConfig> & { mode: QuizModeId }, start = true): string {
  const p = new URLSearchParams();
  p.set('mode', cfg.mode);
  if (cfg.variant) p.set('variant', cfg.variant);
  if (cfg.region) p.set('region', cfg.region);
  if (cfg.difficulty) p.set('difficulty', cfg.difficulty);
  if (cfg.gameMode) p.set('game', cfg.gameMode);
  if (cfg.count) p.set('count', String(cfg.count));
  if (cfg.focusIds?.length) p.set('focus', cfg.focusIds.join(','));
  if (cfg.customIds?.length) p.set('ids', cfg.customIds.join(','));
  if (cfg.journey) p.set('journey', cfg.journey);
  if (cfg.timeLimit) p.set('time', String(cfg.timeLimit));
  if (start) p.set('start', '1');
  return `/quizzes?${p.toString()}`;
}

export default function Quizzes() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { t } = useT();
  const records = useProgress((s) => s.records);
  const counters = useProgress((s) => s.counters);
  const [setup, setSetup] = useState<Mode | null>(null);
  const [runKey, setRunKey] = useState(0);
  const running = params.get('start') === '1' ? configFromParams(params) : null;

  const start = (cfg: QuizConfig) => { setSetup(null); setRunKey((k) => k + 1); navigate(quizUrl(cfg), { replace: !!running }); };
  const exit = () => setParams({});

  if (running) {
    return running.mode === 'all-countries'
      ? <AllCountries key={runKey + params.toString()} cfg={running} onExit={exit} onRestart={start} />
      : <QuizRunner key={runKey + params.toString()} cfg={running} onExit={exit} onRestart={start} />;
  }

  return (
    <div>
      <PageHeader eyebrow={t('nav.quizzes')} title={t('quizzes.title')} subtitle={t('quizzes.subtitle')} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {ORDER.map((m, i) => {
          const best = Object.entries(records).filter(([k]) => k.startsWith(`quiz:${m}:`) || (m === 'all-countries' && k.startsWith('all:'))).reduce((a, [, v]) => Math.max(a, v.value), 0);
          const plays = counters[`mode:${m}`] || 0;
          return (
            <motion.button key={m} type="button" onClick={() => setSetup(m)} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.03, 0.3) }}
              className="card group flex flex-col gap-3 p-5 text-left transition hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-lift">
              <div className="flex items-start justify-between">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-navy text-sand transition group-hover:bg-accent group-hover:text-white"><Icon name={MODE_META[m].icon} size={22} /></span>
                <span className="font-mono text-[11px] font-semibold text-faint">{String(i + 1).padStart(2, '0')}</span>
              </div>
              <div>
                <div className="font-display text-lg font-semibold">{t(`mode.${m}.name` as never)}</div>
                <p className="mt-1 text-sm leading-relaxed text-muted">{t(`mode.${m}.desc` as never)}</p>
              </div>
              <div className="mt-auto flex items-center gap-3 pt-1 text-xs font-semibold text-faint">
                <span>{t('quizzes.played', { n: plays })}</span>
                {best > 0 && <span className="flex items-center gap-1 text-sand"><Trophy className="h-3.5 w-3.5" />{t('quizzes.best', { n: best })}</span>}
                <Play className="ml-auto h-4 w-4 text-accent opacity-0 transition group-hover:opacity-100" />
              </div>
            </motion.button>
          );
        })}
      </div>
      {setup && <QuizSetup mode={setup} onClose={() => setSetup(null)} onStart={start} />}
    </div>
  );
}

export function QuizSetup({ mode, onClose, onStart, initial }: { mode: Mode; onClose: () => void; onStart: (c: QuizConfig) => void; initial?: Partial<QuizConfig> }) {
  const atlas = useAtlas();
  const tx = useT();
  const { t } = tx;
  const meta = MODE_META[mode];
  const records = useProgress((s) => s.records);
  const mistakes = useProgress((s) => s.mistakes);
  const [cfg, setCfg] = useState<QuizConfig>({
    mode, variant: meta.variants[0], region: 'world', difficulty: 'medium', gameMode: 'normal', count: meta.defaultCount || 10,
    timeLimit: mode === 'all-countries' ? 600 : 90, input: 'auto', customIds: [], ...initial,
  });
  const [search, setSearch] = useState('');
  const set = (p: Partial<QuizConfig>) => setCfg((c) => ({ ...c, ...p }));
  const isAll = mode === 'all-countries';
  const recKey = `quiz:${mode}:${cfg.region}:${cfg.difficulty}:${cfg.gameMode === 'record' ? 'record' : cfg.gameMode}`;
  const record = isAll ? records[`all:${cfg.region}:${cfg.timeLimit}`]?.value : records[recKey]?.value;
  const customList = useMemo(() => atlas.playable.filter((c) => !search || tx.name(c).toLowerCase().includes(search.toLowerCase())).sort((a, b) => tx.name(a).localeCompare(tx.name(b))), [atlas, search, tx]);
  const canStart = cfg.region !== 'custom' || (cfg.customIds?.length ?? 0) >= 3;
  return (
    <Modal open onClose={onClose} title={t(`mode.${mode}.name` as never)} wide>
      <p className="-mt-2 mb-5 text-sm text-muted">{t(`mode.${mode}.desc` as never)}</p>
      <div className="space-y-5">
        {meta.variants.length > 1 && (
          <Field label={t('setup.variant')}>
            <Seg value={cfg.variant} onChange={(v) => set({ variant: v })} options={meta.variants.map((v) => ({ value: v, label: t(`variant.${v}` as never) }))} />
          </Field>
        )}
        <Field label={t('setup.region')}>
          <Seg value={cfg.region} onChange={(v) => set({ region: v })} options={REGIONS.filter((r) => !isAll || (r !== 'weak')).map((r) => ({ value: r, label: t(`region.${r}` as never) }))} />
          {cfg.region === 'custom' && (
            <div className="mt-3 rounded-xl border border-line p-3">
              <div className="mb-2 flex items-center gap-2">
                <Search className="h-4 w-4 text-faint" />
                <input className="input py-1.5" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('common.search')} aria-label={t('common.search')} />
                <span className="chip shrink-0">{cfg.customIds?.length ?? 0}</span>
              </div>
              <div className="thin-scroll grid max-h-48 grid-cols-2 gap-1 overflow-y-auto sm:grid-cols-3">
                {customList.map((c) => {
                  const on = cfg.customIds?.includes(c.id);
                  return (
                    <label key={c.id} className={`flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs ${on ? 'bg-accent/10 font-semibold' : 'hover:bg-raised'}`}>
                      <input type="checkbox" checked={!!on} onChange={() => set({ customIds: on ? cfg.customIds!.filter((x) => x !== c.id) : [...(cfg.customIds ?? []), c.id] })} className="accent-[rgb(var(--accent))]" />
                      <Flag code={c.cca2} className="h-3 w-4" />{tx.name(c)}
                    </label>
                  );
                })}
              </div>
              {!canStart && <p className="mt-2 text-xs text-warn">{t('setup.minCustom')}</p>}
            </div>
          )}
        </Field>
        {!isAll && (
          <Field label={t('setup.difficulty')} help={t(`diff.${cfg.difficulty}.help` as never)}>
            <Seg value={cfg.difficulty} onChange={(v) => set({ difficulty: v })} options={DIFFS.map((d) => ({ value: d, label: t(`diff.${d}` as never) }))} />
          </Field>
        )}
        {!isAll && (
          <Field label={t('setup.gameMode')} help={t(`game.${cfg.gameMode}.help` as never)}>
            <Seg value={cfg.gameMode} onChange={(v) => set({ gameMode: v })} options={GAMEMODES.map((g) => ({ value: g, label: t(`game.${g}` as never) }))} />
            {cfg.gameMode === 'mistakes' && mistakes.length === 0 && <p className="mt-2 text-xs text-warn">{t('setup.noMistakes')}</p>}
            {cfg.gameMode === 'record' && <p className="mt-2 text-xs text-muted">{record ? t('setup.recordToBeat', { n: record }) : t('setup.noRecord')}</p>}
          </Field>
        )}
        <div className="grid gap-5 sm:grid-cols-2">
          {!isAll && !['time-attack', 'survival', 'marathon'].includes(cfg.gameMode) && (
            <Field label={t('setup.count')}>
              <Seg value={String(cfg.count)} onChange={(v) => set({ count: Number(v) })} options={(mode === 'border' || mode === 'mystery' || mode === 'neighbors' ? [3, 5, 8] : [5, 10, 15, 20]).map((n) => ({ value: String(n), label: String(n) }))} />
            </Field>
          )}
          {(isAll || cfg.gameMode === 'time-attack') && (
            <Field label={t('setup.time')}>
              <Seg value={String(cfg.timeLimit)} onChange={(v) => set({ timeLimit: Number(v) })} options={(isAll ? [300, 600, 900, 1200] : [60, 90, 120, 180]).map((n) => ({ value: String(n), label: n >= 120 && n % 60 === 0 ? `${n / 60} min` : `${n} s` }))} />
            </Field>
          )}
          {meta.input && (
            <Field label={t('setup.input')}>
              <Seg<InputMode> value={cfg.input} onChange={(v) => set({ input: v })} options={(['auto', 'choice', 'type'] as InputMode[]).map((v) => ({ value: v, label: t(`input.${v}` as never) }))} />
            </Field>
          )}
        </div>
      </div>
      <div className="mt-7 flex items-center justify-between gap-3">
        {record ? <span className="flex items-center gap-1.5 text-sm font-semibold text-sand"><Trophy className="h-4 w-4" />{t('setup.yourRecord', { n: record })}</span> : <span />}
        <button className="btn-primary px-6" disabled={!canStart} onClick={() => onStart(cfg)}><Play className="h-4 w-4" />{t('setup.start')}</button>
      </div>
    </Modal>
  );
}

function Field({ label, help, children }: { label: string; help?: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="label mb-2">{label}</div>
      {children}
      {help && <p className="mt-1.5 text-xs text-muted">{help}</p>}
    </div>
  );
}
