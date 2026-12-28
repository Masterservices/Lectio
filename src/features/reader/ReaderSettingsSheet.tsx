import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { ChipGroup } from '@/components/Chip';
import { Icon } from '@/components/Icon';
import { IconButton } from '@/components/IconButton';
import { Sheet } from '@/components/Sheet';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/I18nProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { minTouchSize, radii, readerTones, spacing, type ReaderTone } from '@/theme/tokens';

import {
  fontSizes,
  stepFontSize,
  type LineSpacing,
  type ReaderPreferences,
} from './readerPreferences';

interface Props {
  visible: boolean;
  onClose: () => void;
  preferences: ReaderPreferences;
  onChange: (preferences: ReaderPreferences) => void;
}

const tones: { value: ReaderTone; label: MessageKey }[] = [
  { value: 'paper', label: 'reader.tone.paper' },
  { value: 'sepia', label: 'reader.tone.sepia' },
  { value: 'night', label: 'reader.tone.night' },
];

/** Reserved places for the modes built in L5 and L6. They are text, not controls. */
const futureModes: { name: MessageKey; body: MessageKey }[] = [
  { name: 'reader.mode.rsvp', body: 'reader.mode.rsvp.body' },
  { name: 'reader.mode.orp', body: 'reader.mode.orp.body' },
  { name: 'reader.mode.wordStarts', body: 'reader.mode.wordStarts.body' },
];

export function ReaderSettingsSheet({ visible, onClose, preferences, onChange }: Props) {
  const { t, formatNumber } = useI18n();
  const { colors } = useTheme();
  const { fontSize } = preferences;
  const resize = (step: 1 | -1) =>
    onChange({ ...preferences, fontSize: stepFontSize(fontSize, step) });

  return (
    <Sheet title={t('reader.settings')} visible={visible} onClose={onClose}>
      <View style={styles.row}>
        <AppText variant="heading" style={styles.grow}>
          {t('reader.size')}
        </AppText>
        <View style={[styles.stepper, { backgroundColor: colors.surfaceMuted }]}>
          <IconButton
            icon="minus"
            label={t('reader.size.smaller')}
            disabled={fontSize === fontSizes[0]}
            onPress={() => resize(-1)}
          />
          <AppText variant="label" center style={styles.size}>
            {formatNumber(fontSize)}
          </AppText>
          <IconButton
            icon="plus"
            label={t('reader.size.larger')}
            disabled={fontSize === fontSizes[fontSizes.length - 1]}
            onPress={() => resize(1)}
          />
        </View>
      </View>

      <AppText variant="heading">{t('reader.spacing')}</AppText>
      <ChipGroup<LineSpacing>
        label={t('reader.spacing')}
        value={preferences.spacing}
        onChange={(value) => onChange({ ...preferences, spacing: value })}
        options={[
          { value: 'compact', label: t('reader.spacing.compact') },
          { value: 'normal', label: t('reader.spacing.normal') },
          { value: 'airy', label: t('reader.spacing.airy') },
        ]}
      />

      <AppText variant="heading">{t('reader.tone')}</AppText>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={t('reader.tone')}
        style={styles.tones}>
        {tones.map(({ value, label }) => {
          const checked = value === preferences.tone;
          return (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityLabel={t(label)}
              accessibilityState={{ checked }}
              aria-checked={checked}
              onPress={() => onChange({ ...preferences, tone: value })}
              style={[
                styles.tone,
                {
                  backgroundColor: readerTones[value].background,
                  borderColor: checked ? colors.primary : colors.border,
                },
              ]}>
              <AppText variant="caption" center style={{ color: readerTones[value].text }}>
                {t(label)}
              </AppText>
              {checked ? (
                <Icon name="check" size={16} color={readerTones[value].text} />
              ) : null}
            </Pressable>
          );
        })}
      </View>

      <View style={[styles.modes, { backgroundColor: colors.surfaceMuted }]}>
        <AppText variant="heading">{t('reader.mode.upcoming')}</AppText>
        {futureModes.map(({ name, body }) => (
          <View key={name}>
            <AppText variant="caption" style={styles.modeName}>
              {t(name)}
            </AppText>
            <AppText variant="caption" color="textMuted">
              {t(body)}
            </AppText>
          </View>
        ))}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  grow: { flex: 1 },
  stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: radii.pill },
  size: { minWidth: 28 },
  tones: { flexDirection: 'row', gap: spacing.sm },
  tone: {
    flex: 1,
    minHeight: minTouchSize + spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderRadius: radii.md,
    padding: spacing.xs,
  },
  modes: { borderRadius: radii.md, padding: spacing.md, gap: spacing.sm },
  modeName: { fontWeight: '600' },
});
