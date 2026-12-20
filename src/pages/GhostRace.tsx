import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Ghost as GhostIcon, Users } from 'lucide-react';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { EmptyState, PageHeader } from '@/components/ui';
import { Avatar } from '@/components/profile/Look';
import { Icon } from '@/components/Icon';
import { useFriendResults } from '@/components/FriendsBoard';
import { saveGhost } from '@/components/quiz/Ghost';
import { fmtDuration } from '@/components/quiz/LevelOutcome';
import { decodeTrail, trailCorrect, trailTime } from '@/lib/ghost';
import { levelById, levelConfig, type LevelDef } from '@/lib/levels';
import { MODE_META, type QuizConfig } from '@/lib/quiz/types';
import { quizUrl } from '@/lib/quiz/url';
import type { Look } from '@/lib/cosmetics';

export interface GhostOffer { uid: string; name: string; look?: Look; def: LevelDef; trail: string; correct: number; ms: number }

/** Ghosts your friends shared: one per friend and level. */
export function useGhostOffers(level?: string): { state: ReturnType<typeof useFriendResults>['state']; offers: GhostOffer[] } {
  const { state, friends } = useFriendResults();
  const offers = useMemo(() => {
    const out: GhostOffer[] = [];
    for (const f of friends) {
      for (const [k, v] of Object.entries(f.levels ?? {})) {
        if (!k.startsWith('ghost:') || typeof v !== 'string') continue;
        const id = k.slice(6);
        if (level && id !== level) continue;
        const def = levelById(id);
        const trail = decodeTrail(v);
        if (!def || !trail.length) continue;
        out.push({ uid: f.uid, name: f.profile?.name ?? '', look: f.look, def, trail: v, correct: trailCorrect(trail), ms: trailTime(trail) });
      }
    }
    return out.sort((a, b) => a.name.localeCompare(b.name) || a.def.mode.localeCompare(b.def.mode) || a.def.n - b.def.n);
  }, [friends, level]);
  return { state, offers };
}

/** The quiz settings for racing a ghost; the ghost itself is kept on the device until the race starts. */
export function raceConfig(o: GhostOffer): QuizConfig {
  saveGhost(o.def.id, { uid: o.uid, name: o.name, trail: o.trail });
  return { ...levelConfig(o.def), ghost: o.uid };
}

function OfferRow({ o, onRace }: { o: GhostOffer; onRace: (o: GhostOffer) => void }) {
  const { t } = useT();
  const mine = useProgress((s) => s.levels?.[o.def.id]);
  return (
    <li>
      <button type="button" onClick={() => onRace(o)} className="flex w-full items-center gap-3 rounded-xl bg-raised px-3 py-2.5 text-left text-sm transition hover:bg-accent/10" data-testid={`ghost-${o.uid}-${o.def.id}`}>
        <Avatar look={o.look} size={28} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{o.name}</span>
          <span className="flex items-center gap-1 text-xs text-muted"><Icon name={MODE_META[o.def.mode].icon} size={12} />{t(`mode.${o.def.mode}.name` as never)} · {t('levels.level', { n: o.def.n })}</span>
        </span>
        <span className="text-right text-xs">
          <span className="block font-bold tabular-nums">{o.correct}/{o.def.count} · {fmtDuration(o.ms)}</span>
          {mine && <span className="text-muted">{t('ghost.yourBest', { pct: Math.round(mine.best * 100) })}</span>}
        </span>
        <GhostIcon className="h-4 w-4 shrink-0 text-ocean" />
      </button>
    </li>
  );
}

/** In the level intro: race a friend's best attempt at this level. */
export function GhostPicker({ def, onStart }: { def: LevelDef; onStart: (c: QuizConfig) => void }) {
  const { t } = useT();
  const { offers } = useGhostOffers(def.id);
  if (!offers.length) return null;
  return (
    <section className="mt-5" aria-label={t('ghost.title')}>
      <h3 className="label mb-2 flex items-center gap-1.5"><GhostIcon className="h-3.5 w-3.5" />{t('ghost.title')}</h3>
      <ul className="space-y-1.5">{offers.map((o) => <OfferRow key={o.uid} o={o} onRace={(x) => onStart(raceConfig(x))} />)}</ul>
    </section>
  );
}

export default function GhostRacePage() {
  const { t } = useT();
  const navigate = useNavigate();
  const { state, offers } = useGhostOffers();
  const race = (o: GhostOffer) => navigate(quizUrl(raceConfig(o)));
  const byFriend = useMemo(() => {
    const m = new Map<string, GhostOffer[]>();
    for (const o of offers) m.set(o.uid, [...(m.get(o.uid) ?? []), o]);
    return [...m.values()];
  }, [offers]);
  return (
    <div>
      <PageHeader eyebrow={t('nav.quizzes')} title={t('ghost.title')} subtitle={t('ghost.subtitle')} icon={<GhostIcon className="h-6 w-6" />} />
      {state !== 'ready' ? (
        <EmptyState icon={<Users className="h-8 w-8" />} title={t('ghost.noFriendsTitle')} text={state === 'signed-out' ? t('friendsBoard.signIn') : state === 'loading' ? t('app.loading') : t('friendsBoard.share')}
          action={state === 'loading' ? undefined : <Link to="/friends" className="btn-primary">{t('friendsBoard.toFriends')}<ArrowRight className="h-4 w-4" /></Link>} />
      ) : !offers.length ? (
        <EmptyState icon={<GhostIcon className="h-8 w-8" />} title={t('ghost.noneTitle')} text={t('ghost.noneText')} action={<Link to="/quizzes" className="btn-primary">{t('nav.quizzes')}</Link>} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {byFriend.map((list) => (
            <section key={list[0].uid} className="card p-4" aria-label={list[0].name}>
              <ul className="space-y-1.5">{list.map((o) => <OfferRow key={o.def.id} o={o} onRace={race} />)}</ul>
            </section>
          ))}
        </div>
      )}
      <p className="mt-5 text-sm text-muted">{t('ghost.how')}</p>
    </div>
  );
}

