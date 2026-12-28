import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Card } from '@/components/Card';
import { ListRow } from '@/components/ListRow';
import { OptionGroup } from '@/components/OptionGroup';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { DevSettings } from '@/dev/SampleLibrary';
import { useI18n } from '@/i18n/I18nProvider';
import { languageNames, languages, type LanguagePreference } from '@/i18n/languages';
import { useTheme, type AppearancePreference } from '@/theme/ThemeProvider';

export function SettingsScreen() {
  const { t, preference: language, setPreference: setLanguage } = useI18n();
  const { preference: appearance, setPreference: setAppearance } = useTheme();
  const router = useRouter();
  const [menu, setMenu] = useState<'appearance' | 'language' | null>(null);
  const close = () => setMenu(null);

  const appearances: { value: AppearancePreference; label: string }[] = [
    { value: 'system', label: t('settings.system') },
    { value: 'light', label: t('settings.appearance.light') },
    { value: 'dark', label: t('settings.appearance.dark') },
  ];
  return (
    <Screen title={t('settings.title')}>
      <Card flush>
        <ListRow
          icon="appearance"
          label={t('settings.appearance')}
          value={appearances.find(({ value }) => value === appearance)?.label}
          onPress={() => setMenu('appearance')}
        />
        <ListRow
          divided
          icon="language"
          label={t('settings.language')}
          value={language === 'system' ? t('settings.system') : languageNames[language]}
          onPress={() => setMenu('language')}
        />
      </Card>
      <Card flush>
        <ListRow
          icon="statistics"
          label={t('statistics.title')}
          onPress={() => router.push('/statistics')}
        />
      </Card>
      <DevSettings />

      <Sheet
        title={t('settings.appearance')}
        visible={menu === 'appearance'}
        onClose={close}>
        <OptionGroup
          label={t('settings.appearance')}
          value={appearance}
          onChange={setAppearance}
          options={appearances}
        />
      </Sheet>
      <Sheet title={t('settings.language')} visible={menu === 'language'} onClose={close}>
        <OptionGroup<LanguagePreference>
          label={t('settings.language')}
          value={language}
          onChange={setLanguage}
          options={[
            { value: 'system', label: t('settings.system') },
            ...languages.map((value) => ({ value, label: languageNames[value] })),
          ]}
        />
      </Sheet>
    </Screen>
  );
}
