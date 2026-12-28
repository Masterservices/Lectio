# Lectio architecture

Status: accepted with L1. The interface, theme and language layers exist; `core`, `storage`
and `integrations` do not yet. Interface details are in [UI.md](architecture/UI.md).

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
src/i18n/                French, English and Arabic messages, text direction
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

Proposed: SQLite (`expo-sqlite`) for metadata, positions, settings and sessions,
with versioned migrations. PDFs live in the app's private file storage. See Q-006.

## SinusEngine

Lectio will define only what it needs from an adapter: whether typography is
available, and a request to render text with a profile. The default adapter reports
"unavailable" and Lectio uses conventional typography.

The real SinusEngine repository was **not inspected** in L0. No SinusEngine function
is assumed here. Verification belongs to L7.

## Arabic and the reading engine

Direction belongs to the document, not the interface: an Arabic PDF must read right-to-left
in a French interface. From L3, each text block will carry its own language and direction.

Known consequences for later milestones:

- PDF files may store Arabic in visual order or as presentation forms; L3 must test this.
- Arabic letters join, so ORP and Bionic Reading (L5, L6) must not split a word into
  separately shaped pieces.
- Sentence rules must handle the Arabic punctuation marks `؟`, `؛` and `،`.

## Dependency plan

| Milestone | Dependencies |
| --- | --- |
| L1 | Expo SDK 58 base, Expo Router, Jest, ESLint |
| L2 | `expo-document-picker`, `expo-file-system`, `expo-sqlite`, `expo-crypto` (duplicate detection) |
| L3 | PDF solution selected after a prototype |
| L5/L6 | Use Reanimated directly only where measurement justifies it |

Reanimated is installed as part of the Expo Router base but Lectio does not use it directly.
