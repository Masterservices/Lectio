import { useLocalSearchParams, useRouter } from 'expo-router';

import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { Screen } from '@/components/Screen';
import { useDocuments } from '@/features/documents/DocumentsProvider';
import { useI18n } from '@/i18n/I18nProvider';
import { useGoBack } from '@/utils/useGoBack';

import { ReaderView } from './ReaderView';

export function ReaderScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const goBack = useGoBack();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { documents, contentOf } = useDocuments();
  const document = documents.find((item) => item.id === id);
  const content = document ? contentOf(document.id) : null;

  if (document && content) {
    // The key starts a new reader for each document, so a page number never outlives its document.
    return (
      <ReaderView key={document.id} title={document.title} content={content} onBack={goBack} />
    );
  }
  return (
    <Screen title={t('reader.title')} onBack={goBack}>
      <EmptyState title={t('reader.empty.title')} body={t('reader.empty.body')}>
        <Button
          label={t('reader.empty.action')}
          onPress={() => router.dismissTo('/library')}
        />
      </EmptyState>
    </Screen>
  );
}
