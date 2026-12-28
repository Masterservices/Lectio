import { Tabs } from 'expo-router/js-tabs';
import { StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/Icon';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/I18nProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { radii } from '@/theme/tokens';

const tabs: { name: string; title: MessageKey; icon: IconName }[] = [
  { name: 'index', title: 'tabs.home', icon: 'home' },
  { name: 'library', title: 'tabs.library', icon: 'library' },
  { name: 'progress', title: 'tabs.progress', icon: 'progress' },
  { name: 'settings', title: 'tabs.settings', icon: 'settings' },
];

/** The default bar clips descenders and Arabic marks, so give labels more height. */
const TAB_BAR_HEIGHT = 64;

export default function TabsLayout() {
  const { t } = useI18n();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        animation: reduceMotion ? 'none' : 'fade',
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          height: TAB_BAR_HEIGHT + insets.bottom,
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
        },
        tabBarLabelStyle: { fontSize: 10, lineHeight: 16 },
      }}>
      {tabs.map(({ name, title, icon }) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title: t(title),
            // Without this, Android reads the icon font's character before the tab name.
            tabBarAccessibilityLabel: t(title),
            tabBarIcon: ({ focused }) => (
              <View style={styles.icon}>
                <View
                  style={[styles.mark, focused && { backgroundColor: colors.accent }]}
                />
                <Icon name={icon} size={22} color={focused ? colors.primary : colors.textMuted} />
              </View>
            ),
          }}
        />
      ))}
    </Tabs>
  );
}

const styles = StyleSheet.create({
  icon: { alignItems: 'center', gap: 4 },
  mark: { width: 16, height: 3, borderRadius: radii.pill },
});
