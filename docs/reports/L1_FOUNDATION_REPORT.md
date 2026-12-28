# L1 report: Application foundation

> **Final status: VALIDÉ — tests physiques Huawei réussis.** Recorded on 2026-12-28 in the
> [user validation report](L1_USER_VALIDATION_REPORT.md). The text below describes the state when it was
> written.

> The interface described here was redesigned afterwards. See the
> [UI/UX report](L1_UI_UX_REPORT.md), then the [Android report](L1_ANDROID_REPORT.md) for the
> current state.

## 1. Status

**Partially completed.** The code is finished and all available checks pass. The app
now runs on an Android emulator, but not yet on a real phone or on iOS.

| Acceptance criterion | Result |
| --- | --- |
| Application launches | Pass on an Android 14 emulator. **Not verified on a phone or iOS** |
| Navigation works | Pass in automated tests and in a browser |
| Interface is responsive | Pass in a browser, 320 to 844 points wide |
| No major build errors | JavaScript bundles pass; Android app compiles; iOS **not compiled** |

## 2. Objective

Create the mobile application: configuration, navigation, design tokens, main screens,
basic components, light and dark themes. Decision D-011 sets five languages: French, English,
Arabic, Russian and German, with right-to-left layout for Arabic only and a saved choice.

## 3. Work performed

- Created the Expo SDK 58 project with strict TypeScript.
- Added Home, Library, Statistics, Settings, Reader and Page not found screens.
- Added design tokens, light and dark palettes, and an appearance setting.
- Added French, English, Arabic, Russian and German, chosen from the device or in Settings.
- Saved the language and appearance choices, with a fallback if storage fails.
- Added type checking, linting, tests and a GitHub Actions workflow.
- Found and fixed tab labels that were clipped in several languages, and a German label that was
  shortened on 320-point screens.

Not finished, by design: PDF import is disabled, and the reader and statistics are empty.

Changes from the L0 proposal: the progress bar moves to L2, when it has something to show.
Orange is defined but not displayed yet. The app has no custom icon or splash screen.

## 4. Files affected

Created:

- Configuration: `package.json`, `package-lock.json`, `app.json`, `tsconfig.json`,
  `eslint.config.js`, `.gitignore`, `scripts/prepare-types.js`, `.github/workflows/ci.yml`
- Routes: `app/` (8 files)
- Interface: `src/components/` (7), `src/features/` (5), `src/theme/` (3), `src/i18n/` (7),
  `src/storage/` (3)
- Tests: `tests/` (3 files)
- Documentation: `README.md`, `docs/architecture/UI.md`, a screenshot since replaced,
  this report

Modified: `LECTIO_MASTER_SPEC.md` (interface languages section only), `docs/DECISIONS.md`, `docs/OPEN_QUESTIONS.md`, `docs/ROADMAP_STATUS.md`,
`docs/LECTIO_ARCHITECTURE.md`.

Deleted: two `.gitkeep` placeholders in folders that now contain files.

## 5. Technical decisions

- D-009: direction is set on the root view. The usual React Native method needs a restart.
- D-010: a small typed catalog replaces a translation library; missing messages fail the
  type check.
- D-012: preferences use the key-value store of `expo-sqlite`. No L2 feature was started.
- iOS must declare supported languages in `app.json`, otherwise it does not offer them.
- ESLint 9 is used although npm marks it as no longer supported. A move to 10 has not been
  tried.

## 6. Tests

| Check | Result |
| --- | --- |
| Type check | Pass |
| Lint | Pass; the rule isolating `src/core` was confirmed to reject a bad import |
| Automated tests | 62 of 62 pass, including selection and restart in each language |
| Android JavaScript bundle | Pass, 2.6 MB |
| iOS JavaScript bundle | Pass, 2.6 MB |
| Native project generation | Pass; all five languages declared on both |
| Browser check | 100 screens pass: 5 screens, 4 sizes, 5 languages. Choice kept after reload in all 5 |
| GitHub Actions | Pass on `f37c78d`: clean install, types, lint, tests, both bundles |
| `expo-doctor` | 18 of 20; the other 2 need a host blocked in this environment |
| `npm audit` | 15 findings (11 moderate, 4 high) |

The browser check looks for script errors, horizontal overflow and clipped or shortened tab labels. It is
a manual script, not part of CI.

The 4 high findings come from `parse5`, used only by test tools. Runtime dependencies have
3 moderate findings in Expo's build tooling. `npm audit fix` changed nothing, and the forced
fix would downgrade Expo to SDK 52, so it was not applied.

**Not executed:** saving preferences with the real SQLite store (tests replace it and the
browser uses its own storage), compiled Android app, compiled iOS app, launch on any phone, emulator or
simulator, screen readers, large system font sizes, Expo Go.

**Platforms tested:** Linux and Chromium only.

## 7. Problems and risks

1. **The repository is still public.** The environment cannot change GitHub settings (Q-004).
2. Right-to-left layout is confirmed in a browser only. The iOS swipe-back gesture may keep
   the device direction.
3. Android compilation needs `dl.google.com`, which is blocked in this environment.
4. The translations have not been reviewed by native speakers (Q-007).
5. Expo enables Android backup by default. Before L2 stores documents, decide whether to
   exclude them, because backup may copy them to the user's cloud account.

## 8. Questions

See [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md). Q-002 (how to run the app) blocks completing
L1. Q-006 (copy imported PDFs) is needed before L2. Q-001 and Q-007 do not block.

## 9. Next milestone

L2 has **not** been started and needs explicit authorization. To complete L1:

1. Launch the app on one Android device and one iOS device.
2. On each: open every screen, try all five languages, switch light and dark, rotate.
   Then choose a language, close the app fully, reopen it and check that it was kept.
3. Record the results here and mark L1 as completed.

## 10. Git status

- **Branch:** `claude/lectio-master-spec-9y4940`, currently the default branch. `main` does
  not exist yet.
- **Commits:** `1def4da` (application), `89c7eef` (first version of this report),
  `f37c78d` (five languages and saved preferences). This update is in the commit after it.
- **Push status:** all three were pushed and verified on GitHub.
- **Working tree:** Only this report was uncommitted when this section was written.
- **Pull request:** None.
