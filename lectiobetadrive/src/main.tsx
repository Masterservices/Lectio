import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import '@fontsource-variable/literata/opsz.css';
import '@fontsource-variable/noto-naskh-arabic/wght.css';
import '@fontsource-variable/playpen-sans-arabic/wght.css';
import '@fontsource-variable/rubik/wght.css';
import '@fontsource-variable/shantell-sans/full-italic.css';

import './styles/tokens.css';
import './styles/base.css';
import './ui/shared.css';

import { App } from './App';
import { loadLibrary } from './app/library';
import { startNavigation } from './app/navigation';
import { prefs } from './app/prefs';
import { resumeScans } from './app/scans';
import { startTheme } from './app/theme';
import { setLanguage } from './i18n';

startTheme();
startNavigation();
await Promise.all([setLanguage(prefs.get().language), loadLibrary()]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Scans left unfinished go on, once the first screen is there and each time the network is back.
setTimeout(() => resumeScans(true), 1500);
window.addEventListener('online', () => resumeScans(true));

// Books open without a network once the application has been visited.
if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol === 'https:' && window.top === window) {
  navigator.serviceWorker.register('./sw.js').catch(() => undefined);
}
