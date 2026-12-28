import { createContext, use, type ReactNode } from 'react';

import { Card } from '@/components/Card';
import { ListRow } from '@/components/ListRow';
import { DocumentsProvider, noDocuments } from '@/features/documents/DocumentsProvider';
import { useI18n } from '@/i18n/I18nProvider';
import { useStoredPreference } from '@/storage/useStoredPreference';

import type { sampleLibrary as SampleLibraryValue } from './samples';

/**
 * Fills the interface with sample documents so the design can be judged. Only in development
 * and in preview builds made with EXPO_PUBLIC_SAMPLE_DOCUMENTS=1. Both conditions are constants
 * at build time, so the bundler removes the samples and the switch from production.
 */
const isPreview = process.env.EXPO_PUBLIC_SAMPLE_DOCUMENTS === '1';
const sampleLibrary: typeof SampleLibraryValue | null =
  __DEV__ || process.env.EXPO_PUBLIC_SAMPLE_DOCUMENTS === '1'
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('./samples').sampleLibrary
  : null;

const SamplesContext = createContext<[value: 'on' | 'off', set: (value: 'on' | 'off') => void]>([
  'off',
  () => {},
]);

export function AppDocuments({ children }: { children: ReactNode }) {
  const [samples, setSamples] = useStoredPreference(
    'dev-samples',
    ['off', 'on'],
    isPreview ? 'on' : 'off',
  );
  return (
    <SamplesContext value={[samples, setSamples]}>
      <DocumentsProvider value={sampleLibrary && samples === 'on' ? sampleLibrary : noDocuments}>
        {children}
      </DocumentsProvider>
    </SamplesContext>
  );
}

export function DevSettings() {
  const { t } = useI18n();
  const [samples, setSamples] = use(SamplesContext);
  if (!sampleLibrary) return null;
  return (
    <Card flush>
      <ListRow
        icon="sample"
        label={t('settings.samples')}
        value={t(samples === 'on' ? 'settings.samples.on' : 'settings.samples.off')}
        onPress={() => setSamples(samples === 'on' ? 'off' : 'on')}
      />
    </Card>
  );
}
