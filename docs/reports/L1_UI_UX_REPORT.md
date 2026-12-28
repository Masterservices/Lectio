# L1 report: UI/UX direction

> **Final status: VALIDÉ — tests physiques Huawei réussis.** Recorded on 2026-12-28 in the
> [user validation report](L1_USER_VALIDATION_REPORT.md). The text below describes the state when it was
> written.

> Written before the owner's answers. The direction is now approved as a working base, there
> are four tabs, and "Bionic Reading" was renamed. See the
> [Android report](L1_ANDROID_REPORT.md) for the current state.

## 1. Status

**Implemented, awaiting the owner's approval.** The design is not final until Q-009 is
answered. L1 itself remains partially completed: no launch on a phone yet.

## 2. Objective

Define a premium, minimal and comfortable identity for Lectio, show it on the home, library
and reader screens, and integrate it with reusable components, without starting L2.

## 3. Work performed

- Defined colors, type, spacing, motion, an icon and a splash screen.
- Rebuilt every screen. The mockup is the application itself, filled with sample documents.
- Moved to three tabs: Home, Library, Settings. Statistics now opens from Settings.
- Added search, status filters, sorting and categories to the library view.
- Added a reader view with hideable controls, page turning, text size, spacing and page color.

### Requested and not available yet

| Request | State |
| --- | --- |
| PDF import | Button visible; explains that import is not available (L2) |
| PDF thumbnails | Covers accept an image; typographic cover until PDFs can be rendered |
| Creating and assigning categories | Filter exists; managing categories needs stored documents |
| Personalized greeting | Follows the time of day; Lectio does not know a name |
| Saved reading position and reader settings | Kept only while the reader is open (L4) |
| RSVP, ORP, Bionic Reading | Listed as planned; not implemented (L5, L6) |

## 4. Files affected

- **New components:** `Chip`, `DirectionView`, `Icon`, `ListRow`, `ProgressBar`,
  `ReadingMark`, `SearchField`, `Sheet`
- **New features:** `src/features/documents/` (6), `greeting.ts`, `ReaderView`,
  `ReaderSettingsSheet`, `readerPreferences`
- **New support files:** `src/theme/fonts.ts`, `src/types/document.ts`,
  `src/utils/useGoBack.ts`, `src/dev/` (2), `assets/` (4), `app/statistics.tsx`,
  `tests/documents.test.ts`, `tests/setup.ts`, three images in `docs/testing/`
- **Modified:** existing screens, components, tokens, five message files, root and tab
  layouts, `app.json`, `package.json`, tests and documentation
- **Deleted:** `app/(tabs)/statistics.tsx` (moved), `docs/testing/L1_SCREENS.png` (replaced)

## 5. Technical decisions

D-013 to D-016 in [DECISIONS.md](../DECISIONS.md). New dependencies: two open-license font
packages and `expo-splash-screen`. Fonts add about 0.9 MB. The iOS JavaScript bundle is now
3.8 MB, against 2.6 MB in the first L1 version.

## 6. Tests

| Check | Result |
| --- | --- |
| Types and lint | Pass |
| Automated tests | 96 of 96 pass |
| Browser check | 300 screens pass: 5 languages, 5 sizes, with and without documents |
| Small Android size | Pass at 360 x 640 and 320 x 568, in a browser |
| Android and iOS JavaScript bundles | Pass |
| Native project generation | Pass |
| Production bundle contains no sample documents | Confirmed on Android |
| GitHub Actions | Pass on `3321469`: clean install, types, lint, tests, both bundles |

The browser check looks for script errors, content outside the screen, clipped text, shortened
tab labels and touch targets under 39 points.

**Not executed:** any Android or iOS device or emulator, native compilation, screen readers,
large system font sizes, and animation smoothness on a phone.

Defects found and fixed during the review: Latin covers aligned to the right in Arabic, cover
colors repeating, long words broken on small covers, and icon characters included in the
spoken name of buttons.

## 7. Problems and risks

1. The design has not been seen on a real phone. Device fonts will differ slightly.
2. Filter chips are 40 points high, below the 48-point target used elsewhere; their touch
   area is extended to 48 vertically.
3. "Bionic Reading" is a trademark (Q-008).
4. The new texts have not been reviewed by native speakers (Q-007).
5. The repository is still public (Q-004).

## 8. Questions

Q-009 (approve the design) and Q-008 (name of the Bionic Reading feature).

## 9. Next milestone

L2 has not been started. After approval: apply any requested changes, test on phones, then
close L1.

## 10. Git status

- **Branch:** `claude/lectio-master-spec-9y4940`
- **Commit:** `3321469` contains the design. This report is in the commit after it.
- **Push status:** `3321469` was pushed and verified on GitHub.
- **Working tree:** Only this report was uncommitted when this section was written.
- **Pull request:** None.
