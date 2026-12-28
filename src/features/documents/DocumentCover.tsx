import { Image, StyleSheet, Text, View } from 'react-native';

import { DirectionView } from '@/components/DirectionView';
import { isArabicText, serifFamily } from '@/theme/fonts';
import { coverTones, radii, shadows } from '@/theme/tokens';
import type { LibraryDocument } from '@/types/document';

/** Gives a document the same color every time. */
export function coverTone(id: string) {
  let hash = 0;
  for (const char of id) hash = (hash * 33 + char.codePointAt(0)!) >>> 0;
  return coverTones[hash % coverTones.length]!;
}

/** Shows the PDF thumbnail, or a typographic cover when there is none. */
export function DocumentCover({ document, width }: { document: LibraryDocument; width: number }) {
  const tone = coverTone(document.id);
  // A whole title is unreadable on a small cover, so show its first letter instead.
  const small = width < 60;
  const text = small ? ([...document.title.trim()][0] ?? '') : document.title;
  const fontSize = Math.round(width * (small ? 0.42 : 0.115));
  return (
    // Every place that shows a cover also shows its title as text.
    <View
      accessible={false}
      aria-hidden
      style={[
        styles.cover,
        { width, height: Math.round(width * 1.42), backgroundColor: tone.background },
      ]}>
      {document.coverUri ? (
        <Image source={{ uri: document.coverUri }} style={styles.image} resizeMode="cover" />
      ) : (
        // A cover reads in its own direction, whatever the interface language.
        <DirectionView
          direction={isArabicText(document.title) ? 'rtl' : 'ltr'}
          style={{ ...styles.printed, padding: Math.round(width * 0.12) }}>
          <Text
            numberOfLines={small ? 1 : 4}
            allowFontScaling={false}
            style={{
              color: tone.text,
              fontFamily: serifFamily(document.title, 'semibold'),
              fontSize,
              lineHeight: Math.round(fontSize * 1.5),
              textAlign: 'start',
            }}>
            {text}
          </Text>
          <View style={[styles.rule, { backgroundColor: tone.text }]} />
        </DirectionView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { borderRadius: radii.sm, overflow: 'hidden', boxShadow: shadows.cover },
  image: { width: '100%', height: '100%' },
  printed: { flex: 1, justifyContent: 'space-between' },
  rule: { width: '28%', height: 2, borderRadius: radii.pill, opacity: 0.6 },
});
