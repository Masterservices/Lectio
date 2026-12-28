import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { ProgressBar } from '@/components/ProgressBar';
import { ReadingWave } from '@/components/ReadingWave';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, spacing } from '@/theme/tokens';
import type { LibraryDocument } from '@/types/document';

import { DocumentCover } from './DocumentCover';
import { statusOf } from './selectDocuments';
import { useDocumentStatus } from './useDocumentStatus';

interface Props {
  document: LibraryDocument;
  onPress: () => void;
}

/** Library grid item. */
export function DocumentCard({ document, width, onPress }: Props & { width: number }) {
  const { colors } = useTheme();
  const status = useDocumentStatus()(document);
  const coverWidth = Math.round(Math.min(width - spacing.md * 2, 132));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${document.title}, ${status}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        { width, backgroundColor: colors.surface, borderColor: colors.border },
        pressed && styles.pressed,
      ]}>
      <View style={styles.cover}>
        <DocumentCover document={document} width={coverWidth} />
      </View>
      <View style={styles.cardText}>
        <AppText variant="label" numberOfLines={2} style={styles.cardTitle}>
          {document.title}
        </AppText>
        <AppText variant="caption" color="textMuted" numberOfLines={1}>
          {status}
        </AppText>
      </View>
      {statusOf(document) === 'reading' ? <ProgressBar value={document.progress} /> : null}
    </Pressable>
  );
}

/** Compact item for the recent list. */
export function DocumentRow({
  document,
  onPress,
  divided = false,
}: Props & { divided?: boolean }) {
  const { colors } = useTheme();
  const status = useDocumentStatus()(document);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${document.title}, ${status}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        divided && { borderTopWidth: 1, borderTopColor: colors.border },
        pressed && { backgroundColor: colors.surfaceMuted },
      ]}>
      <DocumentCover document={document} width={44} />
      <View style={styles.rowText}>
        <AppText variant="label" numberOfLines={2}>
          {document.title}
        </AppText>
        <AppText variant="caption" color="textMuted" numberOfLines={1}>
          {document.author ? `${document.author} · ${status}` : status}
        </AppText>
      </View>
    </Pressable>
  );
}

/** Item for the Progress screen, with the reading wave. */
export function DocumentProgress({
  document,
  onPress,
  divided = false,
}: Props & { divided?: boolean }) {
  const { colors } = useTheme();
  const status = useDocumentStatus()(document);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${document.title}, ${status}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.progress,
        divided && { borderTopWidth: 1, borderTopColor: colors.border },
        pressed && { backgroundColor: colors.surfaceMuted },
      ]}>
      <AppText variant="label" numberOfLines={2}>
        {document.title}
      </AppText>
      <ReadingWave value={document.progress} />
      <AppText variant="caption" color="textMuted">
        {status}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radii.lg, padding: spacing.md, gap: spacing.sm },
  cover: { alignItems: 'center', paddingBottom: spacing.sm },
  cardText: { flexGrow: 1 },
  cardTitle: { fontSize: 15, lineHeight: 21 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md },
  rowText: { flex: 1 },
  progress: { gap: spacing.xs, padding: spacing.md },
});
