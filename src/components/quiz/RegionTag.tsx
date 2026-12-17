import { Globe2 } from 'lucide-react';
import { useT } from '@/i18n';
import type { QuizConfig } from '@/lib/quiz/types';

/** Shows which part of the world a running quiz is about (e.g. "Afrika"), so it stays visible during the quiz. */
export function RegionTag({ cfg, className = '' }: { cfg: Pick<QuizConfig, 'region' | 'poolSize' | 'focusIds'>; className?: string }) {
  const { t } = useT();
  if (cfg.focusIds?.length || (cfg.region === 'world' && !cfg.poolSize)) return null;
  const label = `${t(`region.${cfg.region}` as never)}${cfg.poolSize ? ` · ${t('levels.top', { n: cfg.poolSize })}` : ''}`;
  return (
    <div className={`quiz-region flex justify-center ${className}`}>
      <span className="chip" data-testid="quiz-region"><Globe2 className="h-3.5 w-3.5" />{label}</span>
    </div>
  );
}
