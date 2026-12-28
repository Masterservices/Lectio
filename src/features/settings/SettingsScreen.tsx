import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { OptionGroup } from '@/components/OptionGroup';
import { Screen } from '@/components/Screen';
import { useI18n } from '@/i18n/I18nProvider';
import { languageNames, languages, type LanguagePreference } from '@/i18n/languages';
import { useTheme, type AppearancePreference } from '@/theme/ThemeProvider';

export function SettingsScreen() {
  const { t, preference: language, setPreference: setLanguage } = useI18n();
  const { preference: appearance, setPreference: setAppearance } = useTheme();
  return (
    <Screen title={t('settings.title')}>
      <Card>
        <AppText variant="heading">{t('settings.appearance')}</AppText>
        <OptionGroup<AppearancePreference>
          label={t('settings.appearance')}
          value={appearance}
          onChange={setAppearance}
          options={[
            { value: 'system', label: t('settings.appearance.system') },
            { value: 'light', label: t('settings.appearance.light') },
            { value: 'dark', label: t('settings.appearance.dark') },
          ]}
        />
      </Card>
      <Card>
        <AppText variant="heading">{t('settings.language')}</AppText>
        <OptionGroup<LanguagePreference>
          label={t('settings.language')}
          value={language}
          onChange={setLanguage}
          options={[
            { value: 'system', label: t('settings.language.system') },
            ...languages.map((value) => ({ value, label: languageNames[value] })),
          ]}
        />
      </Card>
      <AppText variant="caption" color="textMuted">
        {t('settings.session')}
      </AppText>
      <Card>
        <AppText variant="heading">{t('settings.reading')}</AppText>
        <AppText color="textMuted">{t('settings.reading.body')}</AppText>
      </Card>
    </Screen>
  );
}
