import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
} from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { DirectionView } from '@/components/DirectionView';
import { IconButton } from '@/components/IconButton';
import { ProgressBar } from '@/components/ProgressBar';
import { useI18n } from '@/i18n/I18nProvider';
import { directionOf } from '@/i18n/languages';
import { ARABIC_LINE_HEIGHT, isArabicText, serifFamily } from '@/theme/fonts';
import { useTheme } from '@/theme/ThemeProvider';
import { maxContentWidth, minTouchSize, motion, readerTones, spacing } from '@/theme/tokens';
import type { ReaderContent } from '@/types/document';

import { lineHeights, type ReaderPreferences } from './readerPreferences';
import { ReaderSettingsSheet } from './ReaderSettingsSheet';

const TOP_BAR = minTouchSize + spacing.sm;
const BOTTOM_BAR = 72;

interface Props {
  title: string;
  content: ReaderContent;
  onBack: () => void;
}

/** Calm page with controls that a tap hides. Position and settings are saved from L4. */
export function ReaderView({ title, content, onBack }: Props) {
  const { t, formatNumber } = useI18n();
  const { scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollViewInstance>(null);
  const [page, setPage] = useState(0);
  const [controls, setControls] = useState(true);
  const [settings, setSettings] = useState(false);
  const [preferences, setPreferences] = useState<ReaderPreferences>({
    fontSize: 18,
    spacing: 'normal',
    tone: scheme === 'dark' ? 'night' : 'paper',
  });

  const tone = readerTones[preferences.tone];
  const direction = directionOf(content.language);
  const count = content.pages.length;
  const bars = useAnimatedStyle(() => ({
    opacity: withTiming(controls ? 1 : 0, { duration: motion.fast }),
  }));
  const goTo = (next: number) => {
    setPage(next);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  // Hidden controls stay in the tree, so screen readers can still reach them.
  const barStyle = [bars, { backgroundColor: tone.background }];
  const pointerEvents = controls ? 'auto' : 'none';

  return (
    <View style={[styles.fill, { backgroundColor: tone.background }]}>
      <StatusBar style={preferences.tone === 'night' ? 'light' : 'dark'} />
      <ScrollView
        ref={scroll}
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: insets.top + TOP_BAR,
          paddingBottom: insets.bottom + BOTTOM_BAR + spacing.md,
          paddingStart: insets.left,
          paddingEnd: insets.right,
        }}>
        <Pressable
          testID="reader-page"
          accessible={false}
          onPress={() => setControls(!controls)}
          style={styles.fillGrow}>
          <Animated.View
            key={page}
            testID="reader-layer"
            entering={FadeIn.duration(motion.normal)}
            style={styles.layer}>
            <DirectionView direction={direction} style={styles.page}>
              {content.pages[page]!.map((paragraph, index) => (
                <Text
                  key={index}
                  style={{
                    color: tone.text,
                    fontFamily: serifFamily(paragraph, 'regular'),
                    fontSize: preferences.fontSize,
                    lineHeight: Math.round(
                      preferences.fontSize *
                        lineHeights[preferences.spacing] *
                        (isArabicText(paragraph) ? ARABIC_LINE_HEIGHT : 1),
                    ),
                    textAlign: 'start',
                    writingDirection: direction,
                  }}>
                  {paragraph}
                </Text>
              ))}
            </DirectionView>
          </Animated.View>
        </Pressable>
      </ScrollView>

      <Animated.View
        style={[styles.bar, styles.top, { paddingTop: insets.top }, barStyle, { pointerEvents }]}>
        <IconButton icon="back" label={t('common.back')} color={tone.text} onPress={onBack} />
        <AppText
          variant="caption"
          center
          numberOfLines={1}
          accessibilityRole="header"
          style={[styles.title, { color: tone.text }]}>
          {title}
        </AppText>
        <IconButton
          icon="textSettings"
          label={t('reader.settings')}
          color={tone.text}
          onPress={() => setSettings(true)}
        />
      </Animated.View>

      <Animated.View
        style={[
          styles.bar,
          styles.bottom,
          { paddingBottom: insets.bottom },
          barStyle,
          { pointerEvents },
        ]}>
        <IconButton
          icon="previous"
          label={t('reader.previous')}
          color={tone.text}
          disabled={page === 0}
          onPress={() => goTo(page - 1)}
        />
        <View style={styles.position}>
          <ProgressBar value={(page + 1) / count} color={tone.text} />
          <AppText variant="caption" center style={{ color: tone.text }}>
            {t('reader.position', { page: formatNumber(page + 1), total: formatNumber(count) })}
          </AppText>
        </View>
        <IconButton
          icon="next"
          label={t('reader.next')}
          color={tone.text}
          disabled={page === count - 1}
          onPress={() => goTo(page + 1)}
        />
      </Animated.View>

      <ReaderSettingsSheet
        visible={settings}
        onClose={() => setSettings(false)}
        preferences={preferences}
        onChange={setPreferences}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  fillGrow: { flexGrow: 1, alignItems: 'center' },
  // The direct child of the centered container must carry the width. Without one, Android
  // sizes this layer from the text, up to maxContentWidth, and the page overflows the screen.
  layer: { width: '100%', maxWidth: maxContentWidth },
  page: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.md,
  },
  bar: {
    position: 'absolute',
    start: 0,
    end: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
  },
  top: { top: 0 },
  bottom: { bottom: 0, minHeight: BOTTOM_BAR },
  title: { flex: 1 },
  position: { flex: 1, gap: spacing.xs, paddingHorizontal: spacing.sm },
});
