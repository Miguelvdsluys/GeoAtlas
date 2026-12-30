import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Play, Share2 } from 'lucide-react';
import { useT } from '@/i18n';
import { useProgress } from '@/state/progress';
import { usePreviousPage } from '@/hooks/useGoBack';
import { useToday } from '@/hooks/useToday';
import { PageHeader } from '@/components/ui';
import { QuizRunner } from '@/components/quiz/QuizRunner';
import { DagprikScore } from '@/components/quiz/DagprikScore';
import { FriendsDagprik } from '@/components/FriendsBoard';
import { dagprikConfig, dagprikRuns, dagprikShare } from '@/lib/dagprik';
import { resumeInfo } from '@/lib/quiz/resume';
import { shareText } from '@/lib/share';

/** The Dagprik as a page: straight into today's five pins, or your result when you already played. */
export default function DagprikPage() {
  const { t } = useT();
  const today = useToday();
  const back = usePreviousPage();
  // a run that goes on past midnight stays the Dagprik it started as
  const [playing] = useState(() => (dagprikRuns(useProgress.getState())[today] ? null : today));
  const cfg = useMemo(() => (playing ? dagprikConfig(playing) : null), [playing]);
  if (cfg) return <QuizRunner cfg={cfg} onExit={back} embedded />;
  return (
    <div>
      <PageHeader eyebrow={t('nav.daily')} title={t('dagprik.title')} subtitle={t('dagprik.tomorrow')} icon={<MapPin className="h-6 w-6" />} />
      <DagprikCard day={today} />
    </div>
  );
}

/** Today's Dagprik on the daily page: start it, or see your points and those of your friends. */
export function DagprikCard({ day }: { day: string }) {
  const { t } = useT();
  const pins = useProgress((s) => dagprikRuns(s)[day]);
  const [shared, setShared] = useState<string | null>(null);
  const resume = pins ? null : resumeInfo(dagprikConfig(day));
  return (
    <section className="card p-5 sm:p-6" data-testid="dagprik-card">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent"><MapPin className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="h-display text-xl">{t('dagprik.title')}</h2>
          <p className="text-sm text-muted">{pins ? t('dagprik.tomorrow') : t('dagprik.intro')}</p>
        </div>
      </div>
      {pins ? (
        <>
          <DagprikScore points={pins} label={t('quiz.accuracy')} className="mt-4" />
          <button className="btn-secondary mt-4" onClick={async () => setShared(await shareText(dagprikShare(pins, t('dagprik.title'), day)))}><Share2 className="h-4 w-4" />{shared === 'copied' ? t('share.copied') : t('share.button')}</button>
          <div className="mt-5 border-t border-line pt-5"><FriendsDagprik day={day} /></div>
        </>
      ) : (
        <Link to="/dagprik" className="btn-primary mt-4" data-testid="dagprik-start"><Play className="h-4 w-4" />{resume ? t('daily.continue', { n: resume.answered, total: resume.total }) : t('dagprik.start')}</Link>
      )}
    </section>
  );
}
