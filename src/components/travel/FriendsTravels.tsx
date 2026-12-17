/**
 * "Mijn reizen": your friends' travel maps (countries only; towns, days and years are never shared), and the choice
 * whether your own map is shared with them.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Eye, EyeOff, Users } from 'lucide-react';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { useAuth } from '@/state/auth';
import { publishTravel } from '@/state/social';
import { useFriendResults } from '@/components/FriendsBoard';
import { FriendTravelCompare } from './FriendTravelCompare';
import { Avatar } from '@/components/profile/Look';

export function FriendsTravels() {
  const { t, num } = useT();
  const user = useAuth((s) => s.user);
  const share = useProgress((s) => s.travelShare?.on !== false);
  const setTravelShare = useProgress((s) => s.setTravelShare);
  const shareTowns = useProgress((s) => !!s.cityShare?.on);
  const setCityShare = useProgress((s) => s.setCityShare);
  const { state, friends } = useFriendResults();
  const [open, setOpen] = useState<string | null>(null);
  const withTravel = friends.filter((f) => f.travel && (f.travel.been.length || f.travel.wish.length))
    .sort((a, b) => (b.travel?.been.length ?? 0) - (a.travel?.been.length ?? 0));

  const toggleShare = (on: boolean) => {
    setTravelShare(on);
    if (user) void publishTravel();
  };
  const toggleTowns = (on: boolean) => {
    setCityShare(on);
    if (user) void publishTravel();
  };

  return (
    <section className="card card-pad space-y-4" data-testid="friends-travels">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="h-display flex items-center gap-2 text-xl"><Users className="h-5 w-5 text-accent" />{t('travel.friendsTitle')}</h2>
        <label className="flex cursor-pointer items-center gap-2 text-sm" data-testid="travel-share-toggle">
          <input type="checkbox" checked={share} onChange={(e) => toggleShare(e.target.checked)} />
          {share ? <Eye className="h-4 w-4 text-good" /> : <EyeOff className="h-4 w-4 text-muted" />}
          <span>{t('travel.shareToggle')}</span>
        </label>
      </div>
      <label className={`flex cursor-pointer items-center gap-2 text-sm ${share ? '' : 'pointer-events-none opacity-50'}`} data-testid="city-share-toggle">
        <input type="checkbox" checked={share && shareTowns} disabled={!share} onChange={(e) => toggleTowns(e.target.checked)} />
        <span>{t('travel.shareTowns')}</span>
      </label>
      <p className="text-xs text-muted">{!share ? t('travel.shareOff') : shareTowns ? t('travel.shareOnTowns') : t('travel.shareOn')}</p>

      {state === 'loading' && <p className="text-sm text-muted">{t('app.loading')}</p>}
      {(state === 'signed-out' || state === 'not-sharing') && (
        <p className="text-sm text-muted">{t(state === 'signed-out' ? 'travel.friendsSignedOut' : 'travel.friendsNotSharing')}{' '}
          <Link className="font-semibold text-accent underline-offset-2 hover:underline" to="/friends">{t('friends.title')}</Link></p>
      )}
      {state === 'ready' && !withTravel.length && <p className="text-sm text-muted">{t('travel.friendsEmpty')}</p>}
      {state === 'ready' && withTravel.length > 0 && (
        <ul className="space-y-2">
          {withTravel.map((f) => (
            <li key={f.uid} className="rounded-2xl border border-line">
              <button type="button" className="flex w-full items-center gap-3 px-3 py-2.5 text-left" onClick={() => setOpen(open === f.uid ? null : f.uid)} aria-expanded={open === f.uid}>
                <Avatar look={f.look} size={30} />
                <span className="min-w-0 flex-1 truncate font-semibold">{f.profile?.name}</span>
                <span className="text-sm tabular-nums text-muted">{f.cities?.length ? t('travel.friendCountTowns', { n: num(f.travel!.been.length), s: num(f.cities.length) }) : t('travel.friendCount', { n: num(f.travel!.been.length) })}</span>
                <span className="hidden text-xs font-semibold text-accent sm:inline">{t('cmp.open')}</span>
                <ChevronDown className={`h-4 w-4 text-muted transition ${open === f.uid ? 'rotate-180' : ''}`} />
              </button>
              {open === f.uid && <div className="border-t border-line px-3 pb-3 pt-3"><FriendTravelCompare name={f.profile?.name ?? ''} travel={f.travel!} towns={f.cities} /></div>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
