import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router/js-tabs';
import type { ComponentProps } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/I18nProvider';
import { useTheme } from '@/theme/ThemeProvider';

type IconName = ComponentProps<typeof Ionicons>['name'];

const tabs: { name: string; title: MessageKey; icon: IconName; activeIcon: IconName }[] = [
  { name: 'index', title: 'tabs.home', icon: 'home-outline', activeIcon: 'home' },
  { name: 'library', title: 'tabs.library', icon: 'library-outline', activeIcon: 'library' },
  {
    name: 'statistics',
    title: 'tabs.statistics',
    icon: 'stats-chart-outline',
    activeIcon: 'stats-chart',
  },
  { name: 'settings', title: 'tabs.settings', icon: 'settings-outline', activeIcon: 'settings' },
];

/** The default bar clips descenders and Arabic marks, so give labels more height. */
const TAB_BAR_HEIGHT = 60;

export default function TabsLayout() {
  const { t } = useI18n();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { height: TAB_BAR_HEIGHT + insets.bottom },
        tabBarLabelStyle: { fontSize: 10, lineHeight: 16 },
      }}>
      {tabs.map(({ name, title, icon, activeIcon }) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title: t(title),
            tabBarIcon: ({ focused, size }) => (
              <Ionicons
                name={focused ? activeIcon : icon}
                size={size}
                color={focused ? colors.primary : colors.textMuted}
              />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
