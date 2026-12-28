import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { Screen } from '@/components/Screen';
import { useI18n } from '@/i18n/I18nProvider';

export function LibraryScreen() {
  const { t } = useI18n();
  return (
    <Screen title={t('library.title')}>
      <EmptyState
        icon="library-outline"
        title={t('library.empty.title')}
        body={t('library.empty.body')}>
        {/* Import is implemented in L2. */}
        <Button label={t('library.import')} disabled />
        <AppText variant="caption" color="textMuted" center>
          {t('library.import.unavailable')}
        </AppText>
      </EmptyState>
    </Screen>
  );
}
