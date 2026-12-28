import { fireEvent } from '@testing-library/react-native';
import { useLocales } from 'expo-localization';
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
const press = (role: string, name: string) => fireEvent.press(screen.getByRole(role, { name }));
const styleOf = (element: { props: { style?: unknown } }) =>
  StyleSheet.flatten(element.props.style as object) as Record<string, unknown>;

const direction = () => styleOf(screen.getByTestId('direction-root')).direction;

beforeEach(() => {
  mockStored.clear();
  setDeviceLanguage('en');
});

test.each([
  ['/', 'Lectio'],
  ['/library', 'Library'],
  ['/statistics', 'Statistics'],
  ['/settings', 'Settings'],
  ['/reader', 'Reader'],
  ['/missing', 'Page not found'],
])('%s opens the %s screen', async (url, title) => {
  await openApp(url);
  expect(screen.getByRole('header', { name: title })).toBeTruthy();
});

test('reader opens from Home and leads back or to the library', async () => {
  const app = await openApp();
  await press('button', 'Open the reader');
  expect(app.getPathname()).toBe('/reader');
  await press('button', 'Back');
  expect(app.getPathname()).toBe('/');
  await press('button', 'Open the reader');
  await press('button', 'Go to the library');
  expect(app.getPathname()).toBe('/library');
});

test('Back works when the reader is opened from a link', async () => {
  const app = await openApp('/reader');
  await press('button', 'Back');
  expect(app.getPathname()).toBe('/');
});

test('import is shown as unavailable until L2', async () => {
  await openApp('/library');
  expect(screen.getByRole('button', { name: 'Import a PDF' })).toBeDisabled();
});

test('dark appearance changes the colors', async () => {
  await openApp('/settings');
  const title = () => styleOf(screen.getByRole('header', { name: 'Settings' })).color;
  expect(title()).toBe(palettes.light.text);
  await press('radio', 'Dark');
  expect(title()).toBe(palettes.dark.text);
  expect(screen.getByRole('radio', { name: 'Dark' })).toBeChecked();
});

test('the language selector offers every language in its own name', async () => {
  await openApp('/settings');
  for (const language of languages) {
    expect(screen.getByRole('radio', { name: languageNames[language] })).toBeTruthy();
  }
});

test.each(languages)('choosing %s applies at once and survives a restart', async (language) => {
  const title = catalogs[language]['settings.title'];
  const app = await openApp('/settings');
  await press('radio', languageNames[language]);
  expect(screen.getByRole('header', { name: title })).toBeTruthy();
  expect(direction()).toBe(directionOf(language));

  await app.unmount();
  await openApp('/settings');
  expect(screen.getByRole('header', { name: title })).toBeTruthy();
  expect(screen.getByRole('radio', { name: languageNames[language] })).toBeChecked();
  expect(direction()).toBe(directionOf(language));
});

test('leaving Arabic restores the left-to-right layout', async () => {
  await openApp('/settings');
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
  await press('radio', 'Dark');
  await app.unmount();
  await openApp('/settings');
  expect(screen.getByRole('radio', { name: 'Dark' })).toBeChecked();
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
  await press('radio', languageNames.de);
  expect(screen.getByRole('header', { name: 'Einstellungen' })).toBeTruthy();
  expect(warn).toHaveBeenCalledTimes(3);
  warn.mockRestore();
});
