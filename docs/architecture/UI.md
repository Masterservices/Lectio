# Interface

![Main screens in French, English, Arabic, Russian and German](../testing/L1_SCREENS.png)

The screenshot is from the web target, not from a phone.

## Routes

| Route | Screen | State in L1 |
| --- | --- | --- |
| `/` | Home | Empty states and a link to the reader |
| `/library` | Library | Empty; import is disabled until L2 |
| `/statistics` | Statistics | Empty; no invented figures |
| `/settings` | Settings | Appearance and language are applied at once and saved |
| `/reader` | Reader | Empty; opens above the tabs |
| any other | Page not found | Leads back to Home |

Files in `app/` only declare routes. Screens live in `src/features/`.

## Theme

Design tokens are in `src/theme/tokens.ts`: colors, spacing, radii and type sizes.
Components read colors from `useTheme()` and never contain color values.

Purple is the main color. Orange (`accent`) is defined for both themes but not displayed
yet; it is kept for reading cues such as the ORP pivot.

`tests/theme.test.ts` checks contrast: 4.5:1 for text and 3:1 for controls.

## Languages and direction

The interface supports French, English, Arabic, Russian and German. Only Arabic is
right-to-left. Messages are in `src/i18n/`, one file per language.

- `catalogs` in `languages.ts` is the single list. The selector, device detection and most
  tests read it, so they cannot fall behind.
- English defines the keys, so TypeScript rejects a missing message in any other language.
- `supportedLocales` in `app.json` repeats the list for iOS and Android; a test checks that
  both match.
- The app follows the device language, then falls back to English, until the user chooses.
- The choice is saved and read before the first screen is drawn.

Tab labels must fit in 70 points at the standard 10-point size. German "Einstellungen" is
the longest today.

Rules that keep Arabic correct:

- Use `start` and `end`, never `left` and `right`, for text and spacing.
- Use `AppText`, which sets alignment, writing direction and taller Arabic lines.
- Swap directional icons, such as Back, with `isRTL`.

Direction is set on the root view, so changing language needs no restart. The iOS swipe-back
gesture and system dialogs still follow the device language. This needs checking on a phone.

## Components

`Screen`, `AppText`, `Card`, `Button`, `IconButton`, `EmptyState` and `OptionGroup`.
Buttons and options are at least 48 points high. Content is limited to 640 points wide.

A progress bar was planned for L1 but is postponed to L2, when there is progress to show.
