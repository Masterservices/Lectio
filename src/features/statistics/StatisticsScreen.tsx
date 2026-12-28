import { EmptyState } from '@/components/EmptyState';
import { Screen } from '@/components/Screen';
import { useI18n } from '@/i18n/I18nProvider';

export function StatisticsScreen() {
  const { t } = useI18n();
  return (
    <Screen title={t('statistics.title')}>
      <EmptyState
        icon="stats-chart-outline"
        title={t('statistics.empty.title')}
        body={t('statistics.empty.body')}
      />
    </Screen>
  );
}
