import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import App from './App';
import { Comparison } from './pdfium/Comparison';

/** Opens the PDFium comparison. The earlier tests stay as they were, behind a button or their links. */
export default function Root() {
  const [screen, setScreen] = useState<'comparison' | 'earlier' | null>(null);
  useEffect(() => {
    void Linking.getInitialURL().then((url) =>
      setScreen(url && !url.startsWith('pdflab://comparer') ? 'earlier' : 'comparison'),
    );
  }, []);
  if (!screen) return null;
  if (screen === 'earlier') return <App />;
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }}>
        <Comparison onEarlier={() => setScreen('earlier')} />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
