import Account from '@/components/Account';
import { PageHeader } from '@/components/ui';
import { useT } from '@/i18n';

export default function AccountPage() {
  const { t } = useT();
  return <div className="mx-auto max-w-4xl space-y-6"><PageHeader title={t('auth.title')} subtitle={t('auth.pitch')} /><Account /></div>;
}
