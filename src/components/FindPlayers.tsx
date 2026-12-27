import { useEffect, useState } from 'react';
import { Search, UserPlus } from 'lucide-react';
import { useT } from '@/i18n';
import { NAME_SEARCH_LIMIT, NAME_SEARCH_MIN, codeTail, nameKey, type Friendship } from '@/lib/social';
import { isFindable, searchPlayers, setFindable, type FoundPlayer } from '@/state/social';

/** Search players by name and send them a friend request, without needing their friend code. */
export function FindPlayers({ busy, statusOf, onAdd }: {
  busy: boolean;
  statusOf: (uid: string) => Friendship['status'] | undefined;
  onAdd: (uid: string) => void;
}) {
  const { t } = useT();
  const [text, setText] = useState('');
  const [result, setResult] = useState<{ key: string; players: FoundPlayer[]; failed?: boolean } | null>(null);
  const key = nameKey(text);
  const searching = key.length >= NAME_SEARCH_MIN;
  useEffect(() => {
    if (!searching) return;
    let alive = true;
    const timer = setTimeout(() => {
      searchPlayers(key).then(
        (players) => { if (alive) setResult({ key, players }); },
        () => { if (alive) setResult({ key, players: [], failed: true }); },
      );
    }, 350);
    return () => { alive = false; clearTimeout(timer); };
  }, [key, searching]);
  const shown = searching && result?.key === key ? result : null;
  return (
    <div className="space-y-3">
      <label className="block">
        <span className="label">{t('friends.find')}</span>
        <div className="relative mt-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            className="input pl-9"
            type="search"
            value={text}
            maxLength={40}
            onChange={(e) => setText(e.target.value)}
            placeholder={t('friends.findPlaceholder')}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
          />
        </div>
      </label>
      <div role="status" className="text-sm text-muted">
        {searching && !shown && t('friends.finding')}
        {shown?.failed && t('friends.findFailed')}
        {shown && !shown.failed && !shown.players.length && t('friends.findNone')}
        {shown && shown.players.length >= NAME_SEARCH_LIMIT - 1 && t('friends.findMore')}
      </div>
      {!!shown?.players.length && (
        <ul className="space-y-2" aria-label={t('friends.find')}>
          {shown.players.map((p) => {
            const status = statusOf(p.uid);
            return (
              <li key={p.uid} className="flex items-center justify-between gap-3 rounded-xl bg-raised p-3">
                <div className="min-w-0">
                  <div className="truncate font-bold">{p.name}</div>
                  <div className="text-xs text-muted">{t('friends.codeEnds')} <span className="font-mono">{codeTail(p.uid)}</span></div>
                </div>
                {status ? (
                  <span className="shrink-0 text-xs text-muted">{t(status === 'accepted' ? 'friends.already' : 'friends.pending')}</span>
                ) : (
                  <button className="btn-primary shrink-0" disabled={busy} onClick={() => onAdd(p.uid)} aria-label={`${t('friends.add')}: ${p.name}`}>
                    <UserPlus className="h-4 w-4" />
                    {t('friends.add')}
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

/** Lets you choose whether others can find you by name. Not shown while the current choice is unknown. */
export function FindableSwitch() {
  const { t } = useT();
  const [on, setOn] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    void isFindable().then((v) => { if (alive) setOn(v); });
    return () => { alive = false; };
  }, []);
  if (on === null) return null;
  const change = async (next: boolean) => {
    setSaving(true);
    setFailed(false);
    try {
      await setFindable(next);
      setOn(next);
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  };
  return (
    <div>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-emerald-500" checked={on} disabled={saving} onChange={(e) => void change(e.target.checked)} />
        <span>
          <span className="block font-semibold">{t('friends.findable')}</span>
          <span className="text-xs text-muted">{t('friends.findableHint')}</span>
        </span>
      </label>
      {failed && <p role="alert" className="mt-1 text-xs text-bad">{t('friends.errorOther')}</p>}
    </div>
  );
}
