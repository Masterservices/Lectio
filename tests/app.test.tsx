import { act, fireEvent } from '@testing-library/react-native';
import { useLocales } from 'expo-localization';
import { router } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import { StyleSheet } from 'react-native';

import { catalogs, directionOf, languageNames, languages } from '@/i18n/languages';
import { keyValueStore } from '@/storage/keyValueStore';
import { palettes } from '@/theme/tokens';

jest.mock('expo-localization', () => ({ useLocales: jest.fn() }));

const mockStored = new Map<string, string>();
jest.mock('@/storage/keyValueStore', () => ({
  keyValueStore: {
    get: jest.fn((key: string) => mockStored.get(key) ?? null),
    set: jest.fn((key: string, value: string) => void mockStored.set(key, value)),
  },
}));

const setDeviceLanguage = (languageCode: string) =>
  jest
    .mocked(useLocales)
    .mockReturnValue([{ languageCode }] as unknown as ReturnType<typeof useLocales>);

const openApp = (initialUrl = '/') => renderRouter('./app', { initialUrl });
const press = (role: string, name: string | RegExp) =>
  fireEvent.press(screen.getByRole(role, { name }));
const styleOf = (element: { props: { style?: unknown } }) =>
  StyleSheet.flatten(element.props.style as object) as Record<string, unknown>;
const direction = () => styleOf(screen.getByTestId('direction-root')).direction;
const showSamples = () => mockStored.set('dev-samples', 'on');

beforeEach(() => {
  mockStored.clear();
  setDeviceLanguage('en');
  jest.useFakeTimers({ now: new Date(2026, 0, 1, 9) });
});
afterEach(() => jest.useRealTimers());

test.each([
  ['/', 'Good morning'],
  ['/library', 'Library'],
  ['/settings', 'Settings'],
  ['/progress', 'Progress'],
  ['/reader', 'Reader'],
  ['/missing', 'Page not found'],
])('%s opens the %s screen', async (url, title) => {
  await openApp(url);
  expect(screen.getByRole('header', { name: title })).toBeTruthy();
});

describe('without documents', () => {
  test('Home is honestly empty', async () => {
    await openApp();
    expect(screen.getByText('Your next read starts here')).toBeTruthy();
    expect(screen.queryByText('Recently opened')).toBeNull();
  });

  test('Library is honestly empty', async () => {
    await openApp('/library');
    expect(screen.getByText('Your library is empty')).toBeTruthy();
    expect(screen.queryByLabelText('Search')).toBeNull();
  });

  test('the import button explains that import is not available', async () => {
    await openApp();
    await press('button', 'Import a PDF');
    expect(screen.getByText('Import is not available yet')).toBeTruthy();
  });

  test.each([
    ['Back', '/'],
    ['Go to the library', '/library'],
  ])('%s leaves the empty reader', async (button, path) => {
    const app = await openApp('/reader');
    await press('button', button);
    expect(app.getPathname()).toBe(path);
  });

  test('the four tabs lead to their screens', async () => {
    const app = await openApp();
    for (const [tab, path] of [
      ['Library', '/library'],
      ['Progress', '/progress'],
      ['Settings', '/settings'],
      ['Home', '/'],
    ] as const) {
      await fireEvent.press(screen.getAllByText(tab).at(-1)!);
      expect(app.getPathname()).toBe(path);
    }
  });

  test('tab names are spoken without the icon character', async () => {
    await openApp();
    for (const tab of ['Home', 'Library', 'Progress', 'Settings']) {
      expect(screen.getByLabelText(tab)).toBeTruthy();
    }
  });

  test('Progress shows no figures without documents', async () => {
    await openApp('/progress');
    expect(screen.getByText('No reading sessions yet')).toBeTruthy();
    expect(screen.queryByText('0')).toBeNull();
  });
});

