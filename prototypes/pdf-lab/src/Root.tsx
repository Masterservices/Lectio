import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import App from './App';
import { Final } from './final/Final';
import { Comparison } from './pdfium/Comparison';

/** Opens the final PDFium audit. The earlier tests stay as they were, behind a button or their links. */
export default function Root() {
  const [screen, setScreen] = useState<'final' | 'comparison' | 'earlier' | null>(null);
  useEffect(() => {
    void Linking.getInitialURL().then((url) => {
      if (url?.startsWith('pdflab://comparer')) setScreen('comparison');
      else setScreen(url && !url.startsWith('pdflab://final') ? 'earlier' : 'final');
    });
  }, []);
  if (!screen) return null;
  if (screen === 'earlier') return <App />;
  const earlier = () => setScreen('earlier');
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }}>
        {screen === 'final' ? (
          <Final onComparison={() => setScreen('comparison')} onEarlier={earlier} />
        ) : (
          <Comparison onEarlier={earlier} />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
