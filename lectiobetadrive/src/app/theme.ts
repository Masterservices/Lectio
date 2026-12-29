import { prefs } from './prefs';
import { createStore, useStore } from './store';

export type Mode = 'light' | 'dark';

const theme = createStore<{ mode: Mode }>({ mode: 'light' });
export const useMode = (): Mode => useStore(theme, (state) => state.mode);

/** The choice of the reader, else the one of the page that hosts Lectio, else the device. */
function resolve(): Mode {
  const chosen = prefs.get().theme;
  if (chosen !== 'auto') return chosen;
  const host = document.documentElement.getAttribute('data-theme');
  if (host === 'light' || host === 'dark') return host;
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function startTheme() {
  const apply = () => {
    const mode = resolve();
    document.documentElement.dataset.mode = mode;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', mode === 'dark' ? '#0d0b1b' : '#f6f2fd');
    theme.set({ mode });
  };
  apply();
  prefs.subscribe(apply);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', apply);
  new MutationObserver(apply).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}
