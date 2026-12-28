import { fireEvent } from '@testing-library/react-native';
import { useLocales } from 'expo-localization';
import { renderRouter, screen } from 'expo-router/testing-library';
import { StyleSheet } from 'react-native';

import { palettes } from '@/theme/tokens';

jest.mock('expo-localization', () => ({ useLocales: jest.fn() }));

const setDeviceLanguage = (languageCode: string) =>
  jest
    .mocked(useLocales)
    .mockReturnValue([{ languageCode }] as unknown as ReturnType<typeof useLocales>);

const openApp = (initialUrl = '/') => renderRouter('./app', { initialUrl });
const press = (role: string, name: string) => fireEvent.press(screen.getByRole(role, { name }));
const styleOf = (element: { props: { style?: unknown } }) =>
  StyleSheet.flatten(element.props.style as object) as Record<string, unknown>;

beforeEach(() => setDeviceLanguage('en'));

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

test('choosing Arabic translates and mirrors the interface, and can be undone', async () => {
  await openApp('/settings');
  const direction = () => styleOf(screen.getByTestId('direction-root')).direction;
  expect(direction()).toBe('ltr');
  await press('radio', 'العربية');
  expect(screen.getByRole('header', { name: 'الإعدادات' })).toBeTruthy();
  expect(direction()).toBe('rtl');
  await press('radio', 'Français');
  expect(screen.getByRole('header', { name: 'Réglages' })).toBeTruthy();
  expect(direction()).toBe('ltr');
});

test('the device language is used by default', async () => {
  setDeviceLanguage('ar');
  await openApp();
  expect(styleOf(screen.getByTestId('direction-root')).direction).toBe('rtl');
});
