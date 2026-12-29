const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  { ignores: ['prototypes/**', 'lectiobetadrive/**', 'dist/**', '.expo/**', 'android/**', 'ios/**', 'expo-env.d.ts'] },
  {
    files: ['scripts/**/*.js', '*.config.js'],
    languageOptions: { globals: { __dirname: 'readonly' } },
  },
  {
    // The reading engine must stay pure TypeScript (decision D-002).
    files: ['src/core/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'react',
                'react-native',
                'react-native-*',
                'react-native/*',
                'expo',
                'expo-*',
                '@expo/*',
                '@/components/*',
                '@/features/*',
                '@/integrations/*',
                '@/storage/*',
                '@/theme/*',
                '@/i18n/*',
              ],
              message: 'src/core must not depend on the interface, storage or integrations.',
            },
          ],
        },
      ],
    },
  },
]);
