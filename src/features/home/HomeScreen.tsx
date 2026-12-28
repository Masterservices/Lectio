import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { ProgressBar } from '@/components/ProgressBar';
import { Wordmark } from '@/components/ReadingMark';
import { Screen } from '@/components/Screen';
import { DocumentRow } from '@/features/documents/DocumentCard';
import { DocumentCover } from '@/features/documents/DocumentCover';
import { useDocuments } from '@/features/documents/DocumentsProvider';
import { ImportButton } from '@/features/documents/ImportButton';
import { recentDocuments, statusOf } from '@/features/documents/selectDocuments';
import { useDocumentStatus } from '@/features/documents/useDocumentStatus';
import { useI18n } from '@/i18n/I18nProvider';
import { spacing } from '@/theme/tokens';
import type { LibraryDocument } from '@/types/document';

import { greetingKey } from './greeting';

const RECENT_COUNT = 3;

export function HomeScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const recent = recentDocuments(useDocuments().documents);
  const current = recent.find((document) => statusOf(document) === 'reading');
  const others = recent.filter((document) => document !== current).slice(0, RECENT_COUNT);
  const open = (id: string) => router.push({ pathname: '/reader', params: { id } });

  return (
    <Screen eyebrow={<Wordmark />} title={t(greetingKey(new Date().getHours()))}>
      {recent.length === 0 ? (
        <EmptyState title={t('home.empty.title')} body={t('home.empty.body')}>
          <ImportButton />
          <Button
            variant="quiet"
            label={t('home.openLibrary')}
            onPress={() => router.navigate('/library')}
          />
        </EmptyState>
      ) : (
        <>
          {current ? (
            <ContinueCard document={current} onPress={() => open(current.id)} />
          ) : null}
          <ImportButton variant={current ? 'secondary' : 'primary'} />
          {others.length > 0 ? (
            <View style={styles.section}>
              <AppText variant="heading" accessibilityRole="header">
                {t('home.recent.title')}
              </AppText>
              <Card flush>
                {others.map((document, index) => (
                  <DocumentRow
                    key={document.id}
                    document={document}
                    divided={index > 0}
                    onPress={() => open(document.id)}
                  />
                ))}
              </Card>
            </View>
          ) : null}
          <Button
            variant="quiet"
            label={t('home.openLibrary')}
            onPress={() => router.navigate('/library')}
          />
        </>
      )}
    </Screen>
  );
}

function ContinueCard({
  document,
  onPress,
}: {
  document: LibraryDocument;
  onPress: () => void;
}) {
  const { t } = useI18n();
  const status = useDocumentStatus()(document);
  return (
    <Card>
      <View style={styles.continue}>
        <DocumentCover document={document} width={92} />
        <View style={styles.continueText}>
          <AppText variant="caption" color="textMuted">
            {t('home.continue.title')}
          </AppText>
          <AppText variant="cardTitle" numberOfLines={3}>
            {document.title}
          </AppText>
          {document.author ? (
            <AppText variant="caption" color="textMuted" numberOfLines={1}>
              {document.author}
            </AppText>
          ) : null}
          <View style={styles.progress}>
            <ProgressBar value={document.progress} />
            <AppText variant="caption" color="textMuted">
              {status}
            </AppText>
          </View>
        </View>
      </View>
      <Button label={t('home.continue.action')} onPress={onPress} />
    </Card>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  continue: { flexDirection: 'row', gap: spacing.md },
  continueText: { flex: 1, gap: spacing.xs },
  progress: { marginTop: 'auto', gap: spacing.xs, paddingTop: spacing.sm },
});
