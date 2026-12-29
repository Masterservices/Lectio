import { createStore, useStore } from './store';

export type Screen = 'home' | 'library' | 'progress' | 'options' | 'read' | 'test';

interface Place {
  screen: Screen;
  book: string | null;
}

const screens: Screen[] = ['home', 'library', 'progress', 'options', 'read', 'test'];

function fromAddress(): Place {
  const saved = history.state as Partial<Place> | null;
  const screen = screens.find((name) => name === location.hash.slice(1)) ?? 'home';
  const book = typeof saved?.book === 'string' ? saved.book : null;
  return screen === 'read' && !book ? { screen: 'home', book: null } : { screen, book };
}

export const navigation = createStore<Place>(fromAddress());
export const useScreen = () => useStore(navigation, (state) => state.screen);

/** How far each screen was scrolled, to find the same shelf again when coming back. */
const scrolled = new Map<Screen, number>();

export function go(screen: Screen, book: string | null = null) {
  const now = navigation.get();
  if (now.screen === screen && now.book === book) return;
  scrolled.set(now.screen, window.scrollY);
  history.pushState({ screen, book }, '', `#${screen}`);
  navigation.set({ screen, book });
  window.scrollTo(0, 0);
}

/** Leaves the current screen, towards the one it was opened from. */
export function goBack(fallback: Screen = 'home') {
  if (history.state && (history.state as { depth?: number }).depth === 0) go(fallback);
  else history.back();
}

/** Open panels, the last one on top. The back button of the phone closes them first. */
const panels: (() => void)[] = [];

export function onBack(close: () => void): () => void {
  panels.push(close);
  return () => {
    const at = panels.lastIndexOf(close);
    if (at >= 0) panels.splice(at, 1);
  };
}

export function startNavigation() {
  const { screen, book } = navigation.get();
  history.scrollRestoration = 'manual';
  history.replaceState({ screen, book, depth: 0 }, '', location.hash || '#home');
  window.addEventListener('popstate', () => {
    const closePanel = panels[panels.length - 1];
    if (closePanel) {
      const now = navigation.get();
      history.pushState({ screen: now.screen, book: now.book }, '', `#${now.screen}`);
      closePanel();
      return;
    }
    const place = fromAddress();
    navigation.set(place);
    // The home page always opens on the book in progress.
    const top = place.screen === 'home' ? 0 : (scrolled.get(place.screen) ?? 0);
    requestAnimationFrame(() => window.scrollTo(0, top));
  });
}
