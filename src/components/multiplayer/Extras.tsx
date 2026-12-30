import { useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  Anchor, AtSign, Brain, Building2, Coins, Crown, Flag as FlagIcon, Gamepad2, Globe2, Landmark, LayoutGrid, Lock, MapPin, Maximize2,
  Medal, Mountain, Network, Search, Shapes, Shuffle, Timer, Trophy, Users, Zap, type LucideIcon,
} from 'lucide-react';
import { useT, type TKey } from '@/i18n';
import { useAtlas } from '@/data/atlas';
import { useProgress, progressSnapshot } from '@/state/progress';
import { MATCH_MODES, type MatchMode, type MatchRound, type MatchScore } from '@/lib/multiplayer';
import { COSMETICS, lookCtx, reqProgress } from '@/lib/cosmetics';
import { Flag, Silhouette } from '@/components/map/Silhouette';
import { ProgressBar } from '@/components/ui';
import { Avatar, Banner } from '@/components/profile/Look';
import { useFriendResults } from '@/components/FriendsBoard';
import { Link } from 'react-router-dom';
import { useState } from 'react';
import { Check, Send, SlidersHorizontal, UserPlus, Thermometer } from 'lucide-react';
import { solvedAttempts } from '@/lib/multiplayer';

export const MODE_ICON: Record<MatchMode | 'estimate', LucideIcon> = {
  estimate: SlidersHorizontal,
  mixed: Shuffle, capitals: Landmark, flags: FlagIcon, shapes: Shapes, neighbors: Network, continents: Globe2,
  'flag-pick': LayoutGrid, population: Users, 'capital-country': Building2, 'odd-one-out': Search, area: Maximize2,
  currencies: Coins, landlocked: Anchor, domains: AtSign, highest: Mountain, map: MapPin, 'hot-cold': Thermometer,
};

