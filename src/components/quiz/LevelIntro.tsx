import { ArrowLeft, Globe2, Keyboard, ListChecks, Play, Star, Timer, Shuffle } from 'lucide-react';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { Icon } from '@/components/Icon';
import { FriendsLevel } from '@/components/FriendsBoard';
import { GhostPicker } from '@/pages/GhostRace';
import { fmtDuration } from './LevelOutcome';
import { levelConfig, levelNeeds, levelTheme, type LevelDef } from '@/lib/levels';
import { MODE_META, type QuizConfig } from '@/lib/quiz/types';

/** Shown when you pick a level: what kind of quiz it is, what you need to pass, and how your friends did on it. */
export function LevelIntro({ def, onStart, onBack }: { def: LevelDef; onStart: (c: QuizConfig) => void; onBack: () => void }) {
  const { t } = useT();
  const res = useProgress((s) => s.levels?.[def.id]);
  const meta = MODE_META[def.mode];
  const [need, two, three] = levelNeeds(def);
  const typing = def.master && meta.input;
  const place = `${t(`region.${def.region}` as never)}${def.pool ? ` · ${t('levels.top', { n: def.pool })}` : ''}`;
  return (
    <div className="grid gap-5 sm:grid-cols-2" aria-label={t('levels.introTitle')}>
      <div>
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-navy text-sand"><Icon name={meta.icon} size={22} /></span>
          <div>
            <div className="label">{t('levels.introTitle')}</div>
            <h3 className="font-display text-xl font-semibold">{t(`mode.${def.mode}.name` as never)} · {t('levels.level', { n: def.n })}</h3>
          </div>
        </div>
        <ul className="mt-4 space-y-2 text-sm">
          <li className="flex items-center gap-2"><Globe2 className="h-4 w-4 text-accent" />{place}</li>
          {levelTheme(def) && <li className="flex items-center gap-2"><Shuffle className="h-4 w-4 text-accent" />{t(`variant.${levelTheme(def)}` as never)}</li>}
          <li className="flex items-center gap-2"><ListChecks className="h-4 w-4 text-accent" />{t('levels.questions', { n: def.count })} · {t(`diff.${def.tier}` as never)}{def.master ? ` · ${t('levels.master')}` : ''}</li>
          {typing && <li className="flex items-center gap-2"><Keyboard className="h-4 w-4 text-accent" />{t('levels.typeAnswer')}</li>}
          <li className="flex items-center gap-2"><Timer className="h-4 w-4 text-accent" />{t('levels.noLimit')}</li>
          <li className="flex items-start gap-2"><Star className="mt-0.5 h-4 w-4 shrink-0 text-warn" /><span>{t('levels.need', { n: need, total: def.count })}. {t('levels.starHint', { two, three, total: def.count })}</span></li>
        </ul>
        <p className="mt-3 text-sm font-semibold">
          {res ? <>{t('levels.yourBest', { n: Math.round(res.best * def.count), total: def.count })}{res.ms ? ` · ${fmtDuration(res.ms)}` : ''}</> : <span className="text-muted">{t('levels.notPlayed')}</span>}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="btn-secondary" onClick={onBack}><ArrowLeft className="h-4 w-4" />{t('levels.back')}</button>
          <button type="button" className="btn-primary" onClick={() => onStart(levelConfig(def))}><Play className="h-4 w-4" />{t('levels.start')}</button>
        </div>
      </div>
      <div>
        <FriendsLevel id={def.id} />
        <GhostPicker def={def} onStart={onStart} />
      </div>
    </div>
  );
}
