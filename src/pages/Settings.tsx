import { useRef, useState } from 'react';
import { Download, Upload, Trash2, Languages, Palette, Accessibility, Volume2, Database, Info } from 'lucide-react';
import { useAtlas } from '@/data/atlas';
import { useT } from '@/i18n';
import { useSettings, type ThemePref, type MotionPref } from '@/state/settings';
import { useProgress, progressSnapshot, mergeProgress, emptyProgress, type ProgressData } from '@/state/progress';
import Account from '@/components/Account';
import { Modal, PageHeader, Seg, toast } from '@/components/ui';

export default function Settings() {
  const atlas = useAtlas();
  const tx = useT();
  const { t } = tx;
  const s = useSettings();
  const reset = useProgress((x) => x.reset);
  const replace = useProgress((x) => x.replace);
  const [confirm, setConfirm] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const exportData = () => {
    const blob = new Blob([JSON.stringify({ app: 'GeoAtlas', exported: new Date().toISOString(), progress: progressSnapshot(), settings: { lang: s.lang, theme: s.theme } }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `geoatlas-voortgang-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const importData = async (f: File) => {
    try {
      const j = JSON.parse(await f.text());
      const data = (j.progress ?? j) as ProgressData;
      if (typeof data !== 'object' || !data.items || typeof data.xp !== 'number') throw new Error('format');
      replace(mergeProgress(progressSnapshot(), { ...emptyProgress(), ...data }));
      toast({ tone: 'success', title: t('settings.imported') });
    } catch {
      toast({ tone: 'error', title: t('settings.importError') });
    }
  };
  const counts = { un: atlas.countries.filter((c) => c.status === 'un').length, obs: atlas.countries.filter((c) => c.status === 'observer').length, part: atlas.countries.filter((c) => c.status === 'partial').length, terr: atlas.countries.filter((c) => c.status === 'territory').length };

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={t('nav.settings')} title={t('settings.title')} subtitle={t('settings.subtitle')} />
      <Account />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card icon={<Languages className="h-5 w-5" />} title={t('settings.language')}>
          <Seg value={s.lang} onChange={(v) => s.set({ lang: v })} options={[{ value: 'nl', label: 'Nederlands' }, { value: 'en', label: 'English' }]} />
        </Card>
        <Card icon={<Palette className="h-5 w-5" />} title={t('settings.theme')}>
          <Seg<ThemePref> value={s.theme} onChange={(v) => s.set({ theme: v })} options={[{ value: 'system', label: t('settings.system') }, { value: 'light', label: t('settings.light') }, { value: 'dark', label: t('settings.dark') }]} />
        </Card>
        <Card icon={<Accessibility className="h-5 w-5" />} title={t('settings.motion')} text={t('settings.motionText')}>
          <Seg<MotionPref> value={s.motion} onChange={(v) => s.set({ motion: v })} options={[{ value: 'system', label: t('settings.system') }, { value: 'reduce', label: t('settings.reduce') }, { value: 'full', label: t('settings.full') }]} />
        </Card>
        <Card icon={<Volume2 className="h-5 w-5" />} title={t('settings.sound')}>
          <Seg value={s.sound ? 'on' : 'off'} onChange={(v) => s.set({ sound: v === 'on' })} options={[{ value: 'on', label: t('common.on') }, { value: 'off', label: t('common.off') }]} />
          <div className="label mb-2 mt-5">{t('settings.weeklyGoal')}</div>
          <Seg value={String(s.weeklyGoalXp)} onChange={(v) => s.set({ weeklyGoalXp: Number(v) })} options={[300, 750, 1500, 3000].map((n) => ({ value: String(n), label: `${tx.num(n)} XP` }))} />
        </Card>
      </div>

      <Card icon={<Database className="h-5 w-5" />} title={t('settings.data')} text={t('settings.dataText')}>
        <div className="flex flex-wrap gap-2">
          <button className="btn-secondary" onClick={exportData}><Download className="h-4 w-4" />{t('settings.export')}</button>
          <button className="btn-secondary" onClick={() => fileRef.current?.click()}><Upload className="h-4 w-4" />{t('settings.import')}</button>
          <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importData(f); e.target.value = ''; }} />
          <button className="btn-ghost text-bad" onClick={() => setConfirm(true)}><Trash2 className="h-4 w-4" />{t('settings.reset')}</button>
        </div>
      </Card>

      <Card icon={<Info className="h-5 w-5" />} title={t('settings.about')}>
        <div className="space-y-3 text-sm text-muted">
          <p>{t('about.scope', { un: counts.un, obs: counts.obs, part: counts.part, terr: counts.terr })}</p>
          <p>{t('about.disputed')}</p>
          <p>{t('about.capitals')}</p>
          <p>{t('about.borders')}</p>
          <p>{t('about.answers')}</p>
          <div className="rounded-xl bg-raised p-4">
            <div className="label mb-2">{t('about.sources')}</div>
            <ul className="space-y-1 text-xs">{Object.entries(atlas.meta.sources).map(([k, v]) => <li key={k}><b className="text-ink">{t(`source.${k}` as never)}:</b> {v}</li>)}</ul>
            <p className="mt-2 text-xs">{t('about.generated', { date: tx.date(atlas.meta.generated) })}</p>
            <p className="mt-1 text-xs">{t('about.images')}</p>
          </div>
          <p className="text-xs">{t('about.version')}</p>
        </div>
      </Card>

      <Modal open={confirm} onClose={() => setConfirm(false)} title={t('settings.resetTitle')}>
        <p className="text-sm text-muted">{t('settings.resetText')}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn-secondary" onClick={() => setConfirm(false)}>{t('common.cancel')}</button>
          <button className="btn bg-bad text-white hover:brightness-110" onClick={() => { reset(); setConfirm(false); toast({ title: t('settings.resetDone') }); }}><Trash2 className="h-4 w-4" />{t('settings.resetConfirm')}</button>
        </div>
      </Modal>
    </div>
  );
}

function Card({ icon, title, text, children }: { icon: React.ReactNode; title: string; text?: string; children: React.ReactNode }) {
  return (
    <section className="card card-pad">
      <h2 className="mb-1 flex items-center gap-2 font-display text-xl font-semibold"><span className="text-accent">{icon}</span>{title}</h2>
      {text && <p className="mb-4 text-sm text-muted">{text}</p>}
      {!text && <div className="mb-3" />}
      {children}
    </section>
  );
}
