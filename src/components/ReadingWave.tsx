import { useId, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { ClipPath, Defs, Path, Rect } from 'react-native-svg';

import { useI18n } from '@/i18n/I18nProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { sinePath } from '@/utils/wave';

const HEIGHT = 24;
const AMPLITUDE = 5;
const PERIOD = 36;
const MARK_WIDTH = 3;

/**
 * Lectio's progress signature: reading as a wave, with the orange mark at the current position.
 * Decorative: always show the same progress as text next to it. Too lively for the reader,
 * which keeps the plain ProgressBar.
 */
export function ReadingWave({ value }: { value: number }) {
  const { colors } = useTheme();
  const { isRTL } = useI18n();
  const clipId = useId();
  const [width, setWidth] = useState(0);
  const position = Math.min(Math.max(value, 0), 1) * (width - MARK_WIDTH);
  const path = sinePath(width, HEIGHT / 2, AMPLITUDE, PERIOD);
  return (
    <View
      accessible={false}
      aria-hidden
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      // SVG does not follow layout direction, so mirror the whole drawing.
      style={[styles.wave, isRTL && styles.mirrored]}>
      {width > 0 ? (
        <Svg width={width} height={HEIGHT}>
          <Defs>
            <ClipPath id={clipId}>
              <Rect x={0} y={0} width={position} height={HEIGHT} />
            </ClipPath>
          </Defs>
          <Path d={path} stroke={colors.border} strokeWidth={2.5} fill="none" />
          <Path
            d={path}
            stroke={colors.primary}
            strokeWidth={2.5}
            fill="none"
            clipPath={`url(#${clipId})`}
          />
          <Rect
            x={position}
            y={2}
            width={MARK_WIDTH}
            height={HEIGHT - 4}
            rx={MARK_WIDTH / 2}
            fill={colors.accent}
          />
        </Svg>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wave: { height: HEIGHT },
  mirrored: { transform: [{ scaleX: -1 }] },
});
