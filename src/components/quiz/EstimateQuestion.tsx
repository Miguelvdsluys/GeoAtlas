import { useState } from 'react';
import { Check } from 'lucide-react';
import { useT } from '@/i18n';
import { estimateOff, estimateScore, fmtEstimate } from '@/lib/estimate';
import type { EstimateQ } from '@/lib/quiz/types';
import { EstimateResult, EstimateSlider } from './EstimateSlider';
import { PromptView, type QProps } from './Questions';

/** "Schat het maar": slide to a number or type it; the closer, the more points (lib/estimate). */
export function EstimateQuestion({ q, onAnswer, answered, onSkip, given }: QProps<EstimateQ>) {
  const tx = useT();
  // a quiz left on the feedback of its last answer opens there again: that guess comes from the saved answer
  const [value, setValue] = useState<number | null>(given?.points ?? null);
  const submit = () => {
    if (answered || value === null) return;
    onAnswer({ ...estimateScore(q, value), given: fmtEstimate(tx, q, value, true), expected: fmtEstimate(tx, q, q.answer, true), hints: 0, points: value, detail: estimateOff(tx, q, value) });
  };
  return (
    <div className="question-body mx-auto max-w-2xl space-y-5">
      {q.prompt && q.prompt.type !== 'text' && <PromptView prompt={q.prompt} onSkip={onSkip} />}
      <div className="card p-4 sm:p-6">
        {answered ? <EstimateResult q={q} value={value} /> : (
          <>
            <EstimateSlider q={q} value={value} onChange={setValue} onSubmit={submit} label={q.title} />
            <button type="button" className="btn-primary mt-5 min-h-[48px] w-full text-base" disabled={value === null} onClick={submit} data-testid="estimate-submit">
              <Check className="h-5 w-5" />{value === null ? tx.t('est.start') : tx.t('est.submit')}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
