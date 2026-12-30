import { useEffect, useState } from 'react';
import { Flag } from '@/components/map/Silhouette';
import { useT } from '@/i18n';
import { withoutFills } from '@/lib/flagGames';

/** A flag with one colour left out (a checkerboard shows where); `painted` shows the real flag again. */
export function FlagGap({ code, fills, painted, onError }: { code: string; fills: string[]; painted: boolean; onError?: () => void }) {
  const { t } = useT();
  const [src, setSrc] = useState<string | null>(null);
  const key = fills.join();
  useEffect(() => {
    let live = true;
    setSrc(null);
    fetch(`/flags/${code.toLowerCase()}.svg`)
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.text(); })
      .then((svg) => { if (live) setSrc(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(withoutFills(svg, fills))}`); })
      // without the picture there is no question
      .catch(() => { if (live) onError?.(); });
    return () => { live = false; };
  }, [code, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const size = 'h-36 w-48 shadow-lift sm:h-44 sm:w-60';
  return (
    <div className="quiz-prompt-flag flex justify-center" data-testid="flag-gap">
      {painted ? <Flag code={code} className={size} alt={t('quiz.flagAlt')} />
        : src ? <img src={src} alt={t('quiz.flagGapAlt')} className={`flag-img ${size}`} /> : <span className={`flag-img block bg-raised ${size}`} />}
    </div>
  );
}