describe('with sample documents', () => {
  beforeEach(showSamples);

  test('Home resumes the last unfinished document', async () => {
    const app = await openApp();
    expect(screen.getByText('42% read')).toBeTruthy();
    await press('button', 'Resume reading');
    expect(app.getPathname()).toBe('/reader');
    expect(screen.getByRole('header', { name: 'Les Misérables' })).toBeTruthy();
  });

  // Layout itself is measured on Android by scripts/reader_layout_check.py. This fast test
  // protects the rule behind it: the centered layer has a width of its own.
  test('the reader page follows its parent width, up to 640', async () => {
    await openApp('/reader?id=miserables');
    expect(styleOf(screen.getByTestId('reader-layer'))).toMatchObject({
      width: '100%',
      maxWidth: 640,
    });
  });

  // Android reuses the open reader when another document is opened. The page number of the
  // first document must not be applied to the second, which may be shorter: that closed the app.
  test('opening a shorter document from the last page starts at its first page', async () => {
    await openApp('/reader?id=miserables');
    await press('button', 'Next page');
    await press('button', 'Next page');
    expect(screen.getByText('Page 3 of 3')).toBeTruthy();
    await act(async () => router.setParams({ id: 'origin' }));
    expect(screen.getByText('Page 1 of 1')).toBeTruthy();
  });

  test.each(languages)('%s: the sample switch is translated and works', async (language) => {
    setDeviceLanguage(language);
    const text = catalogs[language];
    await openApp('/settings');
    await press('button', `${text['settings.samples']}, ${text['settings.samples.on']}`);
    expect(
      screen.getByRole('button', {
        name: `${text['settings.samples']}, ${text['settings.samples.off']}`,
      }),
    ).toBeTruthy();
  });

  test('Progress counts documents and opens the one being read', async () => {
    const app = await openApp('/progress');
    expect(screen.getByLabelText('In progress, 3')).toBeTruthy();
    expect(screen.getByLabelText('Finished, 1')).toBeTruthy();
    expect(screen.getByLabelText('Not started, 1')).toBeTruthy();
    await press('button', 'Les Misérables, 42% read');
    expect(app.getPathname()).toBe('/reader');
  });

  test('the library can be searched and reset', async () => {
    await openApp('/library');
    await fireEvent(screen.getByTestId('library-grid'), 'layout', {
      nativeEvent: { layout: { width: 328 } },
    });
    expect(screen.getByRole('button', { name: 'Faust. Der Tragödie erster Teil, Not started' }))
      .toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Search'), 'zzz');
    expect(screen.getByText('No matching documents')).toBeTruthy();
    await press('button', 'Clear search and filters');
    await press('radio', 'Finished');
    expect(screen.getByRole('button', { name: 'Анна Каренина, Finished' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Faust/ })).toBeNull();
  });

  test('the reader turns pages and stops at both ends', async () => {
    await openApp('/reader?id=miserables');
    expect(screen.getByText('Page 1 of 3')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    await press('button', 'Next page');
    await press('button', 'Next page');
    expect(screen.getByText('Page 3 of 3')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
  });

  test('reading settings change the page; planned modes are not controls', async () => {
    await openApp('/reader?id=karenina');
    const text = () => styleOf(screen.getByText(/^Пример текста/));
    expect(text().fontSize).toBe(18);
    await press('button', 'Reading settings');
    await press('button', 'Larger text');
    await press('radio', 'Sepia');
    expect(text()).toMatchObject({ fontSize: 20, color: '#3A2F20' });
    expect(screen.getByText('RSVP')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /RSVP/ })).toBeNull();
  });

  test('page direction follows the document, not the interface', async () => {
    await openApp('/reader?id=nights');
    expect(styleOf(screen.getAllByText(/^نص تجريبي/)[0]!).writingDirection).toBe('rtl');
    expect(direction()).toBe('ltr');
  });
});

test('dark appearance changes the colors', async () => {
  await openApp('/settings');
  const title = () => styleOf(screen.getByRole('header', { name: 'Settings' })).color;
  expect(title()).toBe(palettes.light.text);
  await press('button', /^Appearance/);
  await press('radio', 'Dark');
  expect(title()).toBe(palettes.dark.text);
});

test('the language selector offers every language in its own name', async () => {
  await openApp('/settings');
  await press('button', /^Language/);
  for (const language of languages) {
    expect(screen.getByRole('radio', { name: languageNames[language] })).toBeTruthy();
  }
});

test.each(languages)('choosing %s applies at once and survives a restart', async (language) => {
  const title = catalogs[language]['settings.title'];
  const app = await openApp('/settings');
  await press('button', /^Language/);
  await press('radio', languageNames[language]);
  expect(screen.getByRole('header', { name: title })).toBeTruthy();
  expect(direction()).toBe(directionOf(language));

  await app.unmount();
  await openApp('/settings');
  expect(screen.getByRole('header', { name: title })).toBeTruthy();
  expect(screen.getByText(languageNames[language])).toBeTruthy();
  expect(direction()).toBe(directionOf(language));
});

test('leaving Arabic restores the left-to-right layout', async () => {
  await openApp('/settings');
  await press('button', /^Language/);
  await press('radio', languageNames.ar);
  expect(direction()).toBe('rtl');
  await press('radio', languageNames.ru);
  expect(direction()).toBe('ltr');
});

test('the device language is used until one is chosen', async () => {
  setDeviceLanguage('ar');
  await openApp();
  expect(direction()).toBe('rtl');
});

test('the appearance choice survives a restart', async () => {
  const app = await openApp('/settings');
  await press('button', /^Appearance/);
  await press('radio', 'Dark');
  await app.unmount();
  await openApp('/settings');
  expect(screen.getByRole('button', { name: 'Appearance, Dark' })).toBeTruthy();
});

test('an unknown stored language is ignored', async () => {
  mockStored.set('language', 'xx');
  await openApp('/settings');
  expect(screen.getByRole('header', { name: 'Settings' })).toBeTruthy();
});

test('the app still works when storage fails', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  const fail = () => {
    throw new Error('disk full');
  };
  jest.mocked(keyValueStore.get).mockImplementationOnce(fail).mockImplementationOnce(fail);
  jest.mocked(keyValueStore.set).mockImplementationOnce(fail);
  await openApp('/settings');
  await press('button', /^Language/);
  await press('radio', languageNames.de);
  expect(screen.getByRole('header', { name: 'Einstellungen' })).toBeTruthy();
  expect(warn).toHaveBeenCalledTimes(3);
  warn.mockRestore();
});
