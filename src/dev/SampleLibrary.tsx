import { createContext, use, type ReactNode } from 'react';

import { Card } from '@/components/Card';
import { ListRow } from '@/components/ListRow';
import { DocumentsProvider, noDocuments } from '@/features/documents/DocumentsProvider';
import { useStoredPreference } from '@/storage/useStoredPreference';

import type { sampleLibrary as SampleLibraryValue } from './samples';

/**
 * Development only: fills the interface with sample documents so the design can be judged.
 * `__DEV__` is false in production, so the bundler removes the samples and the switch.
 */
const sampleLibrary: typeof SampleLibraryValue | null = __DEV__
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('./samples').sampleLibrary
  : null;

const SamplesContext = createContext<[value: 'on' | 'off', set: (value: 'on' | 'off') => void]>([
  'off',
  () => {},
]);

export function AppDocuments({ children }: { children: ReactNode }) {
  const [samples, setSamples] = useStoredPreference('dev-samples', ['off', 'on'], 'off');
  return (
    <SamplesContext value={[samples, setSamples]}>
      <DocumentsProvider value={sampleLibrary && samples === 'on' ? sampleLibrary : noDocuments}>
        {children}
      </DocumentsProvider>
    </SamplesContext>
  );
}

export function DevSettings() {
  const [samples, setSamples] = use(SamplesContext);
  if (!sampleLibrary) return null;
  return (
    <Card flush>
      <ListRow
        icon="sample"
        label="Sample documents (development)"
        value={samples === 'on' ? 'On' : 'Off'}
        onPress={() => setSamples(samples === 'on' ? 'off' : 'on')}
      />
    </Card>
  );
}
