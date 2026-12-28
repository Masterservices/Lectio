# Lectio repository audit (L0)

Audit date: 2026-12-28

## Existing project state

The repository `Masterservices/Lectio` was **completely empty**: no commits, no
remote branches, no files, no issues or pull requests. It is a public repository
with no description or license.

| Audit item | Finding |
| --- | --- |
| Existing code, UI, prototypes | None |
| Framework and versions | None |
| Dependencies, build scripts | None |
| Android and iOS configuration | None |
| Existing tests | None, so none could be run |

There is nothing to preserve or migrate, and no rewrite risk.

## Stack verification

Because there was no project to build, the preferred stack was checked with the
official Expo template in a temporary folder **outside** the repository. None of
that code was committed.

### Versions (Expo SDK 58, `latest` on npm at the audit date)

| Package | Version |
| --- | --- |
| expo | 58.1.5 |
| react-native | 0.88.2 (0.89.1 exists, but SDK 58 pins 0.88.2) |
| react | 19.3.0 |
| expo-router | 58.1.2 |
| react-native-reanimated | 4.7.1 |
| typescript | 6.0.x (7.x exists, but the template pins 6.0) |
| jest-expo | 58.0.18, with Jest 29 or 30 |
| Node.js | needs 22.13+ or 24.3+ (22.24.0 used here) |

Platform floors from the generated native projects: Android 7.0 (API 24), target
API 36, compile API 37; iOS 16.4. The New Architecture and Hermes are enabled.

Use the versions Expo pins, not the newest on npm.

### Checks run on the temporary scaffold

| Check | Result |
| --- | --- |
| Android JavaScript bundle | Pass (3.9 MB Hermes bytecode) |
| iOS JavaScript bundle | Pass (3.7 MB Hermes bytecode) |
| Native project generation, both platforms | Pass |
| TypeScript, fresh scaffold | Fail: 2 errors, both missing CSS type declarations |
| TypeScript after adding `expo-env.d.ts` | Pass |
| Jest 29 and Jest 30, one trivial test each | Pass |
| Android bundle with SQLite, document picker, file system and crypto installed (not imported) | Pass |
| `expo-doctor` | 18 of 20 pass; the other 2 need Expo servers, which this environment blocks |
| `npm audit` | 3 moderate findings, one root cause: `minimatch` in Expo's own `@expo/fingerprint` |

`expo-env.d.ts` is a generated, git-ignored file. A clean checkout or CI job must
create it before type checking.

Do **not** run `npm audit fix --force`: it would downgrade Expo to SDK 52.

A JavaScript bundle proves the code compiles. It does not prove the app launches.

## PDF library survey

Published packages were downloaded and their type definitions and build files
read. None has been built or run on a device.

| Option | Displays PDF | Extracts text | Text positions |
| --- | --- | --- | --- |
| `react-native-pdf` 7.0.5 | Yes | No extraction API found | No |
| `react-native-pdf-renderer` 3.2.0 | Yes | No extraction API found | No |
| `react-native-pdf-jsi` 6.2.2 | Yes | Plain text per page | Only for search matches |
| `expo-pdf-text-extract` 1.1.0 | No | Plain text, whole file or per page | No |
| `pdfjs-dist` 6.5.438 | Web canvas only | Yes | **Yes**, per text run, with size |

**Main finding:** no surveyed native package returns positions for all the text on
a page. The specification needs them for multiple columns, headers and footers,
headings, and links back to the source.

PDF.js was run in Node.js on a generated two-column PDF and returned the position,
width and font size of every run. That run used Node.js, not a phone. The items
came back alternating between columns, so reading order must be rebuilt by Lectio.

The options and recommendation are in Q-005 of `OPEN_QUESTIONS.md`.

## Risks

| ID | Risk | Severity | Mitigation |
| --- | --- | --- | --- |
| R1 | No ready-made native package gives full text positions | High | Prototype the options at the start of L3 |
| R2 | iOS builds need macOS or a cloud build service | High | Q-002 |
| R3 | Native PDF modules do not run in Expo Go | Medium | Use development builds from L2/L3 |
| R4 | Several PDF packages have a single maintainer | Medium | Hide the library behind a Lectio interface |
| R5 | Columns, tables and formulas may be reconstructed wrongly | High | Keep raw text, report uncertainty, keep the original PDF one tap away |
| R6 | SinusEngine's API and maturity are unverified | Medium | Isolated adapter; inspect the real API in L7 |
| R7 | Long documents may exhaust memory or freeze the interface | Medium | Process page by page off the UI thread; measure in L3 |
| R8 | RSVP timing may drift with JavaScript timers | Medium | Schedule from elapsed time, not chained delays; test in L5 |
| R9 | Moderate advisory in Expo's build tooling | Low | Recheck on each Expo update |
| R10 | The repository is public | Medium | Never commit user PDFs, copyrighted samples or credentials |

## Missing foundations

Everything required by L1: the application project, navigation, theme, screens,
components, linting, tests, `README.md`, `.gitignore` and license.
