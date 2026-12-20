import Account from '@/components/Account';
import { PageHeader } from '@/components/ui';
import { useT } from '@/i18n';
import { useAuth } from '@/state/auth';
import { LookCustomizer, ProfileHero } from '@/components/profile/Profile';
import { WrappedBanner } from '@/pages/Wrapped';

export default function AccountPage() {
  const { t } = useT();
  const user = useAuth((s) => s.user);
  const name = user?.name || user?.email?.split('@')[0] || t('look.guest');
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title={t('look.pageTitle')} subtitle={t('look.pageSubtitle')} />
      <ProfileHero name={name} />
      <WrappedBanner always />
      <LookCustomizer />
      <Account />
    </div>
  );
}
