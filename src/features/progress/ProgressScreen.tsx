import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { Screen } from '@/components/Screen';
import { DocumentProgress } from '@/features/documents/DocumentCard';
import { useDocuments } from '@/features/documents/DocumentsProvider';
import {
  recentDocuments,
  statusOf,
  type ReadingStatus,
} from '@/features/documents/selectDocuments';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/I18nProvider';
import { spacing } from '@/theme/tokens';

const summary: { status: ReadingStatus; label: MessageKey }[] = [
  { status: 'reading', label: 'library.status.reading' },
  { status: 'finished', label: 'document.finished' },
  { status: 'unread', label: 'document.unread' },
];

/** Shows only what the documents themselves prove. Time and speed need measured sessions. */
export function ProgressScreen() {
  const { t, formatNumber } = useI18n();
  const router = useRouter();
  const { documents } = useDocuments();

  if (documents.length === 0) {
    return (
      <Screen title={t('progress.title')}>
        <EmptyState title={t('progress.empty.title')} body={t('progress.empty.body')} />
      </Screen>
    );
  }

  const reading = recentDocuments(documents).filter((item) => statusOf(item) === 'reading');
  return (
    <Screen title={t('progress.title')}>
      <Card>
        {summary.map(({ status, label }) => {
          const count = formatNumber(documents.filter((d) => statusOf(d) === status).length);
          return (
            <View
              key={status}
              accessible
              accessibilityLabel={`${t(label)}, ${count}`}
              style={styles.count}>
              <AppText style={styles.label}>{t(label)}</AppText>
              <AppText variant="title">{count}</AppText>
            </View>
          );
        })}
      </Card>
      {reading.length > 0 ? (
        <View style={styles.section}>
          <AppText variant="heading" accessibilityRole="header">
            {t('library.status.reading')}
          </AppText>
          <Card flush>
            {reading.map((document, index) => (
              <DocumentProgress
                key={document.id}
                document={document}
                divided={index > 0}
                onPress={() =>
                  router.push({ pathname: '/reader', params: { id: document.id } })
                }
              />
            ))}
          </Card>
        </View>
      ) : null}
      <AppText variant="caption" color="textMuted">
        {t('progress.sessions')}
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  count: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  label: { flex: 1 },
  section: { gap: spacing.sm },
});
