# Lectio architecture

Status: accepted with L1. The interface, theme and language layers exist, and `storage`
holds preferences only. `core` and `integrations` do not exist yet. Interface details are in [UI.md](architecture/UI.md).

## Principles

1. The reading engine is plain TypeScript with no React Native imports, so it can
   be tested without a device.
2. Original text is immutable. Reading modes produce separate presentation data.
3. PDF, storage and SinusEngine sit behind Lectio-owned interfaces.
4. No backend. Documents stay on the device.

## Layers

```text
app/                     Routes only (Expo Router)
  -> src/features/       Screens and state for each product area
       -> src/core/      Reading, timing, navigation, text processing (pure)
       -> src/storage/   Metadata, positions, settings, sessions
       -> src/integrations/
            pdf/         PDF extraction and display
            sinus/       SinusEngine adapter
src/components/          Shared interface components
src/theme/               Design tokens and appearance
src/i18n/                Messages in five languages, text direction
src/types/               Shared domain types
```

`core` never imports from `features`, `storage`, `integrations` or React Native.
A lint rule in `eslint.config.js` enforces this.

This follows the folder structure in the specification, with one addition:
`src/integrations/pdf/`. The Expo template puts routes in `src/app/`; Expo Router
also supports a root `app/`, which matches the specification.

## Document model (detailed in L3)

`Document -> Page -> TextBlock -> Paragraph -> Sentence -> ReadingUnit`

- Sections span pages, so they reference blocks instead of containing pages.
- Each block has a kind: paragraph, heading, list, table, code, formula, header,
  footer or unknown.
- Every derived item keeps its page and character range in the raw text.
- Suspected headers, footers and page numbers are labelled, never deleted.
- Tables, code and formulas are not sent to RSVP; they show a fallback.

## Reading position

A position stores a document identifier, the extraction version, and a page and
character offset in the raw text. It does not store an index of a word or
sentence, because those change whenever the splitting rules improve.

## Storage

Preferences (language and appearance) are saved with `expo-sqlite/kv-store`. If storage
fails, the choice still applies until the app closes.

Proposed for L2: SQLite (`expo-sqlite`) for document metadata, with versioned migrations. PDFs live
in the app's private file storage. See Q-006 and the [L2 specification](specs/L2_SPECIFICATION.md).

## SinusEngine

Lectio will define only what it needs from an adapter: whether typography is
available, and a request to render text with a profile. The default adapter reports
"unavailable" and Lectio uses conventional typography.

The real SinusEngine repository was **not inspected** in L0. No SinusEngine function
is assumed here. Verification belongs to L7.

## Document languages and the reading engine

The engine must plan for French, English, Arabic, Russian and German documents.

Direction belongs to the document, not the interface: an Arabic PDF must read right-to-left
in a French interface. From L3, each text block will carry its own language and direction.

Known consequences for later milestones:

- PDF files may store Arabic in visual order or as presentation forms; L3 must test this.
- Arabic letters join, so ORP and word-start emphasis (L5, L6) must not split a word into
  separately shaped pieces.
- Sentence and abbreviation rules differ in all five languages, for example Russian `т. е.`
  and German `z. B.`, or ordinals such as `3. Oktober`.
- German compound words are long; RSVP width, ORP and word-length timing must be tested
  with them.
- Hyphenation repair in L3 must keep real hyphens, such as `PDF-Dokument`.
- Sentence rules must handle the Arabic punctuation marks `؟`, `؛` and `،`.

## Dependency plan

| Milestone | Dependencies |
| --- | --- |
| L1 | Expo SDK 58 base, Expo Router, `expo-localization`, `expo-sqlite`, Jest, ESLint |
| L2 (proposed) | `expo-file-system`, `react-native-pdf-renderer`, `react-native-pdf-thumbnail`; see the [L2 specification](specs/L2_SPECIFICATION.md) |
| L3 | PDF solution selected after a prototype |
| L5/L6 | Measure before adding animation work to reading modes |

Since L1, Lectio uses Reanimated for sheets and reader animations (D-016) and `react-native-svg` for
the reading wave.
