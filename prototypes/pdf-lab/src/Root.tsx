import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import App from './App';
import { Final } from './final/Final';
import { Comparison } from './pdfium/Comparison';
import { Safe } from './safe/Safe';

/** Opens the trial of the isolated engine. The earlier tests stay as they were, behind a button or their links. */
export default function Root() {
  const [screen, setScreen] = useState<'safe' | 'final' | 'comparison' | 'earlier' | null>(null);
  useEffect(() => {
    void Linking.getInitialURL().then((url) => {
      if (url?.startsWith('pdflab://comparer')) setScreen('comparison');
      else if (url?.startsWith('pdflab://final')) setScreen('final');
      else setScreen(url && !url.startsWith('pdflab://isole') ? 'earlier' : 'safe');
    });
  }, []);
  if (!screen) return null;
  if (screen === 'earlier') return <App />;
  const earlier = () => setScreen('earlier');
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }}>
        {screen === 'safe' ? (
          <Safe onFinal={() => setScreen('final')} />
        ) : screen === 'final' ? (
          <Final onComparison={() => setScreen('comparison')} onEarlier={earlier} />
        ) : (
          <Comparison onEarlier={earlier} />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
