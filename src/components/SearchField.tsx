import { StyleSheet, TextInput, View } from 'react-native';

import { useI18n } from '@/i18n/I18nProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { minTouchSize, radii, spacing } from '@/theme/tokens';

import { Icon } from './Icon';
import { IconButton } from './IconButton';

interface Props {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

export function SearchField({ label, value, onChange }: Props) {
  const { colors } = useTheme();
  const { t, direction } = useI18n();
  return (
    <View
      style={[
        styles.field,
        { backgroundColor: colors.surface, borderColor: colors.controlBorder },
      ]}>
      <Icon name="search" color={colors.textMuted} />
      <TextInput
        accessibilityLabel={label}
        placeholder={label}
        placeholderTextColor={colors.textMuted}
        value={value}
        onChangeText={onChange}
        autoCorrect={false}
        returnKeyType="search"
        style={[styles.input, { color: colors.text, writingDirection: direction }]}
      />
      {value ? (
        <IconButton icon="close" label={t('search.clear')} onPress={() => onChange('')} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    flex: 1,
    minHeight: minTouchSize,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingStart: spacing.md,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: minTouchSize,
    fontSize: 16,
    textAlign: 'start',
  },
});
