# Interface and design system

Status: **approved as a working base, not as the final design** (D-013, D-017).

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

**Reading wave.** On Home and Progress only (D-017), progress is a sine wave, violet up to the orange mark.
It links Lectio to the mathematical idea behind SinusEngine. It is only a drawing: Lectio
uses nothing from SinusEngine yet (D-007). The same value is always written beside it. The
library grid and the reader keep a plain bar, because a wave would distract from the text.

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
| Progress and brand | `ReadingWave`, `ProgressBar`, `Wordmark`, `PageIllustration` |
| Direction | `DirectionView` |

Document components (`DocumentCover`, `DocumentCard`, `DocumentRow`, `DocumentProgress`, `ImportButton`) are in
`src/features/documents/`.

## Screens

The four tabs are Home, Library, Progress and Settings.

| Route | Without documents (today) | With documents (sample data until L2) |
| --- | --- | --- |
| `/` Home | Greeting by time of day, import | Current read, import, recently opened |
| `/library` | Invitation to import | Search, status chips, sort, categories, cover grid |
| `/progress` | Empty; no invented figures | Counts by status and progress of current reads |
| `/settings` | Appearance, language | Same |
| `/reader` | Leads to the library | Page, hideable controls, page turning, reading settings |

The import button opens a sheet saying that import is not available yet. RSVP, ORP and
word-start emphasis are listed as planned text in the reading settings; they cannot be
pressed.

## Sample documents

Development builds, and preview builds made with `EXPO_PUBLIC_SAMPLE_DOCUMENTS=1`, show
a translated "Sample documents" switch in Settings. `src/dev/` is removed from production; this
was confirmed by searching the Android production bundle.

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
