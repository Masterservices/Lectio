# L1 report: Application foundation

## 1. Status

**Partially completed.** The code is finished and all available checks pass. The app has
not been launched on Android or iOS, which L1 acceptance requires.

| Acceptance criterion | Result |
| --- | --- |
| Application launches | Web only. **Not verified on Android or iOS** |
| Navigation works | Pass in automated tests and in a browser |
| Interface is responsive | Pass in a browser, 320 to 844 points wide |
| No major build errors | JavaScript bundles pass; native apps **not compiled** |

## 2. Objective

Create the mobile application: configuration, navigation, design tokens, main screens,
basic components, light and dark themes. Decision D-005 added French, English and Arabic
with right-to-left layout.

## 3. Work performed

- Created the Expo SDK 58 project with strict TypeScript.
- Added Home, Library, Statistics, Settings, Reader and Page not found screens.
- Added design tokens, light and dark palettes, and an appearance setting.
- Added French, English and Arabic, chosen from the device or in Settings.
- Added type checking, linting, tests and a GitHub Actions workflow.
- Found and fixed tab labels that were clipped in French and Arabic.

Not finished, by design: settings are lost when the app closes (storage starts in L2), PDF
import is disabled, and the reader and statistics are empty.

Changes from the L0 proposal: the progress bar moves to L2, when it has something to show.
Orange is defined but not displayed yet. The app has no custom icon or splash screen.

## 4. Files affected

Created:

- Configuration: `package.json`, `package-lock.json`, `app.json`, `tsconfig.json`,
  `eslint.config.js`, `.gitignore`, `scripts/prepare-types.js`, `.github/workflows/ci.yml`
- Routes: `app/` (8 files)
- Interface: `src/components/` (7), `src/features/` (5), `src/theme/` (3), `src/i18n/` (5)
- Tests: `tests/` (3 files)
- Documentation: `README.md`, `docs/architecture/UI.md`, `docs/testing/L1_SCREENS.png`,
  this report

Modified: `docs/DECISIONS.md`, `docs/OPEN_QUESTIONS.md`, `docs/ROADMAP_STATUS.md`,
`docs/LECTIO_ARCHITECTURE.md`.

Deleted: two `.gitkeep` placeholders in folders that now contain files.

## 5. Technical decisions

- D-009: direction is set on the root view. The usual React Native method needs a restart.
- D-010: a small typed catalog replaces a translation library; missing messages fail the
  type check.
- iOS must declare supported languages in `app.json`, otherwise it does not offer them.
- ESLint 9 is used although npm marks it as no longer supported. A move to 10 has not been
  tried.

## 6. Tests

| Check | Result |
| --- | --- |
| Type check | Pass |
| Lint | Pass; the rule isolating `src/core` was confirmed to reject a bad import |
| Automated tests | 41 of 41 pass |
| Android JavaScript bundle | Pass, 2.6 MB |
| iOS JavaScript bundle | Pass, 2.6 MB |
| Native project generation | Pass; Arabic and right-to-left settings present in both |
| Browser check | 80 screens pass: 5 screens, 4 sizes, 4 language and theme pairs |
| GitHub Actions | Pass on `1def4da`: clean install, types, lint, tests, both bundles |
| `expo-doctor` | 18 of 20; the other 2 need a host blocked in this environment |
| `npm audit` | 15 findings (11 moderate, 4 high) |

The browser check looks for script errors, horizontal overflow and clipped tab labels. It is
a manual script, not part of CI.

The 4 high findings come from `parse5`, used only by test tools. Runtime dependencies have
3 moderate findings in Expo's build tooling. `npm audit fix` changed nothing, and the forced
fix would downgrade Expo to SDK 52, so it was not applied.

**Not executed:** compiled Android app, compiled iOS app, launch on any phone, emulator or
simulator, screen readers, large system font sizes, Expo Go.

**Platforms tested:** Linux and Chromium only.

## 7. Problems and risks

1. **The repository is still public.** The environment cannot change GitHub settings (Q-004).
2. Right-to-left layout is confirmed in a browser only. The iOS swipe-back gesture may keep
   the device direction.
3. Android compilation needs `dl.google.com`, which is blocked in this environment.
4. The Arabic text has not been reviewed by a native speaker (Q-007).
5. Expo enables Android backup by default. Before L2 stores documents, decide whether to
   exclude them, because backup may copy them to the user's cloud account.

## 8. Questions

See [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md). Q-002 (how to run the app) blocks completing
L1. Q-006 (copy imported PDFs) is needed before L2. Q-001 and Q-007 do not block.

## 9. Next milestone

L2 has **not** been started and needs explicit authorization. To complete L1:

1. Launch the app on one Android device and one iOS device.
2. On each: open every screen, switch to Arabic and back, switch light and dark, rotate.
3. Record the results here and mark L1 as completed.

## 10. Git status

- **Branch:** `claude/lectio-master-spec-9y4940`, currently the default branch. `main` does
  not exist yet.
- **Commit:** `1def4da` contains the application. This report is in the commit after it.
- **Push status:** `1def4da` was pushed and verified on GitHub.
- **Working tree:** Only this report was uncommitted when this section was written.
- **Pull request:** None.