/** Grid of game-mode cards to pick from when creating a match. */
/** `estimate` only exists in party mode (lib/party), not in live matches. */
export function ModePicker<M extends MatchMode | 'estimate' = MatchMode>({ value, onChange, modes = MATCH_MODES as M[] }: { value: M; onChange: (m: M) => void; modes?: M[] }) {
  const { t } = useT();
  return (
    <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('multi.game')}>
      {modes.map((m) => {
        const I: LucideIcon = MODE_ICON[m];
        const on = m === value;
        return (
          <button key={m} type="button" role="radio" aria-checked={on} onClick={() => onChange(m)}
            className={`flex items-start gap-2 rounded-xl border p-2.5 text-left transition ${on ? 'border-accent bg-accent/10 ring-1 ring-accent' : 'border-line hover:border-accent/50'} min-w-0 ${m === 'mixed' || m === 'estimate' ? 'col-span-2' : ''}`}>
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${on ? 'bg-accent text-white' : 'bg-raised text-muted'}`}><I className="h-4 w-4" /></span>
            <span className="min-w-0">
              <span className="block hyphens-auto break-words text-sm font-semibold leading-tight">{t(`${m === 'estimate' ? 'party' : 'multi'}.mode.${m}` as TKey)}</span>
              <span className="block text-[11px] leading-tight text-muted">{t(`${m === 'estimate' ? 'party' : 'multi'}.modeDesc.${m}` as TKey)}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Picture that goes with a question: the flag, or the country's outline. */
export function QuestionVisual({ round }: { round: MatchRound }) {
  const { t } = useT();
  const atlas = useAtlas();
  if (round.kind === 'flags') {
    const c = atlas.byId.get(round.country);
    return c?.cca2
      ? <div className="match-flag grid place-items-center py-2"><Flag code={c.cca2} alt={t('multi.flag')} className="h-28 w-auto max-w-full rounded-lg shadow-md sm:h-36" /></div>
      : <div role="img" aria-label={t('multi.flag')} className="match-flag py-4 text-center text-8xl">{round.flag}</div>;
  }
  if (round.kind === 'shapes')
    return <div className="match-flag grid place-items-center py-2 text-ocean"><Silhouette id={round.country} size={180} /></div>;
  return null;
}

/** Shares an invite link for a room (system share sheet, or copied to the clipboard). Returns 'shared' or 'copied'. */
export async function shareInvite(code: string, text: string): Promise<'shared' | 'copied'> {
  const url = `https://geoatlas-game.web.app/multiplayer?join=${code}`;
  if (navigator.share) {
    try { await navigator.share({ title: 'GeoAtlas', text, url }); return 'shared'; } catch (e) { if ((e as Error).name === 'AbortError') return 'shared'; }
  }
  await navigator.clipboard.writeText(`${text} ${url}`);
  return 'copied';
}

/** Top three on a podium, plus fun awards for the fastest and most accurate player. */
export function Podium({ scores, me }: { scores: MatchScore[]; me?: string }) {
  const { t, num } = useT();
  const myLook = useProgress((s) => s.look);
  const top = scores.slice(0, 3);
  const order = [top[1], top[0], top[2]];
  const heights = ['h-20', 'h-28', 'h-14'];
  const medal = ['#c7d1da', '#e9c46a', '#c98b5a'];
  const awards = useMemo(() => {
    const out: { icon: LucideIcon; title: string; text: string }[] = [];
    const timed = scores.filter((s) => s.correct > 0 && s.elapsed > 0);
    if (timed.length) {
      const f = timed.reduce((a, b) => (a.elapsed / a.answered <= b.elapsed / b.answered ? a : b));
      out.push({ icon: Zap, title: t('multi.award.fastest'), text: t('multi.award.fastestText', { name: f.name, s: (f.elapsed / f.answered / 1000).toFixed(1) }) });
    }
    if (scores.length) {
      const s = scores.reduce((a, b) => (b.correct > a.correct ? b : a));
      if (s.correct > 0) out.push({ icon: Brain, title: t('multi.award.sharpest'), text: t('multi.award.sharpestText', { name: s.name, n: s.correct }) });
    }
    if (scores.length >= 2 && scores[1].score > 0) out.push({ icon: Medal, title: t('multi.award.comeback'), text: t('multi.award.comebackText', { name: scores[1].name, pts: num(scores[0].score - scores[1].score) }) });
    return out;
  }, [scores, t, num]);
  return (
    <div className="space-y-5">
      <div className="flex items-end justify-center gap-2 sm:gap-4" aria-label={t('multi.podium')}>
        {order.map((s, i) => s ? (
          <motion.div key={s.uid} className="flex w-24 flex-col items-center sm:w-28" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: [0.3, 0.6, 0][i], type: 'spring' }}>
            {s.rank === 1 && <Crown className="mb-1 h-6 w-6 text-warn" />}
            {s.uid === me ? <Avatar look={myLook} size={44} /> : <span className="grid h-11 w-11 place-items-center rounded-full bg-raised font-display text-lg font-bold">{s.name.charAt(0).toUpperCase()}</span>}
            <span className="mt-1 max-w-full truncate text-xs font-semibold">{s.name}</span>
            <span className="text-[11px] font-bold tabular-nums text-accent">{num(s.score)}</span>
            <div className={`mt-1 grid w-full place-items-center rounded-t-xl ${heights[i]}`} style={{ background: `linear-gradient(180deg, ${medal[i]}, ${medal[i]}66)` }}>
              <span className="font-display text-2xl font-bold text-white drop-shadow">{s.rank}</span>
            </div>
          </motion.div>
        ) : <div key={i} className="w-24 sm:w-28" />)}
      </div>
      {awards.length > 0 && (
        <div className="grid gap-2 text-left sm:grid-cols-3">
          {awards.map((a) => (
            <div key={a.title} className="flex items-center gap-3 rounded-xl bg-raised p-3">
              <a.icon className="h-5 w-5 shrink-0 text-warn" />
              <div className="min-w-0"><div className="text-sm font-semibold">{a.title}</div><div className="truncate text-xs text-muted">{a.text}</div></div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Your multiplayer record, recent matches, items to unlock and a short how-to. */
export function MatchStats() {
  const { t, num, date } = useT();
  const atlas = useAtlas();
  const p = useProgress();
  const matches = p.matches ?? [];
  const played = p.counters['mp:played'] || 0, wins = p.counters['mp:wins'] || 0, podium = p.counters['mp:podium'] || 0;
  const best = matches.reduce((a, m) => Math.max(a, m.score), 0);
  const ctx = useMemo(() => lookCtx(progressSnapshot(), atlas), [p, atlas]); // eslint-disable-line react-hooks/exhaustive-deps
  const unlocks = COSMETICS.filter((c) => c.req.k === 'mpPlayed' || c.req.k === 'mpWins');
  const stats = [
    { icon: Gamepad2, label: t('multi.statsPlayed'), value: num(played) },
    { icon: Trophy, label: t('multi.statsWins'), value: num(wins) },
    { icon: Medal, label: t('multi.statsPodium'), value: num(podium) },
    { icon: Timer, label: t('multi.statsBest'), value: best ? num(best) : '—' },
  ];
  return (
    <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
      <section className="card overflow-hidden">
        <Banner banner="arena" className="text-white">
          <div className="flex items-center gap-2 p-5"><Trophy className="h-5 w-5 text-[#f4d06f]" /><h2 className="h-display text-xl">{t('multi.stats')}</h2></div>
          <div className="grid grid-cols-4 gap-2 px-5 pb-5">
            {stats.map((s) => (
              <div key={s.label} className="rounded-xl bg-white/10 p-2 text-center">
                <s.icon className="mx-auto h-4 w-4 text-white/70" />
                <div className="mt-1 font-display text-xl font-semibold tabular-nums">{s.value}</div>
                <div className="text-[10px] text-white/70">{s.label}</div>
              </div>
            ))}
          </div>
        </Banner>
        <div className="card-pad">
          <h3 className="label mb-2">{t('multi.recent')}</h3>
          {matches.length === 0 ? <p className="text-sm text-muted">{t('multi.statsEmpty')}</p> : (
            <ul className="space-y-1.5">
              {matches.slice(0, 5).map((m) => {
                const I = MODE_ICON[m.mode as MatchMode] ?? Gamepad2;
                return (
                  <li key={m.code} className="flex items-center gap-3 rounded-xl bg-raised px-3 py-2 text-sm">
                    <I className="h-4 w-4 shrink-0 text-muted" />
                    <span className="min-w-0 flex-1 truncate">{t(`multi.mode.${m.mode}` as TKey)} <span className="text-xs text-muted">· {date(m.ts, { day: 'numeric', month: 'short' })}</span></span>
                    <span className={`text-xs font-bold ${m.rank === 1 ? 'text-warn' : 'text-muted'}`}>{m.rank === 1 && <Crown className="mr-1 inline h-3.5 w-3.5" />}{t('multi.recentRank', { rank: m.rank, players: m.players })}</span>
                    <span className="text-right font-semibold tabular-nums text-accent">{m.mode === 'hot-cold' ? t('duel.summary', { n: m.correct, tries: solvedAttempts(m) }) : num(m.score)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
      <div className="space-y-6">
        <section className="card card-pad">
          <h2 className="h-display text-lg">{t('multi.unlocks')}</h2>
          <p className="mb-3 text-xs text-muted">{t('multi.unlocksHint')}</p>
          <ul className="space-y-2">
            {unlocks.map((c) => {
              const pr = reqProgress(c.req, ctx);
              const req = c.req as { k: 'mpPlayed' | 'mpWins'; n: number };
              return (
                <li key={c.kind + c.id} className="flex items-center gap-3">
                  <span className={pr >= 1 ? '' : 'opacity-60'}>{c.kind === 'avatar' ? <Avatar avatar={c.id} size={36} /> : c.kind === 'frame' ? <Avatar look={p.look} frame={c.id} size={36} /> : c.kind === 'banner' ? <Banner banner={c.id} className="h-9 w-9 rounded-lg" /> : <span className="grid h-9 w-9 place-items-center rounded-lg bg-raised text-sand"><Crown className="h-4 w-4" /></span>}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1 text-sm font-semibold">{pr < 1 && <Lock className="h-3 w-3 text-muted" />}{t(`look.${c.kind}.${c.id}` as TKey)}</div>
                    <div className="text-[11px] text-muted">{t(`look.req.${req.k}` as TKey, { n: req.n })}</div>
                    {pr < 1 && <div className="mt-1"><ProgressBar value={pr} /></div>}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
        <section className="card card-pad">
          <h2 className="h-display mb-3 text-lg">{t('multi.howTitle')}</h2>
          <ol className="space-y-2 text-sm">
            {(['multi.how1', 'multi.how2', 'multi.how3'] as const).map((k, i) => (
              <li key={k} className="flex gap-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent/15 text-xs font-bold text-accent">{i + 1}</span><span className="text-muted">{t(k)}</span></li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}

/** In the lobby: invite friends with one tap; they get a banner with a Join button. */
export function FriendInvites({ players, invite }: { players: string[]; invite: (uid: string) => Promise<void> }) {
  const { t } = useT();
  const { state, friends } = useFriendResults();
  const [sent, setSent] = useState<Record<string, 'busy' | 'sent' | 'error'>>({});
  if (state === 'loading') return null;
  return (
    <div className="rounded-2xl border border-line p-4">
      <h3 className="label mb-2 flex items-center gap-1.5"><UserPlus className="h-3.5 w-3.5" />{t('invite.friends')}</h3>
      {state !== 'ready' || friends.length === 0 ? (
        <p className="text-sm text-muted">{state === 'ready' ? t('invite.noFriends') : t('friendsBoard.share')}{' '}<Link className="font-semibold text-accent" to="/friends">{t('friendsBoard.toFriends')}</Link></p>
      ) : (
        <ul className="space-y-2">
          {friends.map((f) => {
            const st = players.includes(f.uid) ? 'joined' : sent[f.uid];
            return (
              <li key={f.uid} className="flex items-center gap-3">
                <Avatar look={f.look} size={32} />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{f.profile?.name}</span>
                {st === 'joined' ? <span className="flex items-center gap-1 text-xs font-bold text-accent"><Check className="h-3.5 w-3.5" />{t('invite.joined')}</span>
                  : st === 'sent' ? <span className="text-xs font-semibold text-muted">{t('invite.sent')}</span>
                  : (
                    <button className="btn-secondary px-3 py-1.5 text-xs" disabled={st === 'busy'}
                      onClick={() => {
                        setSent((s) => ({ ...s, [f.uid]: 'busy' }));
                        invite(f.uid).then(() => setSent((s) => ({ ...s, [f.uid]: 'sent' }))).catch(() => setSent((s) => ({ ...s, [f.uid]: 'error' })));
                      }}>
                      <Send className="h-3.5 w-3.5" />{st === 'error' ? t('invite.retry') : t('invite.send')}
                    </button>
                  )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
