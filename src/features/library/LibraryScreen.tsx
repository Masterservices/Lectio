import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ChipGroup } from '@/components/Chip';
import { EmptyState } from '@/components/EmptyState';
import { IconButton } from '@/components/IconButton';
import { OptionGroup } from '@/components/OptionGroup';
import { Screen } from '@/components/Screen';
import { SearchField } from '@/components/SearchField';
import { Sheet } from '@/components/Sheet';
import { DocumentCard } from '@/features/documents/DocumentCard';
import { useDocuments } from '@/features/documents/DocumentsProvider';
import { ImportButton } from '@/features/documents/ImportButton';
import {
  categoriesOf,
  defaultQuery,
  selectDocuments,
  type SortOrder,
  type StatusFilter,
} from '@/features/documents/selectDocuments';
import { useI18n } from '@/i18n/I18nProvider';
import { spacing } from '@/theme/tokens';

const GAP = 12;
const MIN_CARD_WIDTH = 138;
const MAX_COLUMNS = 5;
/** Never a valid category name, because names are trimmed text. */
const ALL_CATEGORIES = '';

export function LibraryScreen() {
  const { t, language } = useI18n();
  const router = useRouter();
  const { documents } = useDocuments();
  const [query, setQuery] = useState(defaultQuery);
  const [sorting, setSorting] = useState(false);
  const [width, setWidth] = useState(0);

  if (documents.length === 0) {
    return (
      <Screen title={t('library.title')}>
        <EmptyState title={t('library.empty.title')} body={t('library.empty.body')}>
          <ImportButton />
        </EmptyState>
      </Screen>
    );
  }

  const results = selectDocuments(documents, query, language);
  const categories = categoriesOf(documents, language);
  const columns = Math.min(
    MAX_COLUMNS,
    Math.max(2, Math.floor((width + GAP) / (MIN_CARD_WIDTH + 40 + GAP))),
  );
  const cardWidth = Math.floor((width - GAP * (columns - 1)) / columns);

  return (
    <Screen wide title={t('library.title')}>
      <View style={styles.controls}>
        <View style={styles.searchRow}>
          <SearchField
            label={t('library.search')}
            value={query.search}
            onChange={(search) => setQuery({ ...query, search })}
          />
          <IconButton icon="filter" label={t('library.sort')} onPress={() => setSorting(true)} />
        </View>
        <ChipGroup<StatusFilter>
          label={t('library.status')}
          value={query.status}
          onChange={(status) => setQuery({ ...query, status })}
          options={[
            { value: 'all', label: t('library.status.all') },
            { value: 'reading', label: t('library.status.reading') },
            { value: 'unread', label: t('document.unread') },
            { value: 'finished', label: t('document.finished') },
          ]}
        />
      </View>

      <View testID="library-grid" style={styles.grid} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {width > 0
          ? results.map((document) => (
              <DocumentCard
                key={document.id}
                document={document}
                width={cardWidth}
                onPress={() =>
                  router.push({ pathname: '/reader', params: { id: document.id } })
                }
              />
            ))
          : null}
      </View>

      {results.length === 0 ? (
        <View style={styles.none}>
          <AppText variant="heading" center>
            {t('library.none.title')}
          </AppText>
          <Button
            variant="quiet"
            label={t('library.none.action')}
            onPress={() => setQuery({ ...defaultQuery, sort: query.sort })}
          />
        </View>
      ) : null}
      <ImportButton variant="secondary" />

      <Sheet title={t('library.sort')} visible={sorting} onClose={() => setSorting(false)}>
        <OptionGroup<SortOrder>
          label={t('library.sort')}
          value={query.sort}
          onChange={(sort) => setQuery({ ...query, sort })}
          options={[
            { value: 'recent', label: t('library.sort.recent') },
            { value: 'title', label: t('library.sort.title') },
            { value: 'progress', label: t('library.sort.progress') },
          ]}
        />
        {categories.length > 0 ? (
          <>
            <AppText variant="heading">{t('library.category')}</AppText>
            <ChipGroup
              label={t('library.category')}
              value={query.category ?? ALL_CATEGORIES}
              onChange={(category) => setQuery({ ...query, category: category || null })}
              options={[
                { value: ALL_CATEGORIES, label: t('library.category.all') },
                ...categories.map((name) => ({ value: name, label: name })),
              ]}
            />
          </>
        ) : null}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  controls: { gap: spacing.md },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  none: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg },
});
