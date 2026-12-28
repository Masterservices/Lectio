import { useRouter } from 'expo-router';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { useI18n } from '@/i18n/I18nProvider';

export default function NotFoundScreen() {
  const { t } = useI18n();
  const router = useRouter();
  return (
    <Screen title={t('notFound.title')} edges={['top', 'left', 'right', 'bottom']}>
      <Button label={t('notFound.action')} onPress={() => router.replace('/')} />
    </Screen>
  );
}
