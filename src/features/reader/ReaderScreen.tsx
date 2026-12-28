import { useRouter } from 'expo-router';

import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { IconButton } from '@/components/IconButton';
import { Screen } from '@/components/Screen';
import { useI18n } from '@/i18n/I18nProvider';

export function ReaderScreen() {
  const { t, isRTL } = useI18n();
  const router = useRouter();
  // The reader may be opened from a link, with nothing to go back to.
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <Screen
      title={t('reader.title')}
      edges={['top', 'left', 'right', 'bottom']}
      leading={
        <IconButton
          icon={isRTL ? 'arrow-forward' : 'arrow-back'}
          label={t('reader.back')}
          onPress={goBack}
        />
      }>
      <EmptyState
        icon="book-outline"
        title={t('reader.empty.title')}
        body={t('reader.empty.body')}>
        <Button
          label={t('reader.empty.action')}
          onPress={() => router.dismissTo('/library')}
        />
      </EmptyState>
    </Screen>
  );
}
