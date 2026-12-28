import { useRouter } from 'expo-router';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { useI18n } from '@/i18n/I18nProvider';

export function HomeScreen() {
  const { t } = useI18n();
  const router = useRouter();
  return (
    <Screen title={t('home.title')} subtitle={t('home.tagline')}>
      <Card>
        <AppText variant="heading">{t('home.resume.title')}</AppText>
        <AppText color="textMuted">{t('home.resume.empty')}</AppText>
        <Button
          variant="secondary"
          label={t('home.resume.action')}
          onPress={() => router.push('/reader')}
        />
      </Card>
      <Card>
        <AppText variant="heading">{t('home.recent.title')}</AppText>
        <AppText color="textMuted">{t('home.recent.empty')}</AppText>
      </Card>
    </Screen>
  );
}
