import { ArrowUp, Check } from 'lucide-react';
import { CountryInput } from '@/components/ui';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { countryId, countryKey, type MatchAnswer, type MatchPlayer, type MatchRound } from '@/lib/multiplayer';
import { MAX_GUESSES } from '@/lib/hotcold';

export function duelDone(answer?: MatchAnswer) {
  return answer?.guesses?.length === MAX_GUESSES || !!answer?.clues?.some(c => c.hit);
}

export function DuelRound({ round, own, players, answers, enabled, submit }: {
  round: MatchRound; own: MatchAnswer | null; players: MatchPlayer[]; answers: MatchAnswer[];
  enabled: boolean; submit: (id: string) => void;
}) {
  const atlas = useAtlas();
  const { t, name, km } = useT();
  const guesses = own?.guesses ?? [];
  const clues = own?.clues ?? [];
  const label = (key: number) => name(atlas.byId.get(countryId(key)));
  if (round.correct !== null) {
    const results = players.map(p => {
      const tries = answers.find(a => a.uid === p.uid)?.guesses ?? [];
      return { ...p, n: tries[tries.length - 1] === round.correct ? tries.length : Infinity };
    }).sort((a, b) => a.n - b.n);
    return <div className="space-y-2">
      <p className="font-display text-xl font-bold">{t('hotcold.answer', { name: label(round.correct) })}</p>
      {results.map(p => <div key={p.uid} className={`flex justify-between gap-3 rounded-xl p-3 ${p.n === results[0].n && isFinite(p.n) ? 'bg-accent/15 text-accent' : 'bg-raised'}`}>
        <strong className="truncate">{p.name}</strong><span>{isFinite(p.n) ? t('duel.tries', { n: p.n }) : t('duel.missed')}</span>
      </div>)}
    </div>;
  }
  const finished = duelDone(own ?? undefined);
  return <div className="space-y-3">
    <div className="flex items-center justify-between gap-2 text-sm text-muted">
      <span>{t('duel.hint')}</span><span className="chip">{guesses.length}/{MAX_GUESSES}</span>
    </div>
    {!finished && <CountryInput disabled={!enabled || clues.length < guesses.length} exclude={new Set(guesses.map(countryId))}
      placeholder={t('hotcold.placeholder')} onPick={c => { if (!guesses.includes(countryKey(c.id))) submit(c.id); }} />}
    <div role="status" className="space-y-2">
      {finished && <p className="font-semibold">{clues.some(c => c.hit) ? t('duel.found') : clues.length < guesses.length ? t('multi.sending') : t('duel.missed')}</p>}
      {guesses.map((key, i) => {
        const c = clues[i];
        const previous = clues[i - 1];
        return <div key={key} className="flex flex-wrap items-center gap-2 rounded-xl bg-raised p-3 text-sm">
          <strong className="mr-auto">{i + 1}. {label(key)}</strong>
          {!c ? t('multi.sending') : c.hit ? <Check className="text-good" /> : <>
            {previous && <span className={c.km < previous.km ? 'text-orange-500' : 'text-sky-500'}>{t(c.km < previous.km ? 'hc.warmer' : c.km > previous.km ? 'hc.colder' : 'hc.same')}</span>}
            {c.neighbour && <span className="text-warn">{t('hotcold.neighbour')}</span>}
            <span>{km(c.km)}</span><ArrowUp size={18} style={{ transform: `rotate(${c.deg}deg)` }} aria-label={t(`dir.${c.dir}` as never)} />
          </>}
        </div>;
      }).reverse()}
    </div>
  </div>;
}
