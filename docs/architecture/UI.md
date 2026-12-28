# Interface and design system

Status: **proposed, awaiting the owner's approval** (Q-009). Implemented in L1.

![Home, library and reader](../testing/L1_UI_MAQUETTE.png)
![Colors and type](../testing/L1_UI_SYSTEME.png)
![Languages and empty states](../testing/L1_UI_LANGUES.png)

These images are the real screens in a browser, not on a phone. Filled screens use sample
documents that exist only in development builds.

## Direction

Calm, spacious and typographic. The document is the most colorful thing on screen; the
interface stays neutral.

**Signature: the reading mark.** A short orange line shows where the eye rests. It appears in
the icon, wordmark, active tab and empty screens, and prepares the ORP pivot of L5. Orange is
used nowhere else and is never the only cue.

## Tokens (`src/theme/tokens.ts`)

- **Color:** violet for actions, orange for the reading mark, violet-tinted neutrals. Light
  and dark palettes are complete. Components never contain color values.
- **Type:** Literata (Latin, Cyrillic) and Noto Naskh Arabic for titles and reading; the
  device font for controls. `serifFamily()` chooses by the script of the text, because
  neither serif covers every language.
- **Spacing:** 4, 8, 16, 24, 32. **Radii:** 6, 12, 20, pill.
- **Motion:** 160 ms and 260 ms. Animations follow the reduce-motion setting.

Tests check contrast: 4.5:1 for interface text, 3:1 for controls and the mark, and 7:1 for
reader pages and covers.

## Components (`src/components/`)

| Need | Component |
| --- | --- |
| Text and icons | `AppText`, `Icon` (one small Feather set, mirrored in Arabic) |
| Buttons | `Button` (primary, secondary, quiet), `IconButton` |
| Containers | `Screen`, `Card`, `EmptyState` |
| Fields | `SearchField` |
| Menus and choices | `ListRow`, `OptionGroup`, `ChipGroup` |
| Modal | `Sheet` |
| Progress and brand | `ProgressBar`, `Wordmark`, `PageIllustration` |
| Direction | `DirectionView` |

Document components (`DocumentCover`, `DocumentCard`, `DocumentRow`, `ImportButton`) are in
`src/features/documents/`.

## Screens

| Route | Without documents (today) | With documents (sample data until L2) |
| --- | --- | --- |
| `/` Home | Greeting by time of day, import | Current read, import, recently opened |
| `/library` | Invitation to import | Search, status chips, sort, categories, cover grid |
| `/settings` | Appearance, language, statistics | Same |
| `/statistics` | Empty; no invented figures | Same |
| `/reader` | Leads to the library | Page, hideable controls, page turning, reading settings |

The import button opens a sheet saying that import is not available yet. RSVP, ORP and Bionic
Reading are listed as planned text in the reading settings; they cannot be pressed.

## Sample documents

In development, Settings shows "Sample documents (development)". `src/dev/` is removed from
production by `__DEV__`; this was confirmed by searching the Android production bundle.

## Languages and direction

French, English, Arabic, Russian and German. Only Arabic is right-to-left. Messages are in
`src/i18n/`, one file per language.

- `catalogs` in `languages.ts` is the single list. A test checks that `app.json` matches.
- English defines the keys, so TypeScript rejects missing messages. A test checks that
  placeholders such as `{page}` match too.
- Use `start` and `end`, never `left` and `right`.
- `AppText` takes one string, so font and line height can follow its script.
- A document page and its cover follow the document's direction, not the interface's.
- A `Modal` does not inherit direction; `Sheet` sets it again.
- Choices wrap instead of scrolling sideways, so long translations stay visible.
